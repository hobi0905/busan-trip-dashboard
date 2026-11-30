// 🏨 숙소 출발·복귀 카드 회귀 테스트 (jsdom)
//   · 출발은 그날 맨 위, 복귀는 그날 맨 아래 (보기·편집 모드 모두)
//   · 편집 모드에서 예약 카드도 같은 목록에서 ≡ 로 끌어 옮길 수 있다 (day.feedOrder)
//   · 호텔 카드 앞뒤로 🧭 구간 길찾기 커넥터가 생기고, 모달·저장·경비까지 이어진다
// 준비: npm i jsdom  ·  실행: node tests/hotel-cards.test.js
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

process.on("unhandledRejection", () => {});

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const errors = [];
const vc = new VirtualConsole();
vc.on("jsdomError", (e) => errors.push("jsdomError: " + ((e.detail && e.detail.stack) || e.stack || e.message)));
vc.on("error", (...a) => errors.push("console.error: " + a.join(" ")));

const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "https://hobi0905.github.io/busan-trip-dashboard/?trip=qa-hotel-cards",
  pretendToBeVisual: true,
  virtualConsole: vc,
  beforeParse(window) {
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    window.fetch = () => Promise.reject(new Error("offline-test"));
    window.structuredClone = (o) => JSON.parse(JSON.stringify(o));
    window.Notification = class { static permission = "denied"; static requestPermission() { return Promise.resolve("denied"); } };
    window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
    window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    window.HTMLElement.prototype.scrollIntoView = () => {};
    window.scrollTo = () => {};
    window.print = () => {};
    window.alert = (m) => { (window.__alerts = window.__alerts || []).push(String(m)); };
    window.confirm = () => true;
    if (!window.navigator.clipboard) {
      Object.defineProperty(window.navigator, "clipboard", { value: { writeText: () => Promise.resolve() } });
    }
  },
});

const w = dom.window;
const ev = (code) => w.eval(code);
const results = [];
const ok = (name, cond, extra) => results.push({ name, pass: !!cond, extra });

const TRANSIT_STUB = {
  status: "OK",
  routes: [
    { properties: { type: "SUBWAY", totalTime: 1108, transfers: 0, fare: { value: 1550 } },
      steps: [{ properties: { type: "SUBWAY", guidance: "6호선 (광흥창 > 용산)" } }] },
    { properties: { type: "BUS", totalTime: 2301, transfers: 0, fare: { min: 0, max: 2500 } },
      steps: [{ properties: { type: "BUS", guidance: "간선 7016 (마포 > 용산)" } }] },
    { properties: { type: "BUS_AND_SUBWAY", totalTime: 2298, transfers: 1, fare: { value: 1500 } },
      steps: [{ properties: { type: "BUS", guidance: "간선 271 (마포 > 용산)" } }] }
  ]
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

setTimeout(async () => {
  try {
    const list = () => w.document.getElementById("timeline-list");
    const viewCards = () => [...list().querySelectorAll(".card")];
    const editRows = () => [...list().querySelectorAll(".tl-edit-row")];
    const rowLabel = (r) => r.textContent.replace(/\s+/g, " ").trim();
    const brAfter = (row) => {
      const sib = row && row.nextElementSibling;
      return sib && sib.classList.contains("tl-br") ? sib : null;
    };

    // ── 준비: 1박 2일 숙소(1/31~2/2) + 2일차 일정 2곳 ─────────────────────────
    ev(`editMode = false; currentDay = 2;
      state.meta = { title:'숙소 카드 테스트', destination:'서울', startDate:'2027-01-31', endDate:'2027-02-02', travelers:2, tripType:'domestic', country:'대한민국' };
      state.days = [
        { day:1, date:'2027-01-31', label:'1일차', items:[ { id:'hc-1', time:'15:00', place:'광화문', lat:37.5759, lng:126.9769 } ] },
        { day:2, date:'2027-02-01', label:'2일차', items:[
          { id:'hc-2', time:'10:00', place:'아이파크몰 용산점', lat:37.5299, lng:126.9647 },
          { id:'hc-3', time:'13:00', place:'혼고집 용산아이파크몰점', lat:37.5297, lng:126.9651 }
        ] },
        { day:3, date:'2027-02-02', label:'3일차', items:[ { id:'hc-4', time:'12:00', place:'서울역', lat:37.5547, lng:126.9707 } ] }
      ];
      state.bookings = [{ id:'hc-hotel', type:'hotel', name:'신라스테이 마포', inDate:'2027-01-31', outDate:'2027-02-02', inTime:'15:00', outTime:'11:00', lat:37.5564, lng:126.9462, price:240000, payStatus:'paid' }];
      state.expenses = []; state.savedPlaces = []; PM_TRANSIT_CACHE.clear(); saveState();`);

    // 1) 보기 모드 — 출발이 맨 위, 복귀가 맨 아래
    const v1 = viewCards().map(c => c.textContent.replace(/\s+/g, " ").trim());
    ok("보기 모드: 숙소 출발이 그날 맨 위", /신라스테이 마포 출발/.test(v1[0] || ""), v1[0] || "없음");
    ok("보기 모드: 숙소 복귀가 그날 맨 아래", /신라스테이 마포 복귀/.test(v1[v1.length - 1] || ""), v1[v1.length - 1] || "없음");
    ok("보기 모드: 카드 순서 (출발 → 일정 → 복귀)", v1.length === 4 && /아이파크몰/.test(v1[1]) && /혼고집/.test(v1[2]), v1.map(s => s.slice(0, 24)).join(" | "));

    // 2) 편집 모드 — 같은 목록에 예약 카드도 들어오고 ≡ 로 끌 수 있다
    ev("editMode = true; renderTimeline();");
    const r1 = editRows();
    ok("편집 모드: 숙소 출발이 맨 위", r1.length === 4 && r1[0].getAttribute("data-virtual-id") === "1"
      && /신라스테이 마포 출발/.test(rowLabel(r1[0])), r1.map(rowLabel).join(" | "));
    ok("편집 모드: 숙소 복귀가 맨 아래", r1[3] && r1[3].getAttribute("data-virtual-id") === "1"
      && /신라스테이 마포 복귀/.test(rowLabel(r1[3])), rowLabel(r1[3] || {}));
    ok("편집 모드: 숙소 카드도 ≡ 드래그 손잡이", !!r1[0].querySelector('[data-drag-handle="1"]')
      && !!r1[3].querySelector('[data-drag-handle="1"]'), "handles");
    ok("편집 모드: 예약 카드에는 삭제·복사 버튼 없음", !r1[0].querySelector(".tl-edit-del") && !r1[0].querySelector(".tl-edit-copy")
      && !r1[3].querySelector(".tl-edit-del"), "버튼");
    ok("편집 모드: 숙소 카드 사이에 일정 2곳이 그대로", /아이파크몰/.test(rowLabel(r1[1])) && /혼고집/.test(rowLabel(r1[2])), r1.map(rowLabel).join(" | "));

    // 3) 호텔 카드 앞뒤 구간 길찾기 커넥터
    const brTop = brAfter(r1[0]);
    const brBottom = brAfter(r1[2]);
    ok("길찾기: 숙소 출발 → 첫 일정 커넥터", !!brTop && /신라스테이 마포 → 아이파크몰 용산점/.test(brTop.textContent + (brTop.querySelector(".tl-br-btn") || {}).title || ""),
      brTop ? brTop.textContent.replace(/\s+/g, " ").trim() : "없음");
    ok("길찾기: 마지막 일정 → 숙소 복귀 커넥터", !!brBottom && /혼고집 용산아이파크몰점 → 신라스테이 마포/.test(brBottom.textContent + (brBottom.querySelector(".tl-br-btn") || {}).title || ""),
      brBottom ? brBottom.textContent.replace(/\s+/g, " ").trim() : "없음");
    ok("길찾기: 카드 사이 3구간 모두 커넥터", list().querySelectorAll(".tl-br-edit").length === 3,
      String(list().querySelectorAll(".tl-br-edit").length));

    // 4) 숙소 카드 옆 커넥터를 누르면 모달이 열리고 카카오 루트 3개
    const realFetch = w.fetch;
    const transitCalls = [];
    w.fetch = (url, opt) => {
      if (String(url).includes("kakao-transit")) {
        transitCalls.push(JSON.parse((opt && opt.body) || "{}"));
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(JSON.stringify(TRANSIT_STUB))) });
      }
      return Promise.reject(new Error("offline-test"));
    };
    brTop.querySelector(".tl-br-btn").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
    await wait(120);
    ok("길찾기: 숙소 카드 클릭으로 모달 열림", w.document.getElementById("between-route-modal").classList.contains("open"), "");
    const ep = w.document.getElementById("br-endpoints").textContent.replace(/\s+/g, " ");
    ok("길찾기: 출발지=호텔, 도착지=첫 일정", /신라스테이 마포[\s\S]*→[\s\S]*아이파크몰 용산점/.test(ep), ep);
    await wait(200);
    const routeCards = [...w.document.querySelectorAll("#br-box .pm-tr-card")];
    ok("길찾기: 카카오 대중교통 루트 3개", routeCards.length === 3, String(routeCards.length));
    ok("길찾기: 호텔 좌표로 요청", transitCalls.length === 1
      && transitCalls[0].start_x === 126.9462 && transitCalls[0].start_y === 37.5564
      && transitCalls[0].end_x === 126.9647 && transitCalls[0].end_y === 37.5299,
      JSON.stringify(transitCalls[0] || {}));
    routeCards[0].dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
    await wait(60);
    const storeKey = "bkvl-hc-hotel-out-2027-02-01__hc-2";
    ok("길찾기: 숙소 구간이 그 일차에 저장됨", ev(`Boolean(((state.days[1].betweenRoutes)||{})['${storeKey}'])`),
      ev("JSON.stringify(Object.keys((state.days[1]||{}).betweenRoutes||{}))"));
    ok("길찾기: 저장된 끝점이 호텔·첫 일정", /신라스테이 마포/.test(ev(`((((state.days[1].betweenRoutes)||{})['${storeKey}']||{}).from||{}).name||''`))
      && /아이파크몰/.test(ev(`((((state.days[1].betweenRoutes)||{})['${storeKey}']||{}).to||{}).name||''`)),
      ev(`JSON.stringify(((state.days[1].betweenRoutes)||{})['${storeKey}']||null)`).slice(0, 120));

    // 5) 보기 모드 — 숙소 다음 구간이 작은 화살표로, 경비에도 잡힌다
    ev("editMode = false; renderTimeline();");
    const vCards = viewCards();
    const topCard = vCards[0];
    const arrow = topCard.nextElementSibling;
    ok("보기 모드: 숙소 다음 구간 화살표", !!arrow && arrow.classList.contains("tl-br-view")
      && /↓ 약 18분/.test(arrow.textContent), arrow ? arrow.textContent.replace(/\s+/g, " ").trim() : "없음");
    ok("경비: 숙소→첫 일정 구간 요금도 잡힌다", ev("getSyncedExpenses().some(e => /신라스테이 마포 → 아이파크몰 용산점/.test(e.name) && e.amount === 3100)"),
      ev("JSON.stringify(getSyncedExpenses().filter(e=>/구간 이동/.test(e.name)).map(e=>[e.name,e.amount]))"));
    ev("saveState();");
    ok("경비: 저장(정리) 후에도 숙소 구간 기록 유지", ev(`Boolean(((state.days[1].betweenRoutes)||{})['${storeKey}'])`), "");
    ok("총 이동: 숙소 구간 시간도 하루 합계에 들어간다", ev("dayTravelMinutes(state.days[1])") === 18,
      String(ev("dayTravelMinutes(state.days[1])")));

    // 6) 편집 모드에서 복귀 카드를 끌어 사이로 옮기면 그 자리에 남는다
    ev("editMode = true; renderTimeline();");
    const r2 = editRows();
    const retRow = r2[3];
    const thirdRow = r2[2];
    thirdRow.parentNode.insertBefore(retRow, thirdRow);   // ≡ 드래그로 사이에 놓은 것과 같은 DOM 결과
    w.commitTimelineEditOrder();
    ev("renderTimeline();");
    const r3 = editRows().map(rowLabel);
    ok("편집: 숙소 복귀를 끌어 올린 자리 유지", r3.length === 4 && /신라스테이 마포 출발/.test(r3[0])
      && /신라스테이 마포 복귀/.test(r3[2]) && /혼고집/.test(r3[3]), r3.join(" | "));
    ok("편집: 옮긴 순서가 데이터(feedOrder)에 남는다", ev("JSON.stringify(state.days[1].feedOrder||null)") ===
      JSON.stringify(ev("state.days[1].feedOrder")), ev("JSON.stringify(state.days[1].feedOrder||null)"));
    ok("편집: 일정 배열(items)과 방문 번호는 그대로", ev("state.days[1].items.map(i=>i.id).join(',')") === "hc-2,hc-3", ev("state.days[1].items.map(i=>i.id).join(',')"));
    ev("editMode = false; renderTimeline();");
    const v2 = viewCards().map(c => c.textContent.replace(/\s+/g, " ").trim());
    ok("보기: 옮긴 순서대로 다시 그려진다", /출발/.test(v2[0]) && /복귀/.test(v2[2]) && /혼고집/.test(v2[3]), v2.map(s => s.slice(0, 22)).join(" | "));

    // 7) 새로 추가한 일정은 맨 끝 '숙소 복귀' 앞에 들어간다 (기본 순서로 되돌린 뒤 확인)
    ev("delete state.days[1].feedOrder; state.days[1].items.push({ id:'hc-new', time:'15:00', place:'남산공원', lat:37.5512, lng:126.9882 }); editMode=false; renderTimeline();");
    const v3 = viewCards().map(c => c.textContent.replace(/\s+/g, " ").trim());
    ok("새 일정은 숙소 복귀 앞, 출발은 맨 위", /출발/.test(v3[0]) && /남산공원/.test(v3[3]) && /복귀/.test(v3[4]), v3.map(s => s.slice(0, 22)).join(" | "));

    // 8) 예약 카드는 일정 데이터에 섞여 들어가지 않는다 (예약 연동 그대로)
    ok("예약 카드는 items에 안 들어간다", ev("state.days[1].items.every(i => !/^bkvl-/.test(String(i.id)))")
      && ev("state.days[1].items.length") === 3, ev("state.days[1].items.map(i=>i.id).join(',')"));
    ok("예약 내역은 그대로", ev("state.bookings.length") === 1 && ev("state.bookings[0].price") === 240000, ev("JSON.stringify(state.bookings[0]).slice(0,80)"));
    ok("숙소 카드 중복 없음", viewCards().filter(c => /신라스테이 마포 출발/.test(c.textContent)).length === 1
      && viewCards().filter(c => /신라스테이 마포 복귀/.test(c.textContent)).length === 1, "");

    w.fetch = realFetch;
  } catch (e) {
    results.push({ name: "테스트 실행 오류", pass: false, extra: e.stack });
  }

  let failed = 0;
  results.forEach((r) => {
    if (!r.pass) failed++;
    console.log(`${r.pass ? "✅" : "❌"} ${r.name}${r.extra ? "  — " + r.extra : ""}`);
  });
  console.log(`\n${results.length - failed}/${results.length} 통과`);
  if (errors.length) console.log("\n[페이지 오류]\n" + errors.slice(0, 8).join("\n"));
  process.exit(failed ? 1 : 0);
}, 1200);
