// 정식 출시 준비 검증 (jsdom) — PWA · 정식 로그인 · 약관
// 실행: node tests/pwa-auth.test.js
//  · 홈 화면 아이콘/매니페스트/서비스워커 파일이 실제로 갖춰졌는지
//  · <head> 메타(서비스명·OG·iOS standalone)가 "완벽한 여행을 위한"으로 통일됐는지
//  · 로그인 모달(회원가입·재설정)과 입력 검사, 오류 안내가 동작하는지
//  · 이용약관/개인정보처리방침 모달과 푸터 링크
//  · 앱 부팅 중 페이지 오류 0건
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

process.on("unhandledRejection", () => {});

const { appHtml } = require("./helpers/app-html");
const ROOT = path.join(__dirname, "..");

const results = [];
const ok = (name, cond, extra) => results.push({ name, pass: !!cond, extra: extra === undefined ? "" : String(extra) });

/* ── 1. 정적 파일 검사 (앱 부팅 없이) ─────────────────────────── */
function pngSize(file) {
  const buf = fs.readFileSync(file);
  if (buf.slice(1, 4).toString() !== "PNG") return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), colorType: buf.readUInt8(25) };
}

const manifestPath = path.join(ROOT, "manifest.webmanifest");
ok("PWA: manifest.webmanifest 존재", fs.existsSync(manifestPath));

let manifest = null;
try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")); } catch (e) { manifest = null; }
ok("PWA: 매니페스트 JSON 파싱", Boolean(manifest));
if (manifest) {
  ok("PWA: name = 완벽한 여행을 위한", manifest.name === "완벽한 여행을 위한", manifest.name);
  ok("PWA: short_name 있음", Boolean(manifest.short_name) && manifest.short_name.length <= 12, manifest.short_name);
  ok("PWA: display = standalone", manifest.display === "standalone", manifest.display);
  ok("PWA: start_url = ./", manifest.start_url === "./", manifest.start_url);
  ok("PWA: 크림톤 테마 컬러", manifest.theme_color === "#FAF5EC" && manifest.background_color === "#FAF5EC", manifest.theme_color);
  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  const sizes = icons.map((i) => i.sizes);
  ok("PWA: 192·512 아이콘 등록", sizes.includes("192x192") && sizes.includes("512x512"), sizes.join(","));
  ok("PWA: maskable 아이콘 등록", icons.some((i) => String(i.purpose || "").includes("maskable")));
  const missingIcons = icons.filter((i) => !/\.svg$/.test(i.src)).filter((i) => !fs.existsSync(path.join(ROOT, i.src)));
  ok("PWA: 매니페스트의 아이콘 파일이 실제로 있다", missingIcons.length === 0, missingIcons.map((i) => i.src).join(","));
}

const icon192 = path.join(ROOT, "icons", "icon-192.png");
const icon512 = path.join(ROOT, "icons", "icon-512.png");
const appleIcon = path.join(ROOT, "icons", "apple-touch-icon-180.png");
ok("아이콘: 192 파일", fs.existsSync(icon192) && pngSize(icon192)?.w === 192, pngSize(icon192) ? `${pngSize(icon192).w}x${pngSize(icon192).h}` : "없음");
ok("아이콘: 512 파일", fs.existsSync(icon512) && pngSize(icon512)?.w === 512, pngSize(icon512) ? `${pngSize(icon512).w}x${pngSize(icon512).h}` : "없음");
ok("아이콘: 애플 터치 180", fs.existsSync(appleIcon) && pngSize(appleIcon)?.w === 180, pngSize(appleIcon) ? `${pngSize(appleIcon).w}x${pngSize(appleIcon).h}` : "없음");
ok("아이콘: 애플 터치 아이콘은 투명도 없음(iOS 요구)", pngSize(appleIcon)?.colorType === 2, `colorType ${pngSize(appleIcon)?.colorType}`);

const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
ok("SW: 캐시 버전 상수", /CACHE_VERSION\s*=\s*"v\d+"/.test(sw));
ok("SW: 문서는 Network-First", /mode\s*===\s*"navigate"/.test(sw) && /networkFirst\(/.test(sw));
ok("SW: Supabase·카카오 API는 캐시 제외", /supabase\.co/.test(sw) && /dapi\.kakao\.com/.test(sw) && /NETWORK_ONLY_HOSTS/.test(sw));
ok("SW: 예전 캐시 정리(activate)", /caches\.keys\(\)/.test(sw) && /caches\.delete\(/.test(sw));
ok("SW: skipWaiting 메시지 처리", /SKIP_WAITING/.test(sw) && /self\.skipWaiting\(\)/.test(sw));

const html = appHtml();
ok("HTML: 제목이 서비스명으로 통일", /<title>완벽한 여행을 위한<\/title>/.test(html));
ok("HTML: 옛 이름이 남아 있지 않다", !html.includes("완벽한 여행계획을 위한") && !html.includes("busan-trip-dashboard 대시보드"));
ok("HTML: 설명·OG 메타", /name="description"/.test(html) && /property="og:title" content="완벽한 여행을 위한"/.test(html) && /og:image/.test(html));
ok("HTML: theme-color", /name="theme-color" content="#FAF5EC"/.test(html));
ok("HTML: 매니페스트 연결", /rel="manifest" href="manifest\.webmanifest"/.test(html));
ok("HTML: iOS standalone 메타", /apple-mobile-web-app-capable" content="yes"/.test(html) && /apple-mobile-web-app-status-bar-style/.test(html));
ok("HTML: 애플 터치 아이콘 연결", /rel="apple-touch-icon"[^>]*apple-touch-icon-180\.png/.test(html));
ok("HTML: 푸터에 약관·개인정보 링크", /class="app-footer"/.test(html) && /onclick="openTermsModal\(\)"/.test(html) && /onclick="openPrivacyModal\(\)"/.test(html));
ok("HTML: 계정 진입점(마이페이지)", /id="acct-box"/.test(html) && /onclick="openAuthModal\('login'\)"/.test(html));
ok("HTML: 로그인 모달 뼈대", /id="auth-modal"/.test(html) && /id="auth-body"/.test(html));

/* ── 2. 앱 부팅 + 화면 동작 ───────────────────────────────────── */
const errors = [];
const vc = new VirtualConsole();
vc.on("jsdomError", (e) => errors.push("jsdomError: " + ((e.detail && e.detail.stack) || e.stack || e.message)));
vc.on("error", (...a) => errors.push("console.error: " + a.join(" ")));

const dom = new JSDOM(html, {
  runScripts: "dangerously",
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
  }
});

const w = dom.window;
const ev = (code) => w.eval(code);
const $ = (id) => w.document.getElementById(id);

setTimeout(async () => {
  try {
    /* 부팅 상태 */
    ok("부팅: 페이지 오류 0건", errors.length === 0, errors.slice(0, 2).join(" / "));
    ok("부팅: 제목이 서비스명", w.document.title === "완벽한 여행을 위한", w.document.title);
    ok("부팅: 아이콘 등록(link[rel=icon])", Boolean(w.document.querySelector('link[rel="icon"]')));
    ok("부팅: 계정 칸이 그려짐", ($("acct-box")?.textContent || "").includes("로그인"), ($("acct-box")?.textContent || "").slice(0, 40));
    ok("부팅: JSdom에는 SW가 없어 조용히 건너뜀", ev("canUseServiceWorker()") === false);

    /* 입력 검사(순수 함수) */
    ok("검사: 정상 이메일", ev("isValidEmail('gayeon@example.com')") === true);
    ok("검사: 잘못된 이메일", ev("isValidEmail('gayeon@')") === false && ev("isValidEmail('가연@example.com')") === true);
    ok("검사: 7자 비밀번호 거절", /8자 이상/.test(ev("passwordProblem('abcd123','signup')") || ""), ev("passwordProblem('abcd123','signup')"));
    ok("검사: 공백 포함 비밀번호 거절", /공백/.test(ev("passwordProblem('abcd 1234','signup')") || ""));
    ok("검사: 8자 이상 통과", ev("passwordProblem('abcd1234','signup')") === null);
    ok("검사: Supabase 오류 → 한국어 안내", /이메일 또는 비밀번호/.test(ev("authErrorText({message:'Invalid login credentials'})")));
    ok("검사: 네트워크 실패 → 연결 안내", /연결/.test(ev("authErrorText({message:'Failed to fetch'})")));
    ok("검사: 재설정 링크 감지", ev("isRecoveryLink('https://x/#access_token=a&type=recovery')") === true);

    /* 로그인 모달 */
    ev("openAuthModal('login')");
    ok("로그인 모달: 열림", $("auth-modal")?.classList.contains("open"));
    ok("로그인 모달: 이메일·비밀번호 칸", Boolean($("auth-email")) && Boolean($("auth-pw")));
    ok("로그인 모달: 소셜 로그인은 준비 중(비활성)", ($("auth-body")?.innerHTML || "").includes("준비 중") && ($("auth-body")?.innerHTML || "").includes("disabled"));
    ok("로그인 모달: 서버 없음 안내", ($("auth-msg")?.textContent || "").includes("연결"), $("auth-msg")?.textContent);

    // 잘못된 이메일로 로그인 시도 → 즉시 안내 (네트워크 없음)
    $("auth-email").value = "nope@";
    $("auth-pw").value = "abcd1234";
    await ev("submitAuthLogin()");
    ok("로그인: 이메일 형식 오류 안내", /이메일 주소/.test($("auth-msg")?.textContent || ""), $("auth-msg")?.textContent);

    // 회원가입 모드 — 동의 체크 없이 제출하면 막힌다
    ev("setAuthMode('signup')");
    ok("회원가입: 확인 칸 존재", Boolean($("auth-pw2")) && Boolean($("auth-consent")));
    ok("회원가입: 약관·개인정보 링크", ($("auth-body")?.innerHTML || "").includes("openTermsModal") && ($("auth-body")?.innerHTML || "").includes("openPrivacyModal"));
    $("auth-email").value = "gayeon@example.com";
    $("auth-pw").value = "abcd1234";
    $("auth-pw2").value = "abcd1234";
    $("auth-consent").checked = false;
    await ev("submitAuthSignup()");
    ok("회원가입: 약관 동의 없으면 막힘", /동의/.test($("auth-msg")?.textContent || ""), $("auth-msg")?.textContent);

    $("auth-consent").checked = true;
    $("auth-pw2").value = "abcd9999";
    await ev("submitAuthSignup()");
    ok("회원가입: 비밀번호 확인 불일치 안내", /서로 달라요/.test($("auth-msg")?.textContent || ""), $("auth-msg")?.textContent);

    // 비밀번호 재설정 모드
    ev("setAuthMode('reset')");
    ok("재설정: 이메일 칸·버튼", Boolean($("auth-email")) && ($("auth-body")?.innerHTML || "").includes("재설정 메일"));
    $("auth-email").value = "bad";
    await ev("submitAuthReset()");
    ok("재설정: 이메일 형식 검사", /이메일 주소/.test($("auth-msg")?.textContent || ""));

    ev("closeAuthModal()");
    ok("로그인 모달: 닫힘", !$("auth-modal")?.classList.contains("open"));

    /* 약관·개인정보 */
    ev("openTermsModal()");
    const terms = $("terms-body")?.textContent || "";
    ok("약관: 모달 열림", $("terms-modal")?.classList.contains("open"));
    ok("약관: 서비스명·시행일", terms.includes("완벽한 여행을 위한") && terms.includes("2026년 12월 15일"));
    ok("약관: 계정·데이터·외부서비스 조항", terms.includes("계정") && terms.includes("Supabase") && terms.includes("카카오"));
    ev("closeTermsModal()");
    ok("약관: 닫힘", !$("terms-modal")?.classList.contains("open"));

    ev("openPrivacyModal()");
    const privacy = $("privacy-body")?.textContent || "";
    ok("개인정보: 모달 열림", $("privacy-modal")?.classList.contains("open"));
    ok("개인정보: 수집항목·위탁·권리", privacy.includes("이메일") && privacy.includes("위탁") && privacy.includes("권리"));
    ok("개인정보: 카카오맵·로컬 저장소 안내", privacy.includes("카카오") && privacy.includes("localStorage"));
    ok("약관·개인정보: 확정된 운영자명·문의 이메일", terms.includes("운영자 가연") && privacy.includes("가연") && privacy.includes("rkdus3670@naver.com"));
    ok("약관·개인정보: 자리표시자·초안 문구 없음", !/\[운영자명\]|\[운영자 이메일\]|초안입니다|게시 전에 확정/.test(terms + privacy));
    ev("closePrivacyModal()");

    /* 푸터 */
    const footer = w.document.querySelector(".app-footer");
    ok("푸터: 서비스명·저작권", Boolean(footer) && footer.textContent.includes("완벽한 여행을 위한") && footer.textContent.includes("© 2026"));
    ok("푸터: 버튼 3개(약관·개인정보·계정)", footer ? footer.querySelectorAll("button").length === 3 : false);

    /* 기존 기능 회귀 — 탭·일정은 그대로 */
    ok("회귀: 일정 탭 렌더", Boolean($("timeline-list")) && ($("timeline-list")?.textContent || "").length > 20);
    ok("회귀: 홈 탭 존재", Boolean($("tab-home")));

    /* ── 로그인한 상태를 가짜 Supabase 클라이언트로 재현 ───────────────
       (실제 계정을 만들지 않고도 계정 화면·저장소 미준비 안내를 검증) */
    ev(`
      window.__fakeUser = { id: 'u-test', email: 'tester@example.com', user_metadata: { display_name: '테스트' }, created_at: '2026-12-15T00:00:00Z' };
      const missing = { code: 'PGRST205', message: "Could not find the table 'public.trips' in the schema cache" };
      const chain = {
        select: () => chain, eq: () => chain, order: () => chain, limit: () => chain,
        maybeSingle: async () => ({ data: null, error: missing }),
        single: async () => ({ data: null, error: missing }),
        then: (resolve) => resolve({ data: null, error: missing })
      };
      window.__fakeSb = {
        auth: {
          getSession: async () => ({ data: { session: { user: window.__fakeUser } }, error: null }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          signInWithPassword: async () => ({ data: {}, error: { message: 'Invalid login credentials' } }),
          signUp: async () => ({ data: {}, error: null }),
          signOut: async () => ({ error: null }),
          updateUser: async () => ({ error: null }),
          resetPasswordForEmail: async () => ({ error: null })
        },
        from: () => chain,
        rpc: async () => ({ data: null, error: missing }),
        channel: () => ({ on: () => ({ subscribe: () => {} }) }),
        removeChannel: () => {}
      };
      window.supabase = { createClient: () => window.__fakeSb };
    `);

    ok("저장소 미준비 오류 판별(PGRST205)", ev("isMissingTableError({code:'PGRST205',message:'x'})") === true);
    ok("저장소 미준비 오류 판별(42P01)", ev("isMissingTableError({code:'42P01'})") === true);
    ok("일반 오류는 미준비로 보지 않는다", ev("isMissingTableError({code:'23505',message:'duplicate key'})") === false);

    await ev("refreshAuthState()");
    ok("계정: 로그인 상태 반영(마이페이지 칸)", ($("acct-box")?.textContent || "").includes("tester@example.com"), ($("acct-box")?.textContent || "").slice(0, 60));
    ev("openAuthModal('account')");
    await new Promise((r) => setTimeout(r, 400));
    const acct = $("auth-body")?.textContent || "";
    ok("계정 모달: 내 이메일·여행 목록 자리", acct.includes("tester@example.com") && acct.includes("계정에 저장된 여행"));
    ok("계정 모달: 저장소 준비 전 안내", acct.includes("계정 저장소가 아직 준비되지 않았어요"), acct.slice(0, 120));
    ok("계정 모달: 저장·가져오기·로그아웃 버튼", acct.includes("이 여행을 계정에 저장") && acct.includes("기존 여행 가져오기") && acct.includes("로그아웃"));

    // 저장 시도 → 준비 전이면 사용자에게 이유를 보여 준다
    await ev("accountSaveCurrentTrip()");
    await new Promise((r) => setTimeout(r, 300));
    ok("계정 저장: 준비 전 안내 표시", ($("auth-body")?.textContent || "").includes("준비되지 않았어요"), $("auth-msg")?.textContent);

    // 잘못된 비밀번호 로그인 → 한국어 안내
    await ev("authLogout()");
    ev("openAuthModal('login')");
    $("auth-email").value = "tester@example.com";
    $("auth-pw").value = "wrongpass1";
    await ev("submitAuthLogin()");
    await new Promise((r) => setTimeout(r, 250));
    ok("로그인 실패: 한국어 안내", /이메일 또는 비밀번호/.test($("auth-msg")?.textContent || ""), $("auth-msg")?.textContent);

    ok("마무리: 페이지 오류 0건", errors.length === 0, errors.slice(0, 2).join(" / "));
  } catch (e) {
    results.push({ name: "테스트 실행", pass: false, extra: String((e && e.stack) || e) });
  }

  let pass = 0;
  for (const r of results) {
    console.log(`${r.pass ? "✅" : "❌"} ${r.name}${r.extra ? "  — " + r.extra : ""}`);
    if (r.pass) pass++;
  }
  console.log(`\n${pass}/${results.length} 통과`);
  if (pass !== results.length) process.exitCode = 1;
  dom.window.close();
}, 700);
