// ES 모듈 named export 단위 테스트 (Node 네이티브 ESM import)
//
// 주소·계산처럼 DOM 없이도 도는 모듈을 Node의 진짜 ESM 로더로 불러와
// named export가 그대로 동작하는지 확인한다. (앱 전체 부팅은 tests/esm-boot.test.js)
//
// 실행: node tests/modules.test.js
const path = require("path");
const { pathToFileURL } = require("url");

const SRC = path.join(__dirname, "..", "src");
const load = (rel) => import(pathToFileURL(path.join(SRC, rel)).href);

const results = [];
const ok = (name, cond, extra) => results.push({ name, pass: !!cond, extra });

(async () => {
  try {
    const constants = await load("config/constants.js");
    const date = await load("utils/date.js");
    const geo = await load("utils/geo.js");
    const format = await load("utils/format.js");

    ok("constants: DEFAULT_DATA 3일 일정", constants.DEFAULT_DATA.days.length === 3 && !!constants.DEFAULT_DATA.meta.title, constants.DEFAULT_DATA.meta.title);
    ok("constants: COORD_BY_ID 좌표 사전", Object.keys(constants.COORD_BY_ID).length > 5);
    ok("constants: 저장 키 이름 유지", constants.STORAGE_KEY === "busan_trip_dashboard_v1" && constants.PROFILE_KEY === "busan_trip_my_profile_v1", constants.STORAGE_KEY);

    ok("date: fmtMD", date.fmtMD("2027-01-31") === "1/31 (일)", date.fmtMD("2027-01-31"));
    ok("date: addMinsToTime 자정 넘김", date.addMinsToTime("23:40", 40) === "00:20", date.addMinsToTime("23:40", 40));
    ok("date: stayMinutes 한글 표기", date.stayMinutes("1시간 30분") === 90 && date.stayMinutes("체류 45분") === 45);
    ok("date: dateShift", date.dateShift("2027-01-31", 2) === "2027-02-02", date.dateShift("2027-01-31", 2));
    ok("date: daysBetween", date.daysBetween("2027-01-31", "2027-02-02") === 2);

    const km = geo.haversineKm(37.5665, 126.9780, 35.1796, 129.0756);
    ok("geo: haversineKm 서울↔부산 ≈325km", km > 320 && km < 330, km.toFixed(1) + "km");
    ok("geo: mapMetersBetween", geo.mapMetersBetween([37.5665, 126.978], [37.5675, 126.978]) > 100, geo.mapMetersBetween([37.5665, 126.978], [37.5675, 126.978]));

    ok("format: fmt 원화", format.fmt(198800) === "₩198,800", format.fmt(198800));
    ok("format: escapeHtmlText", format.escapeHtmlText('<b>"a"</b>') === "&lt;b&gt;&quot;a&quot;&lt;/b&gt;", format.escapeHtmlText('<b>"a"</b>'));

    // 같은 모듈을 다시 불러오면 같은 네임스페이스(모듈 캐시)인지
    const again = await load("config/constants.js");
    ok("모듈 캐시: 같은 인스턴스", again.DEFAULT_DATA === constants.DEFAULT_DATA);
  } catch (e) {
    results.push({ name: "테스트 실행", pass: false, extra: String((e && e.stack) || e) });
  }

  let pass = 0;
  for (const r of results) {
    console.log(`${r.pass ? "✅" : "❌"} ${r.name}${r.extra !== undefined && r.extra !== "" ? "  — " + r.extra : ""}`);
    if (r.pass) pass++;
  }
  console.log(`\n${pass}/${results.length} 통과`);
  process.exit(pass === results.length ? 0 : 1);
})();
