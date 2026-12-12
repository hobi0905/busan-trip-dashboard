// ☁️ 클라우드 여행 목록 복원 회귀 테스트 (jsdom)
// 실행: node tests/cloud-trip-list.test.js
//
// 사용자 제보: "초대(동반인) 여행이 새 기기에서 클라우드 복원되지 않는다"
// 원인 1) `.contains("data->members", [{ id }])` — postgrest-js 가 배열을
//         `cs.{[object Object]}` 로 직렬화해 PostgREST 가 HTTP 400(invalid input syntax for type json).
//         → 동반인 여행 행을 아예 못 받아 왔다.
// 원인 2) 동반인으로 찾은 여행은 기기에 여행 데이터가 없어 members 목록을 모르므로
//         tripRoleOf 가 'guest' 로 판단 → myTripPool 에서 걸러져 새 여행 시작 화면으로 떨어졌다.
// 이 테스트는 두 가지가 다시 깨지지 않게 고정한다.
const nodeCrypto = require("crypto");
const { JSDOM, VirtualConsole } = require("jsdom");

process.on("unhandledRejection", () => {});

const { appHtml } = require("./helpers/app-html");
const html = appHtml();
const sha256Hex = (s) => nodeCrypto.createHash("sha256").update(String(s), "utf8").digest("hex");
const results = [];
const ok = (name, cond, extra) => results.push({ name, pass: !!cond, extra });

/* postgrest-js 의 contains() 직렬화 (v1 PostgrestFilterBuilder 와 같은 규칙) */
const pgContains = (value) => typeof value === "string"
  ? `cs.${value}`
  : Array.isArray(value)
    ? `cs.{${value.join(",")}}`
    : `cs.${JSON.stringify(value)}`;

const trip = (title, hostId, extra) => Object.assign({
  meta: { title, hostId, startDate: "2027-01-10", endDate: "2027-01-11", destination: title },
  days: [{ day: 1, date: "2027-01-10", label: "1일차", items: [] }],
  expenses: [], members: [], joinRequests: [], checklist: [], packing: [], notes: [],
}, extra || {});

const profile = (id, nickname, extra) => Object.assign({
  id, nickname, avatar: "", passHash: "", bio: "", likes: [], updatedAt: new Date().toISOString(),
}, extra || {});

/* 서버(PostgREST)를 흉내내는 가짜 Supabase — 필터를 실제 직렬화 규칙으로 해석한다 */
function makeServerCloud(seedRows) {
  const rows = JSON.parse(JSON.stringify(seedRows || {}));
  const queries = [];
  const client = {
    from(table) {
      const q = {
        _filters: [],
        _select: "",
        select(sel) { q._select = sel; return q; },
        eq(col, val) { q._filters.push(["eq", col, val]); return q; },
        contains(col, val) {
          queries.push({ table, col, value: val, serialized: pgContains(val) });
          q._filters.push(["cs", col, val]);
          return q;
        },
        delete() { return q; },
        async maybeSingle() {
          const hit = q._filters.find((f) => f[1] === "sync_id");
          const id = hit ? hit[2] : null;
          return Object.prototype.hasOwnProperty.call(rows, id)
            ? { data: { data: rows[id], updated_at: new Date().toISOString() }, error: null }
            : { data: null, error: null };
        },
        then(resolve) {
          const out = Object.keys(rows).map((id) => ({
            sync_id: id,
            updated_at: new Date().toISOString(),
            meta: rows[id] && rows[id].meta,
            members: (rows[id] && rows[id].members) || [],
          }));
          let failed = null;
          const filtered = out.filter((r) => q._filters.every(([op, col, val]) => {
            if (op === "eq" && col === "data->meta->>hostId") return r.meta && r.meta.hostId === val;
            if (op === "cs" && col === "data->members") {
              let want = null;
              try { want = JSON.parse(pgContains(val).slice(3)); } catch { want = null; }
              if (!Array.isArray(want)) { failed = "invalid input syntax for type json"; return false; }
              return want.every((w) => (r.members || []).some((m) => m && m.id === w.id));
            }
            return true;
          }));
          resolve(failed ? { data: null, error: { message: failed }, status: 400 } : { data: filtered, error: null, status: 200 });
        },
      };
      return q;
    },
    channel() { const c = { on() { return c; }, subscribe() { return c; } }; return c; },
    removeChannel() {},
  };
  return { client: { createClient: () => client }, rows, queries };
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

const ANON = JSON.stringify({ id: "u_anon", nickname: "", avatar: "" });
const KEY_TRIPS = (id) => `busan_trip_my_trips_v1_${id}`;
const seedFreshDevice = () => ({
  busan_trip_my_profile_v1: ANON,
  busan_trip_saved_profiles_v1: JSON.stringify([
    { id: "u_me", nickname: "가연", avatar: "", passHash: sha256Hex("pw1234"), bio: "", likes: [], at: new Date().toISOString() },
  ]),
});

(async () => {
  try {
    // ---------------------------------------------------------------
    // 1) 쿼리 직렬화: 동반인 조회는 JSON 문자열(`cs.[{"id":"…"}]`)로 나가야 한다.
    //    배열을 넘기면 `cs.{[object Object]}` → HTTP 400 이 되던 회귀.
    // ---------------------------------------------------------------
    {
      const cloud = makeServerCloud({ "shared-bbb": trip("동반인 제주 여행", "u_host2", { members: [{ id: "u_me", role: "editor" }] }) });
      const { w } = makeDom("https://hobi0905.github.io/busan-trip-dashboard/", { busan_trip_my_profile_v1: ANON }, cloud);
      await settle(500);
      const found = await w.eval("syncTripListFromCloud('u_me')");
      const containsCall = cloud.queries.find((q) => q.col === "data->members");
      ok("1: members 필터를 보낸다", !!containsCall, cloud.queries.map((q) => q.col).join(","));
      ok("1: members 필터 값은 JSON 문자열", containsCall && typeof containsCall.value === "string"
        && containsCall.value === JSON.stringify([{ id: "u_me" }]), containsCall && String(containsCall.value));
      ok("1: 직렬화가 cs.[{\"id\":\"u_me\"}]", containsCall && containsCall.serialized === 'cs.[{"id":"u_me"}]',
        containsCall && containsCall.serialized);
      ok("1: [object Object] 로 직렬화되지 않는다", containsCall && !/\[object Object\]/.test(containsCall.serialized),
        containsCall && containsCall.serialized);
      ok("1: 서버 400 없이 동반인 여행을 받아 온다", Array.isArray(found) && found.includes("shared-bbb"), JSON.stringify(found));
      w.close();
    }

    // ---------------------------------------------------------------
    // 2) 새 기기 + 저장된 프로필 → '동반인으로만 참여한 여행'도 클라우드에서 복원돼 바로 열린다.
    //    (호스트 여행이 하나도 없는 계정 = 제보 그대로의 상황)
    // ---------------------------------------------------------------
    {
      const cloud = makeServerCloud({
        "shared-only-1": trip("함께 가는 강릉 여행", "u_host9", { members: [{ id: "u_me", nickname: "가연", role: "editor" }] }),
        "not-mine-1": trip("남의 여행", "u_stranger"),
      });
      const { w } = makeDom("https://hobi0905.github.io/busan-trip-dashboard/", seedFreshDevice(), cloud);
      await settle(600);
      await w.eval("switchProfile('u_me')");
      await settle(1200);
      const ids = w.eval("JSON.stringify(getMyTrips().map(t=>t.syncId))");
      ok("2: 동반인 여행이 내 여행 목록에 들어온다", /shared-only-1/.test(ids), ids);
      ok("2: 동반인 여행이 바로 열린다(새 여행 시작 화면으로 떨어지지 않는다)",
        w.eval("currentSyncId") === "shared-only-1" && w.eval("state.meta.title") === "함께 가는 강릉 여행",
        `${w.eval("currentSyncId")} / ${w.eval("state.meta.title")}`);
      ok("2: 역할이 guest 가 아니라 editor 로 복원된다", w.eval("tripRoleOf('shared-only-1')") === "editor",
        w.eval("tripRoleOf('shared-only-1')"));
      ok("2: 승인된 동반인이라 입장 요청 창 없이 열린다", !isOpen(w, "join-modal") && unlocked(w),
        `join ${isOpen(w, "join-modal")} / unlocked ${unlocked(w)}`);
      w.eval("renderMyTrips()");
      const listTxt = w.document.getElementById("my-trips-list").textContent;
      ok("2: 목록에 '동반인' 배지로 보인다", /동반인/.test(listTxt) && /강릉/.test(listTxt), listTxt.replace(/\s+/g, " ").slice(0, 80));
      ok("2: 내가 속하지 않은 여행은 목록에 넣지 않는다", !/not-mine-1/.test(ids), ids);
      w.close();
    }

    // ---------------------------------------------------------------
    // 3) 호스트 여행과 동반인 여행이 섞여 있으면 둘 다 복원되고, 최근 순으로 고른다.
    // ---------------------------------------------------------------
    {
      const cloud = makeServerCloud({
        "mine-host-1": trip("내 서울 여행", "u_me"),
        "shared-2": trip("동반인 부산 여행", "u_host9", { members: [{ id: "u_me", nickname: "가연", role: "viewer" }] }),
      });
      const { w } = makeDom("https://hobi0905.github.io/busan-trip-dashboard/", seedFreshDevice(), cloud);
      await settle(600);
      await w.eval("switchProfile('u_me')");
      await settle(1200);
      const ids = w.eval("JSON.stringify(getMyTrips().map(t=>t.syncId))");
      ok("3: 호스트·동반인 여행이 모두 복원된다", /mine-host-1/.test(ids) && /shared-2/.test(ids), ids);
      ok("3: 호스트 여행은 host, 동반인 여행은 받은 역할로 구분된다",
        w.eval("tripRoleOf('mine-host-1')") === "host" && w.eval("tripRoleOf('shared-2')") === "viewer",
        `${w.eval("tripRoleOf('mine-host-1')")} / ${w.eval("tripRoleOf('shared-2')")}`);
      ok("3: 열린 여행은 내 여행 중 하나다", /mine-host-1|shared-2/.test(w.eval("currentSyncId")), w.eval("currentSyncId"));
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
