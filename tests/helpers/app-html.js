// jsdom 테스트용 앱 HTML 로더
//
// 앱은 이제 GitHub Pages에서 빌드 없이 도는 ES 모듈(index.html → src/main.js)이다.
// jsdom은 <script type="module">을 실행하지 못하므로, 테스트에서는 src/ 모듈을
// 원래 index.html 순서 그대로 이어 붙인 클래식 스크립트로 바꿔 넣는다.
// (import/export 줄만 떼어 내므로 실제 배포 코드와 같은 코드가 실행된다.)
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const ORDER = JSON.parse(fs.readFileSync(path.join(__dirname, "module-order.json"), "utf8"));

let cached = null;

// 모듈을 추가하고 module-order.json에 넣지 않으면 번들에서 빠지므로 먼저 확인한다
function assertOrderCoversAll() {
  const found = [];
  (function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (name.endsWith(".js")) found.push(path.relative(ROOT, p).replace(/\\/g, "/"));
    }
  })(path.join(ROOT, "src"));
  const missing = found.filter((rel) => !ORDER.includes(rel));
  if (missing.length) throw new Error("tests/helpers/module-order.json 에 빠진 모듈: " + missing.join(", "));
}

function buildBundle() {
  if (cached) return cached;
  assertOrderCoversAll();
  const parts = ["/* src/ 모듈을 이어 붙인 테스트용 번들 (index.html 순서 그대로) */"];
  for (const rel of ORDER) {
    const srcPath = path.join(ROOT, rel);
    let code = fs.readFileSync(srcPath, "utf8");
    // 모듈 머리말(// @module, 설명 두 줄)과 import 문을 제거하고 export 키워드만 뗀다
    code = code
      .replace(/^\/\/ @module [^\n]*\n/, "")
      .replace(/^\/\/ [^\n]*\n/, "")
      .replace(/^\/\/ [^\n]*\n/, "")
      .replace(/^import [^\n]*\n/gm, "")
      .replace(/^export /gm, "");
    parts.push(`// ── ${rel} ──`);
    parts.push(code.replace(/\s+$/, ""));
  }
  cached = parts.join("\n\n");
  return cached;
}

/** styles/*.css 세 개를 원래 캐스케이드 순서대로 <style> 하나로 합친다. */
function buildCss() {
  const files = ["styles/base.css", "styles/layout.css", "styles/map-and-modals.css", "styles/journal.css"];
  return files.map((rel) => `/* ── ${rel} ── */\n` + fs.readFileSync(path.join(ROOT, rel), "utf8")).join("\n");
}

/** index.html에서 모듈 스크립트 태그만 인라인 번들로 바꾼 HTML을 돌려준다. */
function appHtml() {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const bundle = buildBundle();
  if (!/<script type="module" src="src\/main\.js"><\/script>/.test(html)) {
    throw new Error("index.html에서 src/main.js 모듈 스크립트를 찾지 못했습니다");
  }
  return html
    .replace(
      /\s*<link rel="stylesheet" href="styles\/(?:base|layout|map-and-modals|journal)\.css" \/>/g,
      ""
    )
    .replace("</head>", () => "<style>\n" + buildCss() + "\n</style>\n</head>")
    .replace(
      /<script type="module" src="src\/main\.js"><\/script>/,
      () => "<script>\n" + bundle + "\n</script>"
    );
}

module.exports = { appHtml, buildBundle, ROOT };
