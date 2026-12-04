// 실제 ES 모듈 부팅 테스트 (jsdom + Node vm.SourceTextModule)
//
// index.html은 이제 <script type="module" src="src/main.js"> 한 줄로 앱을 띄운다.
// jsdom은 모듈 스크립트를 실행하지 못하므로, 여기서는 jsdom의 VM 컨텍스트 안에서
// src/main.js를 진짜 ES 모듈로 링크·평가한다. (import 경로 해석, 순환 import,
// 모듈 스코프, strict mode, 초기 렌더까지 실제 배포와 같은 경로로 검증)
//
// 실행: node --experimental-vm-modules tests/esm-boot.test.js
//       (플래그가 없으면 스스로 다시 띄운다)
const fs = require("fs");
const path = require("path");
const vm = require("vm");

if (!vm.SourceTextModule) {
  const { spawnSync } = require("child_process");
  const r = spawnSync(process.execPath, ["--experimental-vm-modules", __filename], { stdio: "inherit" });
  process.exit(r.status === null ? 1 : r.status);
}

const { JSDOM, VirtualConsole } = require("jsdom");

const ROOT = path.join(__dirname, "..");
const skyHtml = fs
  .readFileSync(path.join(ROOT, "index.html"), "utf8")
  .replace(/<script type="module" src="src\/main\.js"><\/script>/, "<!-- module: vm test loads it -->");

const errors = [];
const vc = new VirtualConsole();
vc.on("jsdomError", (e) => errors.push("jsdomError: " + ((e.detail && e.detail.stack) || e.stack || e.message)));
vc.on("error", (...a) => errors.push("console.error: " + a.join(" ")));

const dom = new JSDOM(skyHtml, {
  runScripts: "outside-only",
  url: "https://hobi0905.github.io/busan-trip-dashboard/",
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

const context = dom.getInternalVMContext();
const modules = new Map();
function load(absPath) {
  absPath = path.resolve(absPath);
  if (modules.has(absPath)) return modules.get(absPath);
  const mod = new vm.SourceTextModule(fs.readFileSync(absPath, "utf8"), {
    context,
    identifier: absPath,
  });
  modules.set(absPath, mod);
  return mod;
}

const results = [];
const ok = (name, cond, extra) => results.push({ name, pass: !!cond, extra });

(async () => {
  try {
    const entry = load(path.join(ROOT, "src/main.js"));
    await entry.link((specifier, referencing) => load(path.resolve(path.dirname(referencing.identifier), specifier)));
    await entry.evaluate();
    await new Promise((r) => setTimeout(r, 80));

    const w = dom.window;
    ok("모듈 그래프 링크 (모든 import 경로 해석)", true, `${modules.size}개 모듈`);
    ok("앱 부팅: 여행 상태 로드", w.state && Array.isArray(w.state.days) && w.state.days.length > 0, w.state && w.state.days && w.state.days.length + "일");
    ok("초기 렌더: 스플래시가 걷힌다", w.document.getElementById("splash-screen")?.classList.contains("hide"));
    ok("초기 렌더: 타임라인/지도/경비 탭 DOM", !!w.document.getElementById("timeline-list") && !!w.document.getElementById("tab-expenses"));
    ok("인라인 onclick bridge (window.openThemeModal)", typeof w.openThemeModal === "function");
    ok("인라인 onclick bridge (window.switchTab)", typeof w.switchTab === "function");

    // 공용 모듈의 named export가 실제로 살아 있는지 (같은 그래프에서 이미 평가됨)
    const splitter = modules.get(path.join(ROOT, "src/domain/expenseSplitter.js"));
    ok("도메인 모듈 export (expenseAllocation)", splitter && typeof splitter.namespace.expenseAllocation === "function");
    const optimizer = modules.get(path.join(ROOT, "src/domain/routeOptimizer.js"));
    ok("도메인 모듈 export (optimizeMustVisitRoute)", optimizer && typeof optimizer.namespace.optimizeMustVisitRoute === "function");
    const constants = modules.get(path.join(ROOT, "src/config/constants.js"));
    ok("상수 모듈 export (DEFAULT_DATA)", constants && constants.namespace.DEFAULT_DATA && constants.namespace.DEFAULT_DATA.days.length === 3);

    ok("페이지 오류 0건", errors.length === 0, errors.slice(0, 3).join(" | "));
  } catch (e) {
    results.push({ name: "테스트 실행", pass: false, extra: String((e && e.stack) || e) });
  }

  let pass = 0;
  for (const r of results) {
    console.log(`${r.pass ? "✅" : "❌"} ${r.name}${r.extra ? "  — " + r.extra : ""}`);
    if (r.pass) pass++;
  }
  console.log(`\n${pass}/${results.length} 통과`);
  process.exit(pass === results.length ? 0 : 1);
})();
