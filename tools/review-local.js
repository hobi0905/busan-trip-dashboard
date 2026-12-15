/* 완벽한 여행을 위한 — 정식 출시 준비 로컬 검수
   로컬 서버로 앱을 띄워 실제 Chromium에서
   · 콘솔/페이지 오류 수집
   · 매니페스트·서비스워커 등록 확인
   · 로그인/회원가입/약관/개인정보 모달 스크린샷 저장
   실행: node tools/review-local.js
*/
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const OUT = process.env.OUT || '/workspace/downloads/pwa-auth-2026-12-15';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json', '.sql': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8'
};

function serve() {
  return new Promise((res) => {
    const s = http.createServer((req, r) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT)) { r.writeHead(403); r.end('no'); return; }
      fs.readFile(f, (e, d) => {
        if (e) { r.writeHead(404); r.end('not found'); return; }
        r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
        r.end(d);
      });
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}

(async () => {
  // 이 작업 환경의 브라우저·시스템 라이브러리 위치를 자동으로 잡아 준다(없는 환경에서는 그냥 건너뜀)
  const PW_BROWSERS = '/workspace/.tools/pw-browsers';
  const SYSROOT = '/workspace/.tools/sysroot/root';
  if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(PW_BROWSERS)) process.env.PLAYWRIGHT_BROWSERS_PATH = PW_BROWSERS;
  if (!process.env.LD_LIBRARY_PATH && fs.existsSync(SYSROOT + '/usr/lib/x86_64-linux-gnu')) {
    process.env.LD_LIBRARY_PATH = `${SYSROOT}/usr/lib/x86_64-linux-gnu:${SYSROOT}/lib/x86_64-linux-gnu`;
  }
  // playwright는 프로젝트 의존성이 아니므로 로컬 설치본을 먼저 찾고, 없으면 워크스페이스 도구를 쓴다
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/workspace/.tools/pw/node_modules/playwright')); }
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  // 이미 쓰던 사용자 상태(닉네임 프로필 + 이 기기에 서울 여행)로 열어 실제 화면을 본다
  await ctx.addInitScript(() => {
    try {
      const prof = { id: 'u_shot', nickname: '가연', avatar: '' };
      localStorage.setItem('busan_trip_my_profile_v1', JSON.stringify(prof));
      localStorage.setItem('busan_trip_saved_profiles_v1', JSON.stringify([{ ...prof, at: new Date().toISOString() }]));
    } catch (e) {}
  });
  const page = await ctx.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const failed = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('requestfailed', (r) => failed.push(r.url() + ' :: ' + (r.failure() && r.failure().errorText)));
  const badStatus = [];
  page.on('response', (res) => { if (res.status() >= 400) badStatus.push(res.status() + ' ' + res.url()); });

  await page.goto(url + 'index.html?trip=qa-shot-demo', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2500);
  if (process.env.SKIP_SHOTS) {
    await page.waitForTimeout(1500);
    const out0 = { info: await page.evaluate(() => ({ title: document.title })), consoleErrors, pageErrors, badStatus, failed };
    fs.writeFileSync(path.join(OUT, 'review-report.json'), JSON.stringify(out0, null, 2));
    console.log(JSON.stringify(out0, null, 2));
    await browser.close(); server.close();
    return;
  }

  const info = await page.evaluate(async () => {
    const out = { title: document.title, manifest: null, sw: null, theme: null, footer: !!document.querySelector('.app-footer') };
    try {
      const res = await fetch('manifest.webmanifest');
      out.manifest = { status: res.status, json: await res.json() };
    } catch (e) { out.manifest = { error: String(e) }; }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      out.sw = reg ? { scope: reg.scope, active: !!(reg.active), waiting: !!reg.waiting } : null;
      if (!reg) {
        const r2 = await navigator.serviceWorker.register('sw.js');
        out.sw = { scope: r2.scope, active: !!r2.active, waiting: !!r2.waiting, note: 'registered by script' };
      }
      await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      out.caches = keys;
      const c = await caches.open(keys.find((k) => k.startsWith('perfect-trip-')) || '');
      out.cached = (await c.keys()).map((r) => new URL(r.url).pathname).slice(0, 20);
    } catch (e) { out.sw = { error: String(e) }; }
    out.theme = document.querySelector('meta[name="theme-color"]')?.content;
    out.apple = document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content;
    return out;
  });

  // 1) 홈 화면
  await page.screenshot({ path: path.join(OUT, '01-home.png') });

  // 2) 마이페이지 안 계정 칸
  await page.evaluate(() => { if (window.openMyPageTab) window.openMyPageTab(); });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, '02-mypage-account.png') });

  // 3) 로그인 모달
  await page.evaluate(() => window.openAuthModal('login'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, '03-auth-login.png') });

  // 4) 회원가입 모달
  await page.evaluate(() => window.setAuthMode('signup'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '04-auth-signup.png') });

  // 5) 비밀번호 재설정
  await page.evaluate(() => window.setAuthMode('reset'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '05-auth-reset.png') });

  // 6) 입력 검사 메시지(동의 없이 제출)
  await page.evaluate(() => {
    window.setAuthMode('signup');
    document.getElementById('auth-email').value = 'gayeon@example.com';
    document.getElementById('auth-pw').value = 'abcd1234';
    document.getElementById('auth-pw2').value = 'abcd1234';
    document.getElementById('auth-consent').checked = false;
    window.submitAuthSignup();
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '06-auth-validation.png') });

  await page.evaluate(() => window.closeAuthModal());
  await page.waitForTimeout(300);

  // 7) 이용약관
  await page.evaluate(() => window.openTermsModal());
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, '07-terms.png') });

  // 8) 개인정보처리방침
  await page.evaluate(() => { window.closeTermsModal(); window.openPrivacyModal(); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, '08-privacy.png') });

  // 9) 푸터 (개인정보 닫고 맨 아래로)
  await page.evaluate(() => window.closePrivacyModal());
  await page.waitForTimeout(200);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, '09-footer.png') });

  // 10) 동기화 탭(계정 진입점)
  await page.evaluate(() => { window.scrollTo(0, 0); window.openSyncTab(); });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, '10-sync-account-entry.png') });

  // 11) 로그인한 계정 화면 — 진짜 supabase-js 클라이언트에 가짜 세션을 넣고
  //     여행 테이블 응답만 '아직 없음(PGRST205)'으로 돌려준다 (실제 계정은 만들지 않음)
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx3.addInitScript(() => {
    try {
      const prof = { id: 'u_shot', nickname: '가연', avatar: '' };
      localStorage.setItem('busan_trip_my_profile_v1', JSON.stringify(prof));
      const user = { id: '00000000-0000-4000-8000-000000000000', aud: 'authenticated', role: 'authenticated', email: 'gayeon@example.com', email_confirmed_at: '2026-12-15T00:00:00Z', created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { display_name: '가연' }, identities: [] };
      const session = { access_token: 'faketoken', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'fakerefresh', user };
      localStorage.setItem('sb-dwsvrpxppmicykxuhkhg-auth-token', JSON.stringify(session));
    } catch (e) {}
  });
  await ctx3.route('**/auth/v1/**', (route) => {
    const u = route.request().url();
    if (/\/user/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: '00000000-0000-4000-8000-000000000000', aud: 'authenticated', email: 'gayeon@example.com', created_at: '2026-12-15T00:00:00Z', user_metadata: { display_name: '가연' }, app_metadata: {} }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await ctx3.route('**/rest/v1/**', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST205', message: "Could not find the table 'public.trips' in the schema cache" }) }));
  const page3 = await ctx3.newPage();
  await page3.goto(url + 'index.html?trip=qa-shot-demo', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page3.waitForTimeout(2600);
  await page3.screenshot({ path: path.join(OUT, '13-auth-account-signedin-mypage.png') });
  await page3.evaluate(() => window.openAuthModal('account'));
  await page3.waitForTimeout(1200);
  await page3.screenshot({ path: path.join(OUT, '13-auth-account.png') });
  const signedInEmail = await page3.evaluate(() => (document.getElementById('auth-body') || {}).textContent || '');
  fs.writeFileSync(path.join(OUT, 'account-panel.txt'), signedInEmail);

  // PC 화면
  const ctx2 = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx2.addInitScript(() => {
    try {
      const prof = { id: 'u_shot', nickname: '가연', avatar: '' };
      localStorage.setItem('busan_trip_my_profile_v1', JSON.stringify(prof));
      localStorage.setItem('busan_trip_saved_profiles_v1', JSON.stringify([{ ...prof, at: new Date().toISOString() }]));
    } catch (e) {}
  });
  const page2 = await ctx2.newPage();
  page2.on('pageerror', (e) => pageErrors.push('[pc] ' + e.message));
  page2.on('console', (m) => { if (m.type() === 'error') consoleErrors.push('[pc] ' + m.text()); });
  await page2.goto(url + 'index.html?trip=qa-shot-demo', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page2.waitForTimeout(2500);
  await page2.screenshot({ path: path.join(OUT, '12-pc-home.png') });
  await page2.evaluate(() => window.openAuthModal('login'));
  await page2.waitForTimeout(400);
  await page2.screenshot({ path: path.join(OUT, '14-pc-auth.png') });

  const report = { info, consoleErrors, pageErrors, badStatus, failed: failed.slice(0, 20) };
  fs.writeFileSync(path.join(OUT, 'review-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ title: info.title, manifest: info.manifest && info.manifest.json && info.manifest.json.name, sw: info.sw, caches: info.caches, theme: info.theme, consoleErrors, pageErrors, badStatus, failedCount: failed.length, failedSample: failed.slice(0, 8) }, null, 2));

  await browser.close();
  server.close();
})();
