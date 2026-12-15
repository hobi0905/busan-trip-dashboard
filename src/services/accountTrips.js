// @module src/services/accountTrips.js
// 계정 기반 여행 저장소 — public.trips / public.trip_collaborators (로그인 사용자 전용)
// 기존 공유 코드 방식(trip_dashboards)은 그대로 두고, 정식 로그인용 저장소를 따로 쓴다.
// SQL은 supabase-auth-schema.sql 을 Supabase SQL Editor에서 실행해야 열린다.
// (아직 실행 전이면 "저장소 준비 전" 안내를 돌려주고 앱은 평소처럼 동작한다)

import { STORAGE_KEY } from "../config/constants.js";
import { emailOf, getSession, getSupabaseClient } from "./auth.js";
import { switchTrip } from "../state/cloudSync.js";
import { getStoredTrips } from "../ui/trips.js";

export const ACCOUNT_SCHEMA_FILE = "supabase-auth-schema.sql";
export const ACCOUNT_STORAGE_NOT_READY = "계정 저장소가 아직 준비되지 않았어요. (운영자: supabase-auth-schema.sql 실행이 필요해요)";

/* 테이블이 없을 때(스키마 미적용) 오류인지 */
export function isMissingTableError(err) {
  if (!err) return false;
  const code = String(err.code || "");
  const msg = String(err.message || err.details || "");
  if (code === "42P01" || code === "PGRST205" || code === "PGRST204") return true;
  return /relation .* does not exist|could not find the table|schema cache/i.test(msg);
}

function client() {
  return getSupabaseClient();
}

/* =====================================================================
   내 계정 여행 목록
   ===================================================================== */
export async function listAccountTrips() {
  const c = client();
  if (!c) return { ok: false, error: "지금은 서버에 연결할 수 없어요.", trips: [] };
  const ses = await getSession();
  const user = ses.user;
  if (!user) return { ok: false, needLogin: true, error: "로그인이 필요해요.", trips: [] };
  try {
    const { data, error } = await c
      .from("trips")
      .select("id,owner_id,legacy_sync_id,title,destination,start_date,end_date,updated_at")
      .eq("is_deleted", false)
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) {
      if (isMissingTableError(error)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY, trips: [] };
      return { ok: false, error: error.message, trips: [] };
    }
    let collab = [];
    try {
      const r = await c.from("trip_collaborators").select("trip_id,role,status").eq("status", "approved");
      if (!r.error && Array.isArray(r.data)) collab = r.data;
    } catch (e) { /* 협업 테이블이 없어도 목록은 보여 준다 */ }
    const roleByTrip = {};
    collab.forEach((row) => { roleByTrip[row.trip_id] = row.role || "editor"; });
    const trips = await Promise.all((data || []).map(async (row) => {
      // 제목이 비어 있으면 저장된 여행 데이터의 meta에서 가져온다
      return {
        id: row.id,
        legacySyncId: row.legacy_sync_id || "",
        title: row.title || "이름 없는 여행",
        destination: row.destination || "",
        startDate: row.start_date || "",
        endDate: row.end_date || "",
        updatedAt: row.updated_at || "",
        role: row.owner_id === user.id ? "host" : (roleByTrip[row.id] || "editor")
      };
    }));
    return { ok: true, trips, user: { id: user.id, email: emailOf(user) } };
  } catch (e) {
    if (isMissingTableError(e)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY, trips: [] };
    return { ok: false, error: String((e && e.message) || e), trips: [] };
  }
}

/* =====================================================================
   지금 보고 있는 여행을 내 계정에 저장(처음이면 새로 만들고, 다음부터는 갱신)
   ===================================================================== */
export async function saveCurrentTripToAccount() {
  const c = client();
  if (!c) return { ok: false, error: "지금은 서버에 연결할 수 없어요." };
  const ses = await getSession();
  const user = ses.user;
  if (!user) return { ok: false, needLogin: true, error: "로그인이 필요해요." };
  const meta = (typeof state !== "undefined" && state && state.meta) || {};
  const syncId = String(currentSyncId || "");
  if (!syncId) return { ok: false, error: "저장할 여행을 찾지 못했어요." };
  try {
    // 같은 여행(legacy_sync_id)을 이미 내 계정에 저장해 두었으면 그 행을 갱신
    const existing = await c
      .from("trips")
      .select("id,owner_id")
      .eq("legacy_sync_id", syncId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (existing.error && isMissingTableError(existing.error)) {
      return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY };
    }
    const payload = {
      owner_id: user.id,
      legacy_sync_id: syncId,
      title: String(meta.title || "내 여행").slice(0, 120),
      destination: String(meta.destination || "").slice(0, 160),
      start_date: meta.startDate || null,
      end_date: meta.endDate || null,
      data: state,
      is_deleted: false,
      updated_at: new Date().toISOString()
    };
    if (existing.data && existing.data.id) {
      const { error } = await c.from("trips").update(payload).eq("id", existing.data.id);
      if (error) return isMissingTableError(error) ? { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY } : { ok: false, error: error.message };
      return { ok: true, id: existing.data.id, updated: true };
    }
    const { data, error } = await c.from("trips").insert(payload).select("id").maybeSingle();
    if (error) {
      if (isMissingTableError(error)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY };
      if (String(error.code) === "23505") return { ok: false, error: "이미 내 계정에 저장된 여행이에요. 새로고침 후 다시 시도해 주세요." };
      return { ok: false, error: error.message };
    }
    return { ok: true, id: (data && data.id) || "", updated: false };
  } catch (e) {
    if (isMissingTableError(e)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY };
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/* =====================================================================
   계정에 저장된 여행 열기 — 기기 저장본에 내려놓고 그 여행으로 이동
   ===================================================================== */
export function syncIdForAccountTrip(trip) {
  const legacy = String((trip && trip.legacySyncId) || "");
  if (legacy) return legacy;
  const id = String((trip && trip.id) || "").replace(/-/g, "");
  return id ? "acct-" + id.slice(0, 12) : "";
}

export async function openAccountTrip(trip) {
  const c = client();
  if (!c) return { ok: false, error: "지금은 서버에 연결할 수 없어요." };
  if (!trip || !trip.id) return { ok: false, error: "여행을 찾지 못했어요." };
  try {
    const { data, error } = await c.from("trips").select("id,legacy_sync_id,title,data").eq("id", trip.id).maybeSingle();
    if (error) {
      if (isMissingTableError(error)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY };
      return { ok: false, error: error.message };
    }
    if (!data || !data.data || !data.data.meta) return { ok: false, error: "이 여행의 일정 데이터가 비어 있어요." };
    const syncId = syncIdForAccountTrip({ id: data.id, legacySyncId: data.legacy_sync_id });
    try { localStorage.setItem(STORAGE_KEY + "_" + syncId, JSON.stringify(data.data)); } catch (e) {}
    await switchTrip(syncId);
    return { ok: true, syncId, title: data.title || data.data.meta.title || "" };
  } catch (e) {
    if (isMissingTableError(e)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY };
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/* =====================================================================
   기존 여행 가져오기 — 공유 코드(trip_dashboards)에 있던 내 여행을 계정으로 복사
   · 호스트로 만든 여행만 가져온다(동반인 여행은 호스트 계정에 그대로 둔다).
   · 이미 가져온 여행(같은 legacy_sync_id)은 건너뛴다.
   ===================================================================== */
export async function importLegacyTrips(onProgress) {
  const c = client();
  if (!c) return { ok: false, error: "지금은 서버에 연결할 수 없어요." };
  const ses = await getSession();
  const user = ses.user;
  if (!user) return { ok: false, needLogin: true, error: "로그인이 필요해요." };
  const myProfileId = (typeof myProfile !== "undefined" && myProfile && myProfile.id) || "";
  const all = getStoredTrips(myProfileId).filter((t) => t && t.syncId);
  const candidates = all.filter((t) => !/^qa-/i.test(t.syncId));
  let imported = 0, skipped = 0, failed = 0;
  const messages = [];
  for (let i = 0; i < candidates.length; i++) {
    const t = candidates[i];
    if (typeof onProgress === "function") {
      try { onProgress({ index: i + 1, total: candidates.length, title: t.title || t.syncId }); } catch (e) {}
    }
    try {
      const row = await c.from("trip_dashboards").select("data").eq("sync_id", t.syncId).maybeSingle();
      const doc = row && row.data && row.data.data;
      if (!doc || !doc.meta) { skipped++; continue; }
      // 내가 호스트인 여행만 (hostId가 없으면 코드 기본 여행 = 내 것으로 본다)
      const hostId = (doc.meta && doc.meta.hostId) || "";
      const isMine = !hostId || hostId === myProfileId;
      if (!isMine) { skipped++; continue; }
      const exists = await c.from("trips").select("id").eq("owner_id", user.id).eq("legacy_sync_id", t.syncId).maybeSingle();
      if (exists.error && isMissingTableError(exists.error)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY, imported, skipped, failed };
      if (exists.data && exists.data.id) { skipped++; continue; }
      const { error } = await c.from("trips").insert({
        owner_id: user.id,
        legacy_sync_id: t.syncId,
        title: String((doc.meta && doc.meta.title) || t.title || "내 여행").slice(0, 120),
        destination: String((doc.meta && doc.meta.destination) || "").slice(0, 160),
        start_date: (doc.meta && doc.meta.startDate) || null,
        end_date: (doc.meta && doc.meta.endDate) || null,
        data: doc,
        is_deleted: false,
        updated_at: new Date().toISOString()
      });
      if (error) {
        if (isMissingTableError(error)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY, imported, skipped, failed };
        failed++;
        messages.push(`${t.title || t.syncId}: ${error.message}`);
      } else {
        imported++;
      }
    } catch (e) {
      if (isMissingTableError(e)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY, imported, skipped, failed };
      failed++;
      messages.push(`${t.title || t.syncId}: ${String((e && e.message) || e)}`);
    }
  }
  return { ok: true, imported, skipped, failed, total: candidates.length, messages };
}

/* =====================================================================
   초대 링크로 들어온 여행에 동반인 참여 요청
   (RLS 때문에 아직 멤버가 아닌 여행은 읽을 수 없어, 서버 함수가 대신 확인한다)
   ===================================================================== */
export async function requestJoinTrip(tripRef) {
  const c = client();
  if (!c) return { ok: false, error: "지금은 서버에 연결할 수 없어요." };
  const ses = await getSession();
  if (!ses.user) return { ok: false, needLogin: true, error: "로그인이 필요해요." };
  const ref = String(tripRef || currentSyncId || "");
  if (!ref) return { ok: false, error: "참여할 여행을 찾지 못했어요." };
  try {
    const { data, error } = await c.rpc("request_trip_join", { p_trip_ref: ref });
    if (error) {
      const msg = String(error.message || "");
      if (/trip_not_found/.test(msg)) return { ok: false, error: "이 링크의 여행을 계정에서 찾지 못했어요. 호스트가 아직 계정에 저장하지 않은 여행이에요." };
      if (/not logged in|jwt/i.test(msg)) return { ok: false, needLogin: true, error: "로그인이 필요해요." };
      if (isMissingTableError(error) || /function .* does not exist/i.test(msg)) return { ok: false, notReady: true, error: ACCOUNT_STORAGE_NOT_READY };
      return { ok: false, error: msg };
    }
    return { ok: true, tripId: data || "" };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/* 동반인 승인 대기 목록(호스트 시점) — 계정 저장소에 쌓인 신청 */
export async function listJoinRequests(tripId) {
  const c = client();
  if (!c || !tripId) return { ok: false, requests: [] };
  try {
    const { data, error } = await c.from("trip_collaborators").select("user_id,role,status,created_at").eq("trip_id", tripId).eq("status", "pending");
    if (error) return { ok: false, requests: [], error: error.message };
    return { ok: true, requests: data || [] };
  } catch (e) {
    return { ok: false, requests: [], error: String((e && e.message) || e) };
  }
}

export async function approveJoinRequest(tripId, userId, role) {
  const c = client();
  if (!c) return { ok: false, error: "지금은 서버에 연결할 수 없어요." };
  try {
    const { error } = await c.from("trip_collaborators")
      .update({ status: "approved", role: role === "viewer" ? "viewer" : "editor" })
      .eq("trip_id", tripId).eq("user_id", userId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}
