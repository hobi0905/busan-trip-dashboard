// @module src/ui/recommend.js
// 추천 탭 — 취향·날씨 필터 · 추천 장소 · 루트 스타일
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { COASTAL_DESTS, INLAND_DESTS, KR_PLACES } from "../config/constants.js";
import { addMinsToTime } from "../utils/date.js";
import { canEdit, saveState } from "../state/store.js";
import { escapeAttr } from "../utils/format.js";
import { autoAlertForItem, autoAlertSummary } from "../domain/bookingAlerts.js";
import { hydratePlacePhotos, photoRegionOfDay, photoSlotHtml } from "../services/placePhoto.js";
import { mapSearchLabel, mapSearchUrl } from "../services/mapLinks.js";
import { tripCityKey } from "./lodging.js";
import { calcDistKm } from "../utils/geo.js";
import { isDomesticTripSafe } from "../services/mapEngine.js";
import { CITY_ROUTE_SPOTS, applyAutoBookingBadge, dedupeRoutePlaces, fetchRoutePlaces, renderMustSpotsList } from "../domain/routeOptimizer.js";



export const CURATED_BUSAN_SPOTS = [
  { name: "광안리 해변 산책로", purpose: "산책", desc: "광안대교 정면 뷰 해변 산책길 · 야경·아침 산책 모두 좋음", lat: 35.1532, lng: 129.1186, times: ["아침", "점심", "저녁", "밤"] },
  { name: "민락수변공원", purpose: "산책", desc: "바다 바로 앞 데크 산책로 & 야경 스팟", lat: 35.1563, lng: 129.1319, times: ["아침", "저녁", "밤"] },
  { name: "해운대 동백섬 산책길", purpose: "산책", desc: "누리마루APEC하우스까지 이어지는 바다 둘레길", lat: 35.1522, lng: 129.1531, times: ["아침", "점심", "저녁"] },
  { name: "이기대 해안산책로", purpose: "산책", desc: "광안대교를 옆에서 바라보는 해안 절경 데크길", lat: 35.1342, lng: 129.1235, times: ["아침", "점심"] },
  { name: "전포 카페거리 & 놀이마루", purpose: "산책", desc: "감성 소품샵·골목 구경하기 좋은 뚜벅이 산책 코스", lat: 35.1561, lng: 129.0642, times: ["점심", "저녁"] },
  { name: "수변최고돼지국밥 민락본점", purpose: "음식점", desc: "항정국밥이 유명한 광안리 인기 국밥집", lat: 35.1558, lng: 129.1304, times: ["아침", "점심", "저녁"] },
  { name: "고옥 (남천동 히츠마부시)", purpose: "음식점", desc: "광안리 인근 정갈한 장어덮밥 맛집", lat: 35.1456, lng: 129.1121, times: ["점심", "저녁"] },
  { name: "해목 해운대점", purpose: "음식점", desc: "카이센동·장어덮밥으로 유명한 데이트 맛집", lat: 35.1616, lng: 129.1628, times: ["점심", "저녁"] },
  { name: "남포수제비", purpose: "음식점", desc: "자갈치·남포동 인근 가성비 좋은 노포 분식", lat: 35.0992, lng: 129.0295, times: ["아침", "점심"] },
  { name: "톤쇼우 광안점", purpose: "음식점", desc: "광안리 인기 프리미엄 돈카츠 (웨이팅 앱 확인)", lat: 35.1519, lng: 129.1157, times: ["점심", "저녁"] },
  { name: "랑데자뷰 광안리점", purpose: "카페", desc: "통창 오션뷰·감성 포토존이 예쁜 광안리 카페", lat: 35.1539, lng: 129.1202, times: ["아침", "점심", "저녁"] },
  { name: "오프오 (OFO) 광안리", purpose: "카페", desc: "광안대교 정면 뷰가 탁 트인 감성 카페", lat: 35.1544, lng: 129.1213, times: ["점심", "저녁", "밤"] },
  { name: "모모스커피 마린시티", purpose: "카페", desc: "부산 대표 스페셜티 커피 & 바다 산책 연계", lat: 35.1574, lng: 129.1449, times: ["아침", "점심"] },
  { name: "블랙업커피 서면본점", purpose: "카페", desc: "해수염커피로 유명한 전포·서면 대표 로스터리", lat: 35.1554, lng: 129.0589, times: ["점심", "저녁"] },
  { name: "와이키키 광안", purpose: "바", desc: "광안대교 야경이 보이는 오션뷰 칵테일 바", lat: 35.1536, lng: 129.1188, times: ["저녁", "밤"] },
  { name: "티키아일랜드 광안", purpose: "바", desc: "이국적 무드와 칵테일을 즐기는 광안리 루프탑 바", lat: 35.1547, lng: 129.1220, times: ["저녁", "밤"] },
  { name: "겟올라잇 해운대", purpose: "바", desc: "라이브 재즈 공연과 칵테일이 있는 분위기 좋은 바", lat: 35.1618, lng: 129.1636, times: ["저녁", "밤"] },
  { name: "전포 부스트/오프더레코드", purpose: "바", desc: "전포동 감성 LP·위스키 바", lat: 35.1549, lng: 129.0648, times: ["저녁", "밤"] },
  { name: "수변공원 회포장 & 맥주", purpose: "술집", desc: "민락어민활어직판장 회 + 광안리 야경 한잔", lat: 35.1564, lng: 129.1312, times: ["저녁", "밤"] },
  { name: "광안리 낭만포차 거리", purpose: "술집", desc: "바다 보며 가볍게 한잔하기 좋은 해변 술집 라인", lat: 35.1542, lng: 129.1238, times: ["저녁", "밤"] },
  { name: "전포동 야키토리/이자카야 골목", purpose: "술집", desc: "분위기 좋은 전포 꼬치구이·하이볼 술집 모음", lat: 35.1556, lng: 129.0652, times: ["저녁", "밤"] },
  { name: "광안리 M드론라이트쇼 해변", purpose: "데이트", desc: "바다 앞 벤치·모래사장 데이트 및 야경 포토스팟", lat: 35.1531, lng: 129.1187, times: ["저녁", "밤"] },
  { name: "더베이 101 야경 포인트", purpose: "데이트", desc: "마린시티 반영 야경이 예쁜 해운대 데이트 명소", lat: 35.1568, lng: 129.1520, times: ["저녁", "밤"] },
  { name: "광안리 네컷사진·소품샵 투어", purpose: "데이트", desc: "해변 뒷골목 감성 소품샵 & 커플 사진", lat: 35.1546, lng: 129.1179, times: ["점심", "저녁"] },
  { name: "흰여울문화마을 해안터널", purpose: "데이트", desc: "바다 위 절벽 골목길과 오션뷰 포토 스팟", lat: 35.0785, lng: 129.0445, times: ["아침", "점심", "저녁"] }
];

// 🍽️ 서울용 추천 풀 — 부산 고정 풀(광안리·해운대)이 섞여 '바다 도시'로 인식되던 문제 방지
export const CURATED_SEOUL_SPOTS = [
  { name: "청계천 산책로", purpose: "산책", desc: "도심 물길 산책 · 밤 조명이 예뻐요", lat: 37.5696, lng: 126.9787, times: ["아침", "점심", "저녁", "밤"] },
  { name: "서울숲", purpose: "산책", desc: "숲·사슴방사장·뚝섬한강으로 이어지는 산책", lat: 37.5443, lng: 127.0374, times: ["아침", "점심", "저녁"] },
  { name: "남산 둘레길 (백범광장)", purpose: "산책", desc: "남산성곽길 · 도심이 내려다보이는 산책로", lat: 37.5547, lng: 126.9803, times: ["아침", "점심", "저녁"] },
  { name: "여의도 한강공원", purpose: "산책", desc: "한강 런닝·피크닉·라면 코스", lat: 37.5284, lng: 126.9338, times: ["점심", "저녁", "밤"] },
  { name: "북촌·삼청동 골목", purpose: "산책", desc: "한옥 골목과 갤러리·찻집 산책", lat: 37.5826, lng: 126.9830, times: ["아침", "점심", "저녁"] },
  { name: "성수동 카페거리", purpose: "산책", desc: "편집샵·팝업·로스터리 카페 골목", lat: 37.5446, lng: 127.0559, times: ["점심", "저녁"] },
  { name: "명동교자 본점", purpose: "음식점", desc: "칼국수·만두로 유명한 명동 노포", lat: 37.5637, lng: 126.9850, times: ["점심", "저녁"] },
  { name: "토속촌 삼계탕", purpose: "음식점", desc: "서촌 삼계탕 — 웨이팅 있는 인기집", lat: 37.5770, lng: 126.9710, times: ["점심", "저녁"] },
  { name: "진옥화할매원조닭한마리", purpose: "음식점", desc: "동대문 닭한마리 골목 원조", lat: 37.5705, lng: 127.0093, times: ["점심", "저녁"] },
  { name: "우래옥", purpose: "음식점", desc: "을지로 평양냉면·불고기 노포", lat: 37.5678, lng: 126.9985, times: ["점심", "저녁"] },
  { name: "광장시장 순희네빈대떡", purpose: "음식점", desc: "광장시장 녹두빈대떡·육회", lat: 37.5701, lng: 126.9996, times: ["점심", "저녁"] },
  { name: "을지로 노가리골목", purpose: "술집", desc: "노가리·골뱅이와 생맥주, 늦게까지", lat: 37.5665, lng: 126.9883, times: ["저녁", "밤"] },
  { name: "어니언 안국", purpose: "카페", desc: "한옥 리모델링 베이커리 카페", lat: 37.5762, lng: 126.9858, times: ["아침", "점심"] },
  { name: "대림창고", purpose: "카페", desc: "성수 창고형 대형 카페·갤러리", lat: 37.5427, lng: 127.0558, times: ["점심", "저녁"] },
  { name: "프릳츠 도화점", purpose: "카페", desc: "스페셜티 커피 로스터리", lat: 37.5378, lng: 126.9518, times: ["아침", "점심"] },
  { name: "블루보틀 성수", purpose: "카페", desc: "성수동 대형 로스터리 카페", lat: 37.5446, lng: 127.0557, times: ["아침", "점심", "저녁"] },
  { name: "을지로 장생", purpose: "바", desc: "을지로 골목 칵테일 바", lat: 37.5662, lng: 126.9919, times: ["저녁", "밤"] },
  { name: "남산서울타워", purpose: "데이트", desc: "서울 야경 파노라마·전망대", lat: 37.5512, lng: 126.9882, times: ["저녁", "밤"] },
  { name: "반포한강공원 달빛무지개분수", purpose: "데이트", desc: "밤 분수쇼와 한강 야경", lat: 37.5106, lng: 126.9950, times: ["저녁", "밤"] },
  { name: "롯데월드타워 서울스카이", purpose: "데이트", desc: "118층 전망대 야경", lat: 37.5126, lng: 127.1025, times: ["저녁", "밤"] },
  { name: "익선동 한옥골목", purpose: "데이트", desc: "한옥 카페·바·소품샵 골목", lat: 37.5746, lng: 126.9900, times: ["점심", "저녁", "밤"] },
  { name: "경복궁·서촌", purpose: "데이트", desc: "고궁 산책과 서촌 골목 카페", lat: 37.5796, lng: 126.9770, times: ["아침", "점심", "저녁"] }
];

// 도시별 추천 풀 — 부산 고정 풀이 다른 도시(서울 등)에 섞이지 않게 한다
/* =====================================================================
   🌡️ 폭염·한파 대비 — 추천 코스를 실내 위주로
   · 카페·실내 식당·박물관·전시관·복합쇼핑몰·아쿠아리움·실내 전망대 = 실내
   · 한강공원·해수욕장·야외 공원·노천 산책로 = 야외 → 실내 모드에서 후보 제외
   ===================================================================== */
export let recWeatherMode = "none";   // none | heat | cold
export const REC_WEATHER_OPTS = [
  { key: "none", label: "🌡️ 기본" },
  { key: "heat", label: "☀️ 폭염 실내위주" },
  { key: "cold", label: "❄️ 한파 실내위주" }
];
// 폭염·한파에 그대로 노출되는 야외 장소
export const OUTDOOR_SPOT_RE = /한강|공원|해수욕|해변|비치|바닷가|바다|산책|둘레길|올레길|야경|오름|계곡|숲|정원|해안|절벽|항구|부두|캠핑|피크닉|스카이캡슐|루프탑|야외|노천|해맞이|일출|노을|등산|산행|골목|거리|수변|물길/;
// 냉·난방이 되는 실내 장소
export const INDOOR_SPOT_RE = /카페|커피|베이커리|브런치|디저트|박물관|미술관|전시|갤러리|아쿠아리움|수족관|쇼핑몰|백화점|아울렛|코엑스|더현대|신세계|롯데월드몰|센텀|타워|전망대|영화관|시네마|서점|도서관|찜질|사우나|스파|온천|실내|공연장|아트홀|식당|국밥|맛집|노포|레스토랑|분식|떡볶이|피자|치킨|술집|이자카야|와인|브루어리|시장|노래방|만화카페|볼링|마트/;

export function spotIndoorInfo(spot) {
  const s = spot || {};
  const text = `${s.name || ""} ${s.desc || ""} ${s.cat || ""} ${s.purpose || ""}`;
  const cat = String(s.cat || s.purpose || "");
  if (s.indoor === true) return { indoor: true, outdoor: false };
  if (s.indoor === false) return { indoor: false, outdoor: true };
  if (OUTDOOR_SPOT_RE.test(text)) return { indoor: false, outdoor: true };
  if (INDOOR_SPOT_RE.test(text)) return { indoor: true, outdoor: false };
  if (/음식점|카페|술집/.test(cat)) return { indoor: true, outdoor: false };
  return { indoor: false, outdoor: false };
}

export function spotIsOutdoor(spot) { return spotIndoorInfo(spot).outdoor; }
export function recWeatherOn() { return recWeatherMode === "heat" || recWeatherMode === "cold"; }
export function recWeatherLabel() {
  return recWeatherMode === "heat" ? "☀️ 폭염" : recWeatherMode === "cold" ? "❄️ 한파" : "";
}

// 실내 모드일 때 후보를 걸러 내고(야외 제외), 실내 장소를 울리고 들어간다
export function recWeatherFilterSpots(list) {
  const rows = (list || []).filter(Boolean);
  if (!recWeatherOn()) return rows;
  return rows.filter(s => !spotIsOutdoor(s));
}
export function recWeatherSortSpots(list) {
  const rows = (list || []).slice();
  if (!recWeatherOn()) return rows;
  return rows
    .map((s, i) => ({ s, i, indoor: spotIndoorInfo(s).indoor ? 0 : 1 }))
    .sort((a, b) => a.indoor - b.indoor || a.i - b.i)
    .map(x => x.s);
}

// 두 추천 모드의 "날씨 맞춤" 칩을 그린다
export function renderRecWeatherChips() {
  const boxes = [...document.querySelectorAll(".rec-weather-chips")];
  if (!boxes.length) return;
  const note = recWeatherMode === "heat"
    ? "☀️ 폭염 대비 — 카페·실내 식당·박물관·쇼핑몰처럼 냉방되는 곳만 골라요 (한강공원·해수욕장·야외 산책로 제외)"
    : recWeatherMode === "cold"
      ? "❄️ 한파 대비 — 실내·난방 장소만 골라요 (야외 공원·노천 산책로 제외)"
      : "기본은 날씨 제한 없이 추천해요 · 폭염·한파에는 실내 위주로 바뀌어요";
  boxes.forEach(box => {
    box.innerHTML = `<div style="font-size:11.5px;font-weight:700;color:var(--ocean-dark);margin-bottom:4px;">🌡️ 날씨 맞춤 (폭염·한파)</div>`
      + `<div class="style-chips" style="margin-bottom:4px;">`
      + REC_WEATHER_OPTS.map(o => `<button class="style-chip ${o.key === recWeatherMode ? "active" : ""}" onclick="pickRecWeatherMode('${o.key}')">${o.label}</button>`).join("")
      + `</div>`
      + `<div style="font-size:10.5px;color:var(--muted);line-height:1.5;">${note}</div>`;
  });
}

export function pickRecWeatherMode(key) {
  recWeatherMode = (key === "heat" || key === "cold") ? key : "none";
  renderRecWeatherChips();
}

export function curatedSpotsForCity(cityKey) {
  if (cityKey === "부산") return CURATED_BUSAN_SPOTS;
  if (cityKey === "서울") return CURATED_SEOUL_SPOTS;
  const pool = CITY_ROUTE_SPOTS[cityKey] || [];
  return pool.map(p => ({
    name: p.name,
    purpose: /카페/.test(`${p.cat} ${p.name}`) ? "카페" : /음식점/.test(p.cat || "") ? "음식점" : /바|술/.test(p.name) ? "술집" : "산책",
    desc: p.desc || `${cityKey} 추천 장소`,
    lat: p.lat, lng: p.lng,
    times: ["아침", "점심", "저녁", "밤"]
  }));
}

export function cityCenterOf(cityKey) {
  if (!cityKey) return null;
  const exact = KR_PLACES.find(p => p.n === cityKey || p.n === `${cityKey}역` || p.n === `${cityKey}시청`);
  if (exact) return { lat: exact.lat, lng: exact.lng };
  const rows = KR_PLACES.filter(p => p.c === cityKey);
  if (!rows.length) return null;
  return {
    lat: rows.reduce((s, p) => s + p.lat, 0) / rows.length,
    lng: rows.reduce((s, p) => s + p.lng, 0) / rows.length
  };
}

export function initRecommendSelectors() {
  const daySel = document.getElementById("rec-day");
  if (!daySel) return;
  syncRecommendDestDefaults();
  const prevDay = daySel.value;
  daySel.innerHTML = state.days.map(d => `<option value="${d.day}">${d.label}</option>`).join("");
  if (prevDay && state.days.some(d => String(d.day) === prevDay)) daySel.value = prevDay;
  else daySel.value = String(currentDay);
  updateRecommendAfterOptions();
  try { renderRecWeatherChips(); } catch (e) { console.warn(e); }
}

// 추천 탭 목적지 칸이 여행지와 다르게 남아 있으면 현재 여행지로 맞춘다 (사용자가 직접 고친 값은 유지)
export function syncRecommendDestDefaults() {
  const city = tripCityKey();
  if (!city) return;
  ["route-dest", "must-dest"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.dataset.userDest === "1") return;
    el.value = city;
  });
}

export function markRecommendDestEdited(id) {
  const el = document.getElementById(id);
  if (el) el.dataset.userDest = "1";
}

/* 🧹 여행이 바뀔 때(전환·새 여행 만들기) 추천 탭의 임시 상태를 통째로 비운다.
   이전 여행의 추천 결과·미리보기·입력값이 남으면 다른 도시 루트가 그대로 따라오고,
   '이 루트로 내 일정 채우기'가 새 여행 일정을 엉뚱한 루트로 덮어쓸 수 있다. */
export function resetRecommendState() {
  // 1) 결과 미리보기·저장 대상 (전역 임시 값)
  window._lastRecSpots = null;
  window._lastRecTarget = null;
  window._generatedRoutePlan = null;
  mustVisitSpots = [];
  routeStyleKey = "balanced";

  // 2) 결과·미리보기 DOM 비우기
  ["rec-results", "route-results", "must-results"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = "";
  });

  // 3) 일차가 줄어든 여행으로 넘어와도 선택 일차가 깨지지 않게
  const days = Array.isArray(state.days) ? state.days : [];
  if (days.length && !days.some(d => d.day === currentDay)) currentDay = days[0].day;

  // 4) 목적지·날짜 입력값은 새 여행 기준으로
  const dest = String(state.meta?.destination || "").split(/[(\s]/)[0];
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v == null ? "" : String(v); };
  ["route-dest", "must-dest"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    delete el.dataset.userDest; // 이전 여행에서 직접 고친 목적지 표시도 해제
    el.value = dest;
  });
  setVal("route-start", state.meta?.startDate || "");
  setVal("route-end", state.meta?.endDate || "");
  setVal("must-start", state.meta?.startDate || "");
  setVal("must-end", state.meta?.endDate || "");
  setVal("must-spot-input", "");
  setVal("rec-time", "점심");
  setVal("rec-purpose", "카페");

  // 5) 일차 선택은 새 여행의 현재 일차로 다시 세팅되게 비워 둔다
  const daySel = document.getElementById("rec-day");
  if (daySel) { daySel.innerHTML = ""; daySel.value = ""; }
  const afterSel = document.getElementById("rec-after");
  if (afterSel) { afterSel.innerHTML = ""; afterSel.value = ""; }

  // 6) 기본 모드(1. 동선 맞춤)로 되돌리고 칩·필수 장소 목록 다시 그리기
  setRecommendMode("spot");
  try { renderRouteStyleChips(); } catch (e) { console.warn(e); }
  try { renderMustSpotsList(); } catch (e) { console.warn(e); }
}

export function updateRecommendAfterOptions() {
  const dayNum = Number(document.getElementById("rec-day")?.value) || currentDay;
  const dayObj = state.days.find(d => d.day === dayNum);
  const afterSel = document.getElementById("rec-after");
  if (!afterSel || !dayObj) return;
  afterSel.innerHTML = `<option value="-1">맨 처음 (1번째 일정 전)</option>` +
    dayObj.items.map((it, idx) => `<option value="${idx}">${idx + 1}번째 [${it.place}] 다음</option>`).join("");
  if (dayObj.items.length > 0) afterSel.value = String(Math.min(1, dayObj.items.length - 1));
}

export function updateRecommendCount() {
  const cnt = document.querySelectorAll(".rec-pick:checked").length;
  const btn = document.getElementById("rec-save-btn");
  if (btn) btn.textContent = cnt ? `💾 선택한 ${cnt}곳 일정에 바로 저장` : "저장할 장소를 선택해 주세요";
}

// (옛 kakaoNearbySpots 는 fetchRoutePlaces('food'|'cafe'|'walk'|'sight') 로 통합됐다 — 국내는 카카오, 해외는 OSM)

export async function runPlaceRecommend() {
  const timeSlot = document.getElementById("rec-time").value;
  const purpose = document.getElementById("rec-purpose").value;
  const dayNum = Number(document.getElementById("rec-day").value) || currentDay;
  const afterIdx = Number(document.getElementById("rec-after").value);
  const dayObj = state.days.find(d => d.day === dayNum);
  const resEl = document.getElementById("rec-results");
  if (!dayObj || !resEl) return;

  let anchor = afterIdx >= 0 ? dayObj.items[afterIdx] : dayObj.items[0];
  if (!anchor || typeof anchor.lat !== "number") anchor = dayObj.items.find(x => typeof x.lat === "number") || null;
  const recCity = tripCityKey();
  if (!anchor) {
    // 🚫 여행지와 무관한 부산 기본 좌표를 쓰지 않는다 — 여행지 중심이 있을 때만 계산
    const center = cityCenterOf(recCity);
    if (!center) {
      resEl.innerHTML = `<div class="card" style="font-size:12.5px;color:var(--muted);line-height:1.6;">주변 추천을 하려면 위치가 있는 장소가 하나 필요해요. 일정에 장소를 먼저 추가하거나, 위 목록에서 장소를 골라 주세요.</div>`;
      return;
    }
    anchor = { lat: center.lat, lng: center.lng, place: recCity || "여행지" };
  }
  const aLat = anchor.lat, aLng = anchor.lng;

  resEl.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);font-size:13px;">🔍 ${anchor.place || "선택 위치"} 주변 실제 '${purpose}' 장소를 찾고 있어요...</div>`;

  const domestic = isDomesticTripSafe();
  const purposeKind = { "산책": "walk", "음식점": "food", "카페": "cafe", "바": "bar", "술집": "bar", "데이트": "sight" }[purpose] || "cafe";
  const indoorWanted = recWeatherOn() && (purpose === "산책" || purpose === "데이트");
  const destHint = anchor.place || recCity || "";
  let osmSpots = [];
  try {
    osmSpots = await fetchRoutePlaces(indoorWanted ? "indoorSight" : purposeKind, aLat, aLng, {
      domestic, radius: 1800, limit: 14, destName: destHint, indoorOnly: indoorWanted
    });
  } catch (e) { osmSpots = []; }
  // 요청 목적의 실제 장소가 적으면 보조 목적까지 함께 찾는다 (데이트 → 카페, 산책 → 명소)
  if (osmSpots.length < 5) {
    const secondary = purpose === "산책" ? "sight" : purpose === "데이트" ? "cafe" : "";
    if (secondary) {
      try {
        const extra = await fetchRoutePlaces(secondary, aLat, aLng, { domestic, radius: 1500, limit: 10, destName: destHint, indoorOnly: indoorWanted });
        osmSpots = dedupeRoutePlaces([...osmSpots, ...extra]);
      } catch (e) { /* 보조 조회 실패 */ }
    }
  }
  // 🌡️ 실내 모드에서는 야외 후보(한강공원·해수욕장·야외 산책로)를 풀에서 미리 뺀다
  const curatedPool = recWeatherFilterSpots(curatedSpotsForCity(recCity));
  let curated = curatedPool
    .filter(s => s.purpose === purpose || (purpose === "데이트" && (s.purpose === "산책" || s.purpose === "카페")))
    .map(s => ({ ...s, source: "추천", timeMatch: s.times.includes(timeSlot) ? 0 : 1 }));
  // 산책처럼 야외에만 있는 목적은 실내 장소 전체로 대체한다
  if (recWeatherOn() && !curated.length) {
    curated = curatedPool.map(s => ({ ...s, source: "추천", timeMatch: 1 }));
  }
  if (recWeatherOn()) osmSpots = osmSpots.filter(s => !spotIsOutdoor(s));

  const merged = [];
  const seen = new Set();
  for (const s of [...curated, ...osmSpots]) {
    const key = s.name.replace(/\s+/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const distKm = calcDistKm(aLat, aLng, s.lat, s.lng);
    merged.push({ ...s, distKm });
  }
  // 실제 후보가 5곳보다 적으면 조금 넓은 반경에서 한 번 더 받아 온다 (같은 목적·실제 상호)
  if (merged.length < 5) {
    try {
      const wider = await fetchRoutePlaces(indoorWanted ? "indoorSight" : purposeKind, aLat, aLng, {
        domestic, radius: 3500, limit: 14, destName: destHint, indoorOnly: indoorWanted
      });
      wideLoop: for (const s of wider) {
        const key = String(s.name || "").replace(/\s+/g, "");
        if (!key || seen.has(key)) continue;
        seen.add(key);
        merged.push({ ...s, distKm: calcDistKm(aLat, aLng, s.lat, s.lng) });
        if (merged.length >= 8) break wideLoop;
      }
    } catch (e) { /* 넓은 반경 조회 실패 → 큐레이션으로 */ }
  }
  // 요청한 목적의 후보가 5곳보다 적으면 가까운 다른 추천 후보로 5곳을 채운다
  if (merged.length < 5) {
    const fillers = curatedPool
      .filter(s => !seen.has(s.name.replace(/\s+/g, "")))
      .map(s => ({ ...s, source: "추천", timeMatch: 1, distKm: calcDistKm(aLat, aLng, s.lat, s.lng) }))
      .sort((a, b) => a.distKm - b.distKm);
    for (const f of fillers) {
      if (merged.length >= 5) break;
      merged.push(f);
    }
  }
  if (recWeatherOn()) {
    merged.sort((a, b) => (spotIndoorInfo(a).indoor ? 0 : 1) - (spotIndoorInfo(b).indoor ? 0 : 1)
      || ((a.timeMatch || 0) - (b.timeMatch || 0)) || (a.distKm - b.distKm));
  } else {
    merged.sort((a, b) => ((a.timeMatch || 0) - (b.timeMatch || 0)) || (a.distKm - b.distKm));
  }
  const top5 = merged.slice(0, 5);

  window._lastRecSpots = top5;
  window._lastRecTarget = { dayNum, afterIdx, timeSlot, purpose };

  const readOnly = !canEdit();
  if (!top5.length) {
    resEl.innerHTML = `<div class="card" style="font-size:12.5px;color:var(--muted);">주변 장소를 찾지 못했습니다.</div>`;
    return;
  }
  const recRegion = photoRegionOfDay({ cityLabel: dayObj.cityLabel, area: dayObj.area });
  const weatherNote = recWeatherOn()
    ? `<div class="card" style="font-size:12px;font-weight:700;color:var(--ocean-dark);background:var(--ocean-soft);line-height:1.55;">${recWeatherLabel()} 대비 실내·냉방 위주로 골랐어요 — 한강공원·해수욕장·야외 산책로 같은 바깥 코스는 추천에서 뺐어요.</div>`
    : "";
  resEl.innerHTML = weatherNote + top5.map((s, i) => {
    const walkMin = Math.max(1, Math.round(s.distKm * 15));
    const taxiMin = Math.max(2, Math.round(s.distKm * 2.5));
    const distTxt = s.distKm < 1 ? `${Math.round(s.distKm * 1000)}m` : `${s.distKm.toFixed(1)}km`;
    const moveTxt = s.distKm <= 1.1 ? `도보 약 ${walkMin}분` : `택시 약 ${taxiMin}분`;
    return `
          <div class="card" style="cursor:pointer;" onclick="if(event.target.tagName!=='A'&&event.target.tagName!=='INPUT'&&event.target.tagName!=='IMG'&&event.target.tagName!=='BUTTON'){const cb=document.getElementById('rec-cb-${i}');if(cb){cb.checked=!cb.checked;updateRecommendCount();}}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;flex:1;min-width:0;">
                ${readOnly ? "" : `<input type="checkbox" id="rec-cb-${i}" class="rec-pick" value="${i}" style="margin-top:3px;width:16px;height:16px;" onchange="updateRecommendCount()" />`}
                <div style="min-width:0;">
                  <div style="font-size:14.5px;font-weight:800;">${i + 1}. ${s.name}${recWeatherOn() && spotIndoorInfo(s).indoor ? ` <span class="tag blue" style="font-size:10px;vertical-align:middle;">🏠 실내</span>` : ""}</div>
                  <div style="font-size:12px;color:var(--muted);margin-top:2px;">${s.desc}${s.openingHours ? ` · ${s.openingHours}` : ""}${s.source ? ` <span style="font-size:10px;color:var(--ocean-dark);">${s.source}</span>` : ""}</div>
                </div>
              </label>
              <div class="ph-col">
                <span class="tag blue">${distTxt}</span>
                ${photoSlotHtml(s.name, recRegion, "sm")}
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
              <span style="font-size:11.5px;color:var(--ocean-dark);">📍 직전 일정에서 ${moveTxt} · ${timeSlot} 추천</span>
              <a class="btn btn-soft btn-sm" style="text-decoration:none;" href="${escapeAttr(mapSearchUrl(s.name, s.lat, s.lng))}" target="_blank">${mapSearchLabel()}</a>
            </div>
          </div>
        `;
  }).join("") + (readOnly ? "" : `
        <div class="card" style="position:sticky;bottom:76px;border:1.5px solid var(--ocean);background:#f0f9ff;">
          <button id="rec-save-btn" class="btn btn-primary" style="width:100%;" onclick="saveSelectedRecommendations()">저장할 장소를 선택해 주세요</button>
        </div>
      `);
  try { hydratePlacePhotos(resEl); } catch (e) { console.warn(e); }
}

export function saveSelectedRecommendations() {
  const pickedIdxs = [...document.querySelectorAll(".rec-pick:checked")].map(el => Number(el.value));
  if (!pickedIdxs.length) return alert("일정에 추가할 장소를 1개 이상 선택해 주세요.");
  const tgt = window._lastRecTarget;
  const dayObj = tgt ? state.days.find(d => d.day === tgt.dayNum) : null;
  if (!dayObj) return;
  const defaultTimes = { "아침": "09:30", "점심": "13:00", "저녁": "18:30", "밤": "21:30" };
  const anchor = tgt.afterIdx >= 0 ? dayObj.items[tgt.afterIdx] : null;
  let baseTime = anchor?.time ? addMinsToTime(anchor.time, 60) : (defaultTimes[tgt.timeSlot] || "14:00");
  const insertAt = tgt.afterIdx >= 0 ? tgt.afterIdx + 1 : 0;

  const addedNames = [];
  const newItems = pickedIdxs.map((idx, offset) => {
    const s = (window._lastRecSpots || [])[idx];
    const walkMin = Math.max(1, Math.round(s.distKm * 15));
    const t = offset === 0 ? baseTime : addMinsToTime(baseTime, offset * 60);
    addedNames.push(s.name);
    const item = {
      id: "rec-" + Date.now() + "-" + offset,
      time: t,
      place: s.name,
      stay: "체류 60분",
      moveMode: s.distKm <= 1.1 ? `도보 ${walkMin}분` : `택시 ${Math.max(2, Math.round(s.distKm * 2.5))}분`,
      moveMin: s.distKm <= 1.1 ? walkMin : Math.max(3, Math.round(s.distKm * 2.5)),
      moveCost: 0,
      costTotal: 0,
      badges: [tgt.purpose, tgt.timeSlot],
      lat: s.lat,
      lng: s.lng,
      mapUrl: mapSearchUrl(s.name, s.lat, s.lng),
      memo: s.desc
    };
    if (tgt.purpose === "음식점" || tgt.purpose === "카페") item.menus = [];
    applyAutoBookingBadge(item);
    return item;
  });
  dayObj.items.splice(Math.min(insertAt, dayObj.items.length), 0, ...newItems);
  currentDay = tgt.dayNum;
  const alertNote = autoAlertSummary(newItems.map(it => autoAlertForItem(dayObj, it)));
  saveState();
  document.querySelector('.nav-btn[data-tab="timeline"]')?.click();
  alert(`${addedNames.join(", ")} (${newItems.length}곳)을 ${dayObj.label} 일정에 추가했습니다!${alertNote}`);
}

export function setRecommendMode(mode) {
  const isSpot = mode === "spot", isRoute = mode === "route", isMust = mode === "must";
  document.getElementById("rec-mode-spot").className = `btn btn-sm ${isSpot ? "btn-primary" : "btn-soft"}`;
  document.getElementById("rec-mode-route").className = `btn btn-sm ${isRoute ? "btn-primary" : "btn-soft"}`;
  document.getElementById("rec-mode-must").className = `btn btn-sm ${isMust ? "btn-primary" : "btn-soft"}`;
  document.getElementById("rec-spot-panel").style.display = isSpot ? "" : "none";
  document.getElementById("rec-route-panel").style.display = isRoute ? "" : "none";
  document.getElementById("rec-must-panel").style.display = isMust ? "" : "none";
  if (isRoute) {
    const rs = document.getElementById("route-start"), re = document.getElementById("route-end");
    if (!rs.value) rs.value = state.meta?.startDate || "2027-01-31";
    if (!re.value) re.value = state.meta?.endDate || "2027-02-02";
    if (!document.getElementById("route-dest").value) {
      document.getElementById("route-dest").value = (state.meta?.destination || "부산").split(/[(\s]/)[0];
    }
    renderRouteStyleChips();
  }
  if (isMust) {
    const ms = document.getElementById("must-start"), me = document.getElementById("must-end");
    if (!ms.value) ms.value = state.meta?.startDate || "2027-01-31";
    if (!me.value) me.value = state.meta?.endDate || "2027-02-02";
    if (!document.getElementById("must-dest").value) {
      document.getElementById("must-dest").value = (state.meta?.destination || "부산").split(/[(\s]/)[0];
    }
    renderMustSpotsList();
  }
}
export let routeStyleKey = "balanced";

export function routeStyleOptions(dest) {
  const d = String(dest || "");
  const coastal = COASTAL_DESTS.some(k => d.includes(k)) || /바다|해변|해수욕|비치|beach|오션/i.test(d);
  const inland = INLAND_DESTS.some(k => d.includes(k));
  if (coastal) {
    return { type: "coastal", opts: [
      { key: "balanced", label: "✨ 균형 코스" },
      { key: "relaxed", label: "🐢 여유 코스" },
      { key: "ocean", label: "🌊 오션뷰 위주" },
      { key: "beach", label: "🏖️ 해변·액티비티 위주" },
      { key: "nature", label: "🌿 산책·자연 위주" },
      { key: "food", label: "🍜 로컬 맛집 위주" }
    ] };
  }
  if (inland) {
    return { type: "inland", opts: [
      { key: "balanced", label: "✨ 균형 코스" },
      { key: "relaxed", label: "🐢 여유 코스" },
      { key: "landmark", label: "🏛️ 랜드마크·유적 위주" },
      { key: "citynight", label: "🏙️ 시티뷰·야경 위주" },
      { key: "nature", label: "🌿 공원·산책 위주" },
      { key: "shopping", label: "🛍️ 쇼핑·핫플 위주" },
      { key: "food", label: "🍜 로컬 맛집 위주" }
    ] };
  }
  return { type: "any", opts: [
    { key: "balanced", label: "✨ 균형 코스" },
    { key: "relaxed", label: "🐢 여유 코스" },
    { key: "landmark", label: "🏛️ 랜드마크·유적 위주" },
    { key: "citynight", label: "🏙️ 시티뷰·야경 위주" },
    { key: "nature", label: "🌿 공원·산책 위주" },
    { key: "shopping", label: "🛍️ 쇼핑·핫플 위주" },
    { key: "food", label: "🍜 로컬 맛집 위주" }
  ] };
}

export function renderRouteStyleChips() {
  const box = document.getElementById("route-style-chips");
  if (!box) return;
  const dest = document.getElementById("route-dest")?.value || state.meta?.destination || "부산";
  const { type, opts } = routeStyleOptions(dest);
  if (!opts.some(o => o.key === routeStyleKey)) routeStyleKey = "balanced";
  const note = type === "coastal"
    ? "🌊 바다 여행지로 인식했어요 — 오션뷰·해변 코스를 고를 수 있어요"
    : type === "inland"
      ? "🏛️ 도심·유적 여행지로 인식했어요 — 랜드마크·야경·쇼핑 코스를 골라 보세요"
      : "여행지를 입력하면 그 성격에 맞는 스타일을 보여드려요";
  box.innerHTML = opts.map(o =>
    `<button class="style-chip ${o.key === routeStyleKey ? "active" : ""}" onclick="pickRouteStyle('${o.key}')">${o.label}</button>`
  ).join("") + `<span style="font-size:10.5px;color:var(--muted);width:100%;margin-top:2px;">${note}</span>`;
}

export function pickRouteStyle(key) {
  routeStyleKey = key;
  renderRouteStyleChips();
}