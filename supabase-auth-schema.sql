-- =========================================================================
-- 완벽한 여행을 위한 — 정식 로그인(방식 B) 데이터베이스 스키마
-- =========================================================================
-- ⚠️ 이 파일은 "새 테이블만" 만듭니다. 기존 public.trip_dashboards 는
--    건드리지 않습니다(개인 대시보드 gayeon-dashboard 와 공유 중인 테이블).
--    실행해도 기존 여행·프로필 데이터와 RLS 정책은 그대로입니다.
--
-- 실행 위치: Supabase 대시보드 → SQL Editor → New query → 이 파일 전체 붙여넣기 → Run
--   · 앱이 실제로 접속하는 프로젝트: https://dwsvrpxppmicykxuhkhg.supabase.co
--     (app의 src/config/constants.js DEFAULT_SB.url 과 같은 프로젝트여야 로그인이 연결됩니다)
--
-- 실행 후 Supabase 대시보드에서 함께 확인할 것 (Authentication → URL Configuration)
--   · Site URL            : https://hobi0905.github.io/busan-trip-dashboard/
--   · Redirect URLs       : https://hobi0905.github.io/busan-trip-dashboard/**
--   · Authentication → Providers → Email : Enable (기본 켜짐)
--   · "Confirm email" 을 끄면 가입 즉시 로그인, 켜 두면 확인 메일을 눌러야 로그인됩니다.
--
-- 되돌리기(문제가 생겼을 때): 이 파일이 만든 것만 지우면 됩니다.
--   drop function if exists public.request_trip_join(text);
--   drop function if exists public.touch_updated_at();
--   drop function if exists public.is_trip_editor(uuid);
--   drop function if exists public.is_trip_member(uuid);
--   drop function if exists public.is_trip_owner(uuid);
--   drop table if exists public.trip_collaborators;
--   drop table if exists public.trips;
--   drop table if exists public.user_profiles;
--   (auth.users 의 계정은 Authentication → Users 에서 직접 삭제)
-- =========================================================================

create extension if not exists "pgcrypto";

-- -------------------------------------------------------------------------
-- 1) 프로필 — auth.users 1명당 1행 (표시 이름·사진)
-- -------------------------------------------------------------------------
create table if not exists public.user_profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- -------------------------------------------------------------------------
-- 2) 여행 — 로그인 사용자의 여행 본문(jsonb)
--    legacy_sync_id: 기존 공유 코드(trip_dashboards.sync_id)에서 가져온 여행을
--    같은 여행으로 알아볼 수 있게 남기는 표식. 새로 만든 여행은 null.
-- -------------------------------------------------------------------------
create table if not exists public.trips (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users(id) on delete cascade,
  legacy_sync_id text,
  title          text,
  destination    text,
  start_date     date,
  end_date       date,
  data           jsonb not null default '{}'::jsonb,
  is_deleted     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- 같은 사람이 같은 공유 코드 여행을 두 번 가져오지 않도록
create unique index if not exists trips_owner_legacy_key
  on public.trips (owner_id, legacy_sync_id)
  where legacy_sync_id is not null;

create index if not exists trips_owner_idx  on public.trips (owner_id);
create index if not exists trips_updated_idx on public.trips (updated_at desc);

-- -------------------------------------------------------------------------
-- 3) 동반인 — 여행마다 사용자·역할·승인 상태
-- -------------------------------------------------------------------------
create table if not exists public.trip_collaborators (
  trip_id    uuid not null references public.trips(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null default 'editor' check (role in ('editor', 'viewer')),
  status     text not null default 'pending' check (status in ('pending', 'approved')),
  invited_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index if not exists trip_collaborators_user_idx on public.trip_collaborators (user_id);

-- -------------------------------------------------------------------------
-- 4) updated_at 자동 갱신
-- -------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trips_touch_updated_at on public.trips;
create trigger trips_touch_updated_at
  before update on public.trips
  for each row execute function public.touch_updated_at();

drop trigger if exists user_profiles_touch_updated_at on public.user_profiles;
create trigger user_profiles_touch_updated_at
  before update on public.user_profiles
  for each row execute function public.touch_updated_at();

-- -------------------------------------------------------------------------
-- 5) 권한 — 로그인 사용자(authenticated)만. 비로그인(anon)은 접근 불가.
-- -------------------------------------------------------------------------
revoke all on public.user_profiles       from anon;
revoke all on public.trips               from anon;
revoke all on public.trip_collaborators  from anon;

grant select, insert, update, delete on public.user_profiles      to authenticated;
grant select, insert, update, delete on public.trips              to authenticated;
grant select, insert, update, delete on public.trip_collaborators to authenticated;

-- 실시간 협업이 필요하면 아래 주석을 풀어 Realtime에 추가 (선택)
-- alter publication supabase_realtime add table public.trips;

-- -------------------------------------------------------------------------
-- 6) 행 수준 보안(RLS)
--    · 정책 안에서 다른 테이블을 직접 조회하면 정책이 서로를 부르는
--      무한 재귀(infinite recursion)가 납니다.
--      그래서 "내가 이 여행의 주인/멤버인가"는 security definer 함수로 확인합니다.
-- -------------------------------------------------------------------------
create or replace function public.is_trip_owner(p_trip_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip_id and t.owner_id = auth.uid()
  );
$$;

create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.trip_collaborators c
    where c.trip_id = p_trip_id
      and c.user_id = auth.uid()
      and c.status = 'approved'
  );
$$;

create or replace function public.is_trip_editor(p_trip_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.trip_collaborators c
    where c.trip_id = p_trip_id
      and c.user_id = auth.uid()
      and c.status = 'approved'
      and c.role = 'editor'
  );
$$;

revoke all on function public.is_trip_owner(uuid)  from anon;
revoke all on function public.is_trip_member(uuid) from anon;
revoke all on function public.is_trip_editor(uuid) from anon;
grant execute on function public.is_trip_owner(uuid)  to authenticated;
grant execute on function public.is_trip_member(uuid) to authenticated;
grant execute on function public.is_trip_editor(uuid) to authenticated;

alter table public.user_profiles      enable row level security;
alter table public.trips              enable row level security;
alter table public.trip_collaborators enable row level security;

-- 6-1) user_profiles: 내 프로필만 읽고 쓰기
drop policy if exists "profiles_select_own" on public.user_profiles;
create policy "profiles_select_own" on public.user_profiles
  for select using (id = auth.uid());

drop policy if exists "profiles_insert_own" on public.user_profiles;
create policy "profiles_insert_own" on public.user_profiles
  for insert with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.user_profiles;
create policy "profiles_update_own" on public.user_profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "profiles_delete_own" on public.user_profiles;
create policy "profiles_delete_own" on public.user_profiles
  for delete using (id = auth.uid());

-- 6-2) trips: 내가 만든 여행 + 승인된 동반인 여행만 읽기
drop policy if exists "trips_select_own_or_member" on public.trips;
create policy "trips_select_own_or_member" on public.trips
  for select using (owner_id = auth.uid() or public.is_trip_member(id));

-- 내 이름으로만 만들 수 있다
drop policy if exists "trips_insert_own" on public.trips;
create policy "trips_insert_own" on public.trips
  for insert with check (owner_id = auth.uid());

-- 주인은 전체 수정, 승인된 편집자는 내용 수정(소유자 변경은 막는다)
drop policy if exists "trips_update_own_or_editor" on public.trips;
create policy "trips_update_own_or_editor" on public.trips
  for update using (owner_id = auth.uid() or public.is_trip_editor(id))
  with check (owner_id = auth.uid() or public.is_trip_editor(id));

-- 삭제는 주인만
drop policy if exists "trips_delete_own" on public.trips;
create policy "trips_delete_own" on public.trips
  for delete using (owner_id = auth.uid());

-- 6-3) trip_collaborators
-- 내 행 + 내가 주인인 여행의 모든 행을 읽는다
drop policy if exists "collab_select_own_or_owner" on public.trip_collaborators;
create policy "collab_select_own_or_owner" on public.trip_collaborators
  for select using (user_id = auth.uid() or public.is_trip_owner(trip_id));

-- 스스로 신청은 '대기(pending)' 상태로만 넣을 수 있다(스스로 승인 금지)
drop policy if exists "collab_insert_self_pending" on public.trip_collaborators;
create policy "collab_insert_self_pending" on public.trip_collaborators
  for insert with check (user_id = auth.uid() and status = 'pending');

-- 승인·역할 변경은 여행 주인만
drop policy if exists "collab_update_by_owner" on public.trip_collaborators;
create policy "collab_update_by_owner" on public.trip_collaborators
  for update using (public.is_trip_owner(trip_id))
  with check (public.is_trip_owner(trip_id));

-- 나가기(내 행 삭제) 또는 주인이 내보내기
drop policy if exists "collab_delete_self_or_owner" on public.trip_collaborators;
create policy "collab_delete_self_or_owner" on public.trip_collaborators
  for delete using (user_id = auth.uid() or public.is_trip_owner(trip_id));

-- -------------------------------------------------------------------------
-- 7) 초대 링크로 동반인 참여 요청
--    아직 멤버가 아닌 사람은 trips 행을 읽을 수 없으므로(RLS),
--    "이 링크의 여행이 계정에 있는지"만 서버 함수가 확인하고 대기 행을 넣어 준다.
--    p_trip_ref: 여행 id(uuid 문자열) 또는 legacy_sync_id(공유 코드)
-- -------------------------------------------------------------------------
create or replace function public.request_trip_join(p_trip_ref text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_trip_id uuid;
begin
  if v_uid is null then
    raise exception 'not logged in' using errcode = '28000';
  end if;

  select t.id into v_trip_id
    from public.trips t
   where t.is_deleted = false
     and (t.id::text = p_trip_ref or t.legacy_sync_id = p_trip_ref)
   order by t.updated_at desc
   limit 1;

  if v_trip_id is null then
    raise exception 'trip_not_found' using errcode = 'P0002';
  end if;

  -- 이미 주인이면 그냥 여행 id를 돌려준다
  if exists (select 1 from public.trips t where t.id = v_trip_id and t.owner_id = v_uid) then
    return v_trip_id;
  end if;

  insert into public.trip_collaborators (trip_id, user_id, role, status)
  values (v_trip_id, v_uid, 'editor', 'pending')
  on conflict (trip_id, user_id) do nothing;

  return v_trip_id;
end;
$$;

revoke all on function public.request_trip_join(text) from anon;
grant execute on function public.request_trip_join(text) to authenticated;

-- -------------------------------------------------------------------------
-- 8) 확인용 (선택) — 실행 후 아래로 결과를 눈으로 확인할 수 있습니다
-- -------------------------------------------------------------------------
-- select table_name from information_schema.tables
--  where table_schema = 'public' and table_name in ('user_profiles','trips','trip_collaborators');
-- select tablename, policyname from pg_policies
--  where schemaname = 'public' and tablename in ('user_profiles','trips','trip_collaborators');
--
-- ⚠️ 기존 trip_dashboards 는 이 파일에서 아무것도 바꾸지 않습니다.
--    (그 테이블의 공개 읽기 RLS를 조이면 gayeon-dashboard 가 깨지므로, 그 작업은 별도 단계로 진행합니다.)
