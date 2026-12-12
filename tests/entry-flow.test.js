// 첫 진입·프로필 불러오기·초대/공유 링크 회귀 테스트 (jsdom)
// 실행: node tests/entry-flow.test.js   (node 18 이상, jsdom 필요)
//
// 사용자 제보: "새로운 링크로 여행 웹페이지 들어가면 여행이 안 떠 / 기존 프로필 불러오기해도
// 새로고침을 한번 더 해야 뜨거나 / 동행인은 초대하기 링크를 또 보내서 들어와야 해"
// → 링크가 가리키는 여행이 프로필을 불러오는 순간 '가장 최근 내 여행'으로 바뀌던 문제,
//   내 여행 목록이 이 기기에만 있어 새 기기에서 안 보이던 문제, 늦게 도착한 클라우드 응답이
//   지금 여행을 덮어쓰던 문제를 고정한다.
const fs = require("fs");
const path = require("path");
const nodeCrypto = require("crypto");
const { JSDOM, VirtualConsole } = require("jsdom");

process.on("unhandledRejection", () => {});

const { appHtml } = require("./helpers/app-html");
const html = appHtml();
const sha256Hex = (s) => nodeCrypto.createHash("sha256").update(String(s), "utf8").digest("hex");
const results = [];
const ok = (name, cond, extra) => results.push({ name, pass: !!cond, extra });

const trip = (title, hostId, extra) => Object.assign({
  meta: { title, hostId, startDate: "2027-01-10", endDate: "2027-01-11", destination: title },
  days: [{ day: 1, date: "2027-01-10", label: "1일차", items: [{ id: "i1", place: "장소", lat: 37.5, lng: 127.0 }] }],
  expenses: [], members: [], joinRequests: [], checklist: [], packing: [], notes: [],
}, extra || {});

const profile = (id, nickname, extra) => Object.assign({
  id, nickname, avatar: "", passHash: "", bio: "", likes: [], updatedAt: new Date().toISOString(),
}, extra || {});

/* postgrest-js 의 contains() 직렬화를 그대로 흉내낸다.
   배열을 그대로 넘기면 `cs.{[object Object]}` 가 되어 서버가 400을 내던 실제 버그를 재현한다. */
const pgContains = (value) => typeof value === "string"
  ? `cs.${value}`
  : Array.isArray(value)
    ? `cs.{${value.join(",")}}`
    : `cs.${JSON.stringify(value)}`;

// `cs.` 뒤의 JSONB 값을 꺼낸다. 서버와 같이 JSON 이 깨졌으면 null(=400) 로 본다.
const pgContainsValue = (value) => {
  const raw = pgContains(value);
  try { return JSON.parse(raw.slice(3)); } catch { return null; }
};

/* 가짜 Supabase — 행 저장소 + 늦은 응답(delays) 지원 */
function makeFakeCloud(seedRows, delays) {
  const rows = JSON.parse(JSON.stringify(seedRows || {}));
  const upserts = [];
  const updatedAt = () => new Date().toISOString();
  const client = {
    from() {
      const q = {
        _filters: [],
        select() { return q; },
        eq(col, val) { q._filters.push(["eq", col, val]); return q; },
        contains(col, val) { q._filters.push(["cs", col, val]); return q; },
        delete() { return q; },
        async maybeSingle() {
          const hit = q._filters.find((f) => f[1] === "sync_id");
          const id = hit ? hit[2] : null;
          const delay = (delays && delays[id]) || 0;
          if (delay) await new Promise((r) => setTimeout(r, delay));
          return Object.prototype.hasOwnProperty.call(rows, id)
            ? { data: { data: rows[id], updated_at: updatedAt() }, error: null }
            : { data: null, error: null };
        },
        // select(...).eq(...).contains(...) 목록 조회 (await)
        then(resolve) {
          const out = Object.keys(rows).map((id) => ({
            sync_id: id, updated_at: updatedAt(),
            meta: rows[id] && rows[id].meta, members: (rows[id] && rows[id].members) || [],
          }));
          const filtered = out.filter((r) => q._filters.every(([op, col, val]) => {
            if (op === "eq" && col === "data->meta->>hostId") return r.meta && r.meta.hostId === val;
            if (op === "cs" && col === "data->members") {
              const want = pgContainsValue(val);              // 실제 서버는 깨진 JSON 이면 HTTP 400
              if (!Array.isArray(want)) return false;
              return want.every((w) => (r.members || []).some((m) => m && m.id === w.id));
            }
            return true;
          }));
          resolve({ data: filtered, error: null });
        },
        async upsert(row) { upserts.push(row); rows[row.sync_id] = row.data; return { error: null }; },
      };
      return q;
    },
    channel() { const c = { on() { return c; }, subscribe() { return c; } }; return c; },
    removeChannel() {},
  };
  return { client: { createClient: () => client }, rows, upserts };
}

function makeDom(url, seed, cloud) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push("jsdomError: " + ((e.detail && e.detail.message) || e.message)));
  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    url,
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      if (!window.TextEncoder) { const u = require("util"); window.TextEncoder = u.TextEncoder; window.TextDecoder = u.TextDecoder; }
      window.fetch = () => Promise.reject(new Error("offline-test"));
      window.structuredClone = (o) => JSON.parse(JSON.stringify(o));
      window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      window.Notification = class { static permission = "denied"; static requestPermission() { return Promise.resolve("denied"); } };
      window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
      window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      window.HTMLElement.prototype.scrollIntoView = () => {};
      window.scrollTo = () => {};
      window.print = () => {};
      window.alert = (m) => { (window.__alerts = window.__alerts || []).push(String(m)); };
      window.confirm = () => true;
      Object.defineProperty(window.crypto, "subtle", {
        value: { digest: async (a, d) => nodeCrypto.createHash("sha256").update(Buffer.from(d)).digest().buffer },
      });
      Object.entries(seed || {}).forEach(([k, v]) => window.localStorage.setItem(k, v));
      if (cloud) window.supabase = cloud.client;
    },
  });
  return { dom, w: dom.window, errors };
}

const settle = (ms) => new Promise((r) => setTimeout(r, ms || 400));
const isOpen = (w, id) => w.document.getElementById(id)?.classList.contains("open");
const unlocked = (w) => w.document.body.classList.contains("unlocked");

const KEY_TRIPS = (id) => `busan_trip_my_trips_v1_${id}`;
const KEY_TRIP = (id) => `busan_trip_dashboard_v1_${id}`;
const ANON = JSON.stringify({ id: "u_anon", nickname: "", avatar: "" });

/* 내 여행이 이 기기에 하나도 없는 상태(새 기기·캐시 삭제) + 저장된 프로필만 있는 기기 */
const seedFreshDevice = () => ({
  busan_trip_my_profile_v1: ANON,
  busan_trip_saved_profiles_v1: JSON.stringify([
    { id: "u_me", nickname: "가연", avatar: "", passHash: sha256Hex("pw1234"), bio: "", likes: [], at: new Date().toISOString() },
  ]),
});

(async () => {
  try {
    // ---------------------------------------------------------------
    // 1) 시나리오 A: 새 기기에서 기본 URL 첫 진입 → 저장된 내 프로필을 고르면
    //    코드 기본 여행(부산)이 아니라 클라우드에 있는 '내 여행'이 한 번에 열린다.
    // ---------------------------------------------------------------
    {
      const cloud = makeFakeCloud({
        "busan-2027-gayeon": trip("부산 2박 3일 여행", "u_someoneelse"),   // 남의/기본 여행
        "my-trip-aaa": trip("내 서울 여행", "u_me"),
        "shared-bbb": trip("동반인 제주 여행", "u_host2", { members: [{ id: "u_me", nickname: "가연", role: "editor" }] }),
      });
      const { w } = makeDom("https://hobi0905.github.io/busan-trip-dashboard/", seedFreshDevice(), cloud);
      await settle(700);
      ok("A: 새 기기 첫 화면은 프로필 창", isOpen(w, "profile-modal"), "");
      await w.eval("switchProfile('u_me')");
      await settle(900);
      const ids = w.eval("JSON.stringify(getMyTrips().map(t=>t.syncId))");
      ok("A: 프로필을 고르면 내 여행(호스트)이 한 번에 열린다",
        w.eval("currentSyncId") === "my-trip-aaa" && w.eval("state.meta.title") === "내 서울 여행",
        `${w.eval("currentSyncId")} / ${w.eval("state.meta.title")} / trips ${ids}`);
      ok("A: 남의 기본 여행으로 떨어지지 않는다", w.eval("currentSyncId") !== "busan-2027-gayeon", w.eval("currentSyncId"));
      ok("A: 입장 요청 창 없이 바로 열린다", !isOpen(w, "join-modal") && unlocked(w), "");
      ok("A: 클라우드에서 찾은 동반 여행도 목록에 들어온다", /shared-bbb/.test(ids), ids);
      w.close();
    }

    // ---------------------------------------------------------------
    // 2) 시나리오 B: 공유 링크(?trip=…, invite 없음)로 들어와 '기존 프로필 불러오기'를 해도
    //    링크가 가리키는 여행이 그대로 열린다(가장 최근 내 여행으로 튀지 않는다).
    // ---------------------------------------------------------------
    {
      const cloud = makeFakeCloud({
        "old-trip-777": trip("가연의 옛 여행", "u_me"),
        "link-trip-999": trip("링크로 받은 여행", "u_host3"),
        "__profile__:가연": profile("u_me", "가연", { passHash: sha256Hex("pw1234") }),
      });
      const seed = Object.assign(seedFreshDevice(), {
        [KEY_TRIPS("u_me")]: JSON.stringify([
          { syncId: "old-trip-777", title: "가연의 옛 여행", hostId: "u_me", lastOpenedAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        ]),
      });
      const { w } = makeDom("https://hobi0905.github.io/busan-trip-dashboard/?trip=link-trip-999", seed, cloud);
      await settle(700);
      w.eval("openProfileModal(true); setProfileMode('login');");
      w.document.getElementById("prof-nickname").value = "가연";
      w.document.getElementById("prof-password").value = "pw1234";
      await w.eval("submitProfileModal()");
      await settle(900);
      ok("B: 공유 링크 + 기존 프로필 불러오기 → 링크의 여행이 그대로 열린다",
        w.eval("currentSyncId") === "link-trip-999" && w.eval("state.meta.title") === "링크로 받은 여행",
        `${w.eval("currentSyncId")} / ${w.eval("state.meta.title")}`);
      ok("B: 주소의 ?trip= 도 그대로 남는다", /trip=link-trip-999/.test(w.location.search), w.location.search);
      ok("B: 동반인이 아니면 입장 요청 창이 뜬다(승인 전 잠금)",
        isOpen(w, "join-modal") && !unlocked(w), "");
      w.close();
    }

    // ---------------------------------------------------------------
    // 3) 시나리오 B2: 새 기기에서 '기존 프로필 불러오기'(닉네임+비밀번호)만으로
    //    내 여행 목록·최근 여행이 열린다(새로고침 불필요).
    // ---------------------------------------------------------------
    {
      const cloud = makeFakeCloud({
        "busan-2027-gayeon": trip("부산 2박 3일 여행", "u_someoneelse"),
        "mine-111": trip("내 강릉 여행", "u_me"),
        "__profile__:가연": profile("u_me", "가연", { passHash: sha256Hex("pw1234") }),
      });
      const { w } = makeDom("https://hobi0905.github.io/busan-trip-dashboard/", seedFreshDevice(), cloud);
      await settle(700);
      w.eval("openProfileModal(true); setProfileMode('login');");
      w.document.getElementById("prof-nickname").value = "가연";
      w.document.getElementById("prof-password").value = "pw1234";
      await w.eval("submitProfileModal()");
      await settle(900);
      ok("B2: 새 기기 로그인 → 코드 기본 여행이 아니라 내 여행이 열린다",
        w.eval("currentSyncId") === "mine-111" && w.eval("state.meta.title") === "내 강릉 여행",
        `${w.eval("currentSyncId")} / ${w.eval("state.meta.title")}`);
      ok("B2: 남의 여행 때문에 입장 요청 창이 뜨지 않는다", !isOpen(w, "join-modal") && unlocked(w), "");
      w.close();
    }

    // ---------------------------------------------------------------
    // 4) 시나리오 C: 동행인이 초대 링크로 처음 들어와 새 프로필을 만들면
    //    한 번에 초대 여행 + 승인 요청 창이 뜨고, 호스트가 승인하면
    //    새로고침·링크 재전송 없이 열린다(화면 복귀 시 다시 확인).
    // ---------------------------------------------------------------
    {
      const cloud = makeFakeCloud({
        "invite-trip-321": trip("초대받은 제주 여행", "u_host4"),
      });
      const { w } = makeDom("https://hobi0905.github.io/busan-trip-dashboard/?trip=invite-trip-321&invite=1",
        { busan_trip_my_profile_v1: ANON }, cloud);
      await settle(700);
      w.eval("openProfileModal(true); setProfileMode('create');");
      w.document.getElementById("prof-nickname").value = "규정";
      w.document.getElementById("prof-password").value = "pw1234";
      await w.eval("submitProfileModal()");
      await settle(900);
      ok("C: 새 프로필을 만들어도 초대 여행이 그대로 열린다",
        w.eval("currentSyncId") === "invite-trip-321" && w.eval("state.meta.title") === "초대받은 제주 여행",
        `${w.eval("currentSyncId")} / ${w.eval("state.meta.title")}`);
      ok("C: 승인 요청 창이 바로 뜬다", isOpen(w, "join-modal"), "");
      w.eval("sendJoinRequest()");
      await settle(300);
      ok("C: 요청 뒤 대기 안내",
        /승인을 기다리는 중/.test(w.document.getElementById("join-status-box").textContent), "");

      // 호스트가 승인 (클라우드 행에 멤버 추가) → 화면으로 돌아오면 자동으로 열린다
      const guestId = w.eval("myProfile.id");
      cloud.rows["invite-trip-321"].members = [{ id: guestId, nickname: "규정", role: "editor" }];
      cloud.rows["invite-trip-321"].joinRequests = [];
      w.document.dispatchEvent(new w.Event("visibilitychange"));
      await settle(600);
      ok("C: 호스트 승인 뒤 새로고침 없이 일정이 열린다",
        !isOpen(w, "join-modal") && unlocked(w), `join ${isOpen(w, "join-modal")} / unlocked ${unlocked(w)}`);
      w.close();
    }

    // ---------------------------------------------------------------
    // 5) 회귀: 링크로 처음 들어온 여행(로컬 저장본 없음)을
    //    코드 기본 부산 일정으로 클라우드에 덮어쓰지 않는다.
    // ---------------------------------------------------------------
    {
      const cloud = makeFakeCloud({ "unknown-trip-555": trip("아직 못 받은 여행", "u_host5") });
      const { w } = makeDom("https://hobi0905.github.io/busan-trip-dashboard/?trip=nowhere-404", { busan_trip_my_profile_v1: ANON }, cloud);
      await settle(800);
      const pushed = cloud.upserts.map((u) => u.sync_id);
      ok("5: 없는 여행 링크로 들어와도 기본 일정을 클라우드에 밀어 넣지 않는다",
        !pushed.includes("nowhere-404"), pushed.join(",") || "(없음)");
      w.close();
    }

    // ---------------------------------------------------------------
    // 6) 회귀: 늦게 도착한 이전 여행의 클라우드 응답이 지금 여행을 덮어쓰지 않는다.
    // ---------------------------------------------------------------
    {
      const cloud = makeFakeCloud({
        "slow-trip-1": trip("느린 여행", "u_me"),
        "fast-trip-2": trip("지금 여행", "u_me"),
      }, { "slow-trip-1": 700 });
      const seed = Object.assign(seedFreshDevice(), {
        [KEY_TRIPS("u_me")]: JSON.stringify([
          { syncId: "slow-trip-1", title: "느린 여행", hostId: "u_me", lastOpenedAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" },
        ]),
      });
      const { w } = makeDom("https://hobi0905.github.io/busan-trip-dashboard/", seed, cloud);
      await settle(150);
      w.eval("switchProfile('u_me')");            // slow-trip-1 을 여는 중
      await settle(120);
      await w.eval("switchTrip('fast-trip-2')");  // 도중에 다른 여행으로 전환
      await settle(1200);                         // 느린 응답이 도착할 시간
      ok("6: 늦게 온 이전 여행 응답이 지금 여행을 덮어쓰지 않는다",
        w.eval("currentSyncId") === "fast-trip-2" && w.eval("state.meta.title") === "지금 여행",
        `${w.eval("currentSyncId")} / ${w.eval("state.meta.title")}`);
      w.close();
    }
  } catch (e) {
    results.push({ name: "테스트 실행 오류", pass: false, extra: e.stack });
  }

  let failed = 0;
  results.forEach((r) => {
    if (!r.pass) failed++;
    console.log(`${r.pass ? "✅" : "❌"} ${r.name}${r.extra ? "  — " + r.extra : ""}`);
  });
  console.log(`\n${results.length - failed}/${results.length} 통과`);
  process.exit(failed ? 1 : 0);
})();
