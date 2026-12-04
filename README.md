# 여행 대시보드 (busan-trip-dashboard)

국내·해외 여행 일정, 동선 지도, 경비 정산, 실제 장소 기반 추천 루트를 한 화면에서 관리하는 웹 대시보드입니다.
GitHub Pages에서 **빌드 없이** 그대로 도는 정적 사이트예요. (`main` 브랜치 소스 → `gh-pages` 배포)

- 라이브: https://hobi0905.github.io/busan-trip-dashboard/
- 국내는 카카오맵, 해외는 Leaflet/OSM으로 자동 분기합니다.
- 대중교통 경로·요금은 Supabase Edge Function(`kakao-transit`)을 프록시로 씁니다.
- 초대 링크(`?trip=`)로 동반인과 같은 여행을 함께 편집하고, 사람별 경비를 자동 분배합니다.

## 폴더 구조

```
index.html                 화면 마크업 + 모듈 진입점(<script type="module" src="src/main.js">)
styles/
  base.css                 기본값·타이포·버튼·폼·상단/하단 내비게이션
  layout.css               홈/일정 2열, PC 사이드바, 카드 그리드
  map-and-modals.css       지도 카드·모달·룰렛·숙박 추천·자동완성
src/
  main.js                  앱 부팅과 초기 렌더 (인라인 onclick bridge 포함)
  config/                  constants.js(전역 상수 데이터) · presets.js(국가·도시 프리셋, 예시 여행)
  state/                   appState.js(공용 상태·URL 파라미터) · store.js(로컬 저장·프로필·권한) · cloudSync.js(Supabase)
  services/                kakaoMap · leafletMap · mapEngine · mapLinks · places · placePhoto · transitProxy · ocr · exchangeRate
  domain/                  expenseSplitter · routeOptimizer · packing · bookingAlerts · openingHours · tripChecks · benefits
  ui/                      timeline · hotelCards · hotelSchedule · expenses · placeAutocomplete · placeModal · transitModal ·
                           menu · betweenRoutes · modals · home · dayMap · pinMerge · weather · checklist · bookingApps ·
                           lodging · profile · trips · tabs · recommend · roulette · phrasebook · placesModal · theme · viewMode · header
  utils/                   format · date · geo · crypto
tests/                     jsdom 회귀 테스트 (아래 참고)
```

### 모듈 규칙

- **앱 전체가 함께 쓰는 상태**(`state`, `currentDay`, `editMode`, `pickedLat` 등)는 `src/state/appState.js`에서
  `globalThis`에 올려 두고 모든 모듈이 이름 그대로 읽고 씁니다. (원래 한 스크립트의 전역 변수와 같은 동작)
- 나머지 함수·상수는 `export`/`import`로 주고받습니다. 순환 import는 호출 시점에만 쓰므로 허용됩니다.
- 화면 HTML의 `onclick="..."`은 전역 함수만 찾으므로, `src/main.js` 맨 끝의 bridge가 필요한 함수를 `window`에 연결합니다.

## 테스트

```bash
npm install              # jsdom
npm test                 # 아래 6개를 차례로 실행
```

| 파일 | 내용 |
| --- | --- |
| `tests/smoke.test.js` | 룰렛 데이터·경비 계산·일정/지도/모달 UI 회귀 (700) |
| `tests/entry-flow.test.js` | 첫 진입·프로필 불러오기·초대 링크 흐름 (16) |
| `tests/hotel-cards.test.js` | 숙소 출발/복귀 카드와 일정 순서 (29) |
| `tests/route-live.test.js` | 실제 장소 기반 추천·루트 생성 (80) |
| `tests/esm-boot.test.js` | **진짜 ES 모듈**로 앱 부팅 (import 해석·초기 렌더·오류 0건) |
| `tests/modules.test.js` | Node 네이티브 ESM import로 공용 모듈 named export 검증 |

jsdom은 `<script type="module">`을 실행하지 못하므로, 앞의 네 테스트는 `tests/helpers/app-html.js`가
`src/` 모듈을 index.html 순서대로 이어 붙인 클래식 스크립트로 바꿔 넣어 실행합니다. (배포 코드와 같은 코드)
`esm-boot` 테스트는 jsdom의 VM 컨텍스트에서 `src/main.js`를 모듈로 직접 링크·평가합니다.
`--experimental-vm-modules` 플래그가 없으면 스스로 다시 띄웁니다.

## 배포

`main`에 푸시한 뒤 같은 내용을 `gh-pages` 브랜치에 올리면 GitHub Pages가 서빙합니다. (빌드 단계 없음)
