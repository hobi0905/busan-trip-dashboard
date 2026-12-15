# 완벽한 여행을 위한 (busan-trip-dashboard)

국내·해외 여행 일정, 동선 지도, 경비 정산, 실제 장소 기반 추천 루트를 한 화면에서 관리하는 웹 앱입니다.
GitHub Pages에서 **빌드 없이** 그대로 도는 정적 사이트 + **PWA**(홈 화면에 추가하면 앱처럼 전체 화면)입니다. (`main` 브랜치 소스 → `gh-pages` 배포)

- 라이브: https://hobi0905.github.io/busan-trip-dashboard/
- 국내는 카카오맵, 해외는 Leaflet/OSM으로 자동 분기합니다.
- 대중교통 경로·요금은 Supabase Edge Function(`kakao-transit`)을 프록시로 씁니다.
- 초대 링크(`?trip=`)로 동반인과 같은 여행을 함께 편집하고, 사람별 경비를 자동 분배합니다.
- 이메일 계정으로 로그인하면 여행을 계정에 보관하고 다른 기기에서 이어서 볼 수 있습니다(정식 로그인).

## 폴더 구조

```
index.html                 화면 마크업 + 모듈 진입점(<script type="module" src="src/main.js">)
manifest.webmanifest       PWA 매니페스트(이름·아이콘·standalone·테마 컬러)
sw.js                      Service Worker (HTML/JS는 Network-First, 이미지·폰트는 Cache-First, Supabase·카카오 API는 캐시 안 함)
icons/                     앱 아이콘 192·512·maskable·apple-touch 180·favicon (생성기: tools/make-pwa-icons.py)
supabase-auth-schema.sql   정식 로그인용 신규 테이블(trips·trip_collaborators·user_profiles) + RLS (기존 trip_dashboards는 그대로)
supabase-schema.sql        (기존) 공유 코드 방식 trip_dashboards 스키마 — 수정하지 않음
styles/
  base.css                 기본값·타이포·버튼·폼·상단/하단 내비게이션
  layout.css               홈/일정 2열, PC 사이드바, 카드 그리드
  map-and-modals.css       지도 카드·모달·룰렛·숙박 추천·자동완성
  journal.css              크림톤 트래블 저널 테마 + 푸터·계정/약관 모달 스타일
src/
  main.js                  앱 부팅과 초기 렌더 (인라인 onclick bridge 포함)
  config/                  constants.js(전역 상수 데이터) · presets.js(국가·도시 프리셋, 예시 여행)
  state/                   appState.js(공용 상태·URL 파라미터) · store.js(로컬 저장·프로필·권한) · cloudSync.js(Supabase 공유 코드 동기화)
  services/                auth.js(이메일 로그인) · accountTrips.js(계정 여행 저장소) · pwa.js(Service Worker 등록/업데이트) ·
                           kakaoMap · leafletMap · mapEngine · mapLinks · places · placePhoto · transitProxy · ocr · exchangeRate
  domain/                  expenseSplitter · routeOptimizer · packing · bookingAlerts · openingHours · tripChecks · benefits
  ui/                      auth.js(로그인·계정 모달) · legal.js(이용약관·개인정보처리방침) · timeline · hotelCards · hotelSchedule ·
                           expenses · placeAutocomplete · placeModal · transitModal · menu · betweenRoutes · modals · home · dayMap ·
                           pinMerge · weather · checklist · bookingApps · lodging · profile · trips · tabs · recommend · roulette ·
                           phrasebook · placesModal · theme · viewMode · header
  utils/                   format · date · geo · crypto
tests/                     jsdom 회귀 테스트 (아래 참고)
tools/                     make-pwa-icons.py(아이콘 생성) · review-local.js(로컬 서버 + 실제 Chromium 검수/스크린샷)
```

### 모듈 규칙

- **앱 전체가 함께 쓰는 상태**(`state`, `currentDay`, `editMode`, `pickedLat` 등)는 `src/state/appState.js`에서
  `globalThis`에 올려 두고 모든 모듈이 이름 그대로 읽고 씁니다. (원래 한 스크립트의 전역 변수와 같은 동작)
- 나머지 함수·상수는 `export`/`import`로 주고받습니다. 순환 import는 호출 시점에만 쓰므로 허용됩니다.
- 화면 HTML의 `onclick="..."`은 전역 함수만 찾으므로, `src/main.js` 맨 끝의 bridge가 필요한 함수를 `window`에 연결합니다.
- Supabase 클라이언트는 `src/services/auth.js`의 `getSupabaseClient()` 하나만 씁니다(로그인 세션 저장소가 갈라지지 않게).

## 정식 로그인(이메일) 붙이는 순서

1. Supabase 대시보드 → SQL Editor → `supabase-auth-schema.sql` 전체 실행
   (앱이 접속하는 프로젝트: `https://dwsvrpxppmicykxuhkhg.supabase.co` — `src/config/constants.js`의 `DEFAULT_SB.url`)
2. Authentication → URL Configuration
   - Site URL: `https://hobi0905.github.io/busan-trip-dashboard/`
   - Redirect URLs: `https://hobi0905.github.io/busan-trip-dashboard/**`
3. Authentication → Providers → Email 활성 확인. `Confirm email`을 켜 두면 가입 후 확인 메일을 눌러야 로그인됩니다.
   (실사용자는 Supabase 기본 메일 발송 한도가 작으므로 SMTP 연결을 권장)
4. 앱에서 로그인 → 마이페이지/동기화 탭의 **☁️ 이 여행을 계정에 저장**, **📥 기존 여행 가져오기**로 기존 공유 코드 여행을 계정으로 복사.
5. (선택) 구글·카카오 로그인: Supabase Providers에서 OAuth를 켜고 `src/ui/auth.js`의 `signInWithOAuth` 버튼을 연결.

> 기존 `trip_dashboards`(공유 코드 방식)와 그 RLS는 **이 작업에서 건드리지 않았습니다.** 개인 대시보드(`gayeon-dashboard`)가 같은 테이블을 쓰기 때문입니다.

## 테스트

```bash
npm install              # jsdom
npm test                 # 아래 8개를 차례로 실행
```

| 파일 | 내용 |
| --- | --- |
| `tests/smoke.test.js` | 룰렛 데이터·경비 계산·일정/지도/모달 UI 회귀 (710) |
| `tests/entry-flow.test.js` | 첫 진입·프로필 불러오기·초대 링크 흐름 (16) |
| `tests/hotel-cards.test.js` | 숙소 출발/복귀 카드와 일정 순서 (29) |
| `tests/route-live.test.js` | 실제 장소 기반 추천·루트 생성 (80) |
| `tests/esm-boot.test.js` | **진짜 ES 모듈**로 앱 부팅 (import 해석·초기 렌더·오류 0건) |
| `tests/modules.test.js` | Node 네이티브 ESM import로 공용 모듈 named export 검증 |
| `tests/cloud-trip-list.test.js` | 동반인 여행 클라우드 복원 (members 필터) |
| `tests/pwa-auth.test.js` | **PWA·정식 로그인·약관** (매니페스트/아이콘/SW 전략, 로그인·가입·재설정 입력 검사, 계정 화면·저장소 미준비 안내, 푸터) |

jsdom은 `<script type="module">`을 실행하지 못하므로, 앞의 네 테스트는 `tests/helpers/app-html.js`가
`src/` 모듈을 index.html 순서대로 이어 붙인 클래식 스크립트로 바꿔 넣어 실행합니다. (배포 코드와 같은 코드)
`esm-boot` 테스트는 jsdom의 VM 컨텍스트에서 `src/main.js`를 모듈로 직접 링크·평가합니다.
`--experimental-vm-modules` 플래그가 없으면 스스로 다시 띄웁니다.

화면을 실제 브라우저로 확인하려면:

```bash
node tools/review-local.js     # 로컬 서버 + Chromium 스크린샷·콘솔 오류 수집(기본 저장: /workspace/downloads/pwa-auth-2026-12-15)
```

## PWA 배포 시 체크

- `sw.js`를 고치면 `CACHE_VERSION`을 올립니다(예: `v1` → `v2`). 예전 캐시는 activate에서 지워집니다.
- HTML·JS·CSS는 Network-First라 새로 배포한 화면이 캐시에 갇히지 않습니다.
- Supabase·카카오 API는 Service Worker가 가로채지 않습니다(로그인 세션·실시간 데이터 보호).

## 배포

`main`에 푸시한 뒤 같은 내용을 `gh-pages` 브랜치에 올리면 GitHub Pages가 서빙합니다. (빌드 단계 없음)
