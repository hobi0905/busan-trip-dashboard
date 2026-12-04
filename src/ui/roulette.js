// @module src/ui/roulette.js
// 룰렛 — 취향별 여행지 추천
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { toLocalIso } from "../utils/date.js";
import { escapeAttr, fmt } from "../utils/format.js";
import { googleMapSearchUrl, kakaoMapSearchUrl } from "../services/mapLinks.js";
import { openNewTripSetupModal, openOverseasSetupModal, renderOverseasPreview, selectOverseasCountry } from "./trips.js";



/* =====================================================================
   🎰 취향별 여행지 Top 3 룰렛
      · 국내/해외 × 취향(힐링·바다/맛집·카페/야경·감성/자연·산책/쇼핑·도시/액티비티)
      · 결과 3곳을 여행 성격·일정(2박 3일 등)과 함께 1인 예상 경비로 보여 준다
   ===================================================================== */
export const ROULETTE_THEMES = [
  { key: "healing", label: "힐링·바다", emoji: "🌊" },
  { key: "food", label: "맛집·카페", emoji: "🍽️" },
  { key: "night", label: "야경·감성", emoji: "🌃" },
  { key: "nature", label: "자연·산책", emoji: "🌿" },
  { key: "city", label: "쇼핑·도시", emoji: "🛍️" },
  { key: "active", label: "액티비티", emoji: "🏄" }
];

// cost: 교통(1인 왕복) · 숙박(1박 1인, 2인 1실 기준) · 식비(1일) · 입장·체험(1일)
export const ROULETTE_SPOTS = {
  domestic: [
    { name: "부산", emoji: "🌊", area: "부산·경남", mode: "기차", themes: ["healing", "food", "night", "city"], nights: 2, hot: 96,
      blurb: "광안대교 야경 · 해변 카페 · 시장 먹거리를 한 번에", transit: "KTX 약 2시간 30분 (서울역 출발)", best: "연중 · 야경은 겨울도 좋아요",
      cost: { transport: 120000, lodging: 65000, food: 42000, activity: 20000 } },
    { name: "제주", emoji: "🌴", area: "제주", mode: "비행기", themes: ["healing", "nature", "active", "food"], nights: 2, hot: 94,
      blurb: "바다 · 오름 · 오션뷰 카페까지 다 갖춘 섬 여행", transit: "항공 약 1시간 10분 (김포 출발)", best: "4~6월 · 9~11월",
      cost: { transport: 140000, lodging: 70000, food: 45000, activity: 30000 } },
    { name: "강릉", emoji: "☕", area: "강원 영동", mode: "기차", themes: ["healing", "food", "night", "nature"], nights: 2, hot: 88,
      blurb: "안목해변 카페거리와 경포호수 산책, 새벽 바다", transit: "KTX 약 2시간 10분 (서울역 출발)", best: "연중 · 여름은 붐벼요",
      cost: { transport: 100000, lodging: 60000, food: 40000, activity: 20000 } },
    { name: "속초·양양", emoji: "🏔️", area: "강원 영동", mode: "버스", themes: ["nature", "healing", "food"], nights: 2, hot: 84,
      blurb: "설악산 꽃길과 서핑 해변, 조용한 바다 카페", transit: "고속버스 약 2시간 40분 (서울 출발)", best: "5~6월 · 9~10월",
      cost: { transport: 70000, lodging: 60000, food: 38000, activity: 25000 } },
    { name: "경주", emoji: "🏯", area: "경북", mode: "기차", themes: ["nature", "food", "night"], nights: 1, hot: 85,
      blurb: "천년 고도 야간 산책로와 황리단길 감성", transit: "KTX 약 2시간 (서울역 출발)", best: "3~5월 · 9~10월",
      cost: { transport: 100000, lodging: 55000, food: 38000, activity: 22000 } },
    { name: "여수", emoji: "🌉", area: "전남", mode: "기차", themes: ["healing", "night", "food"], nights: 1, hot: 86,
      blurb: "밤바다 노을과 케이블카, 돌산 갯장어", transit: "KTX 약 2시간 50분 (용산 출발)", best: "연중 · 야경은 사계철",
      cost: { transport: 110000, lodging: 60000, food: 40000, activity: 25000 } },
    { name: "순천", emoji: "🌿", area: "전남", mode: "기차", themes: ["nature", "healing"], nights: 1, hot: 78,
      blurb: "순천만 갈대길 · 국가정원 느린 산책", transit: "KTX 약 2시간 40분 (용산 출발)", best: "9~11월 갈대철",
      cost: { transport: 95000, lodging: 50000, food: 35000, activity: 18000 } },
    { name: "전주", emoji: "🍜", area: "전북", mode: "버스", themes: ["food", "city", "nature"], nights: 1, hot: 82,
      blurb: "한옥마을 · 길거리 음식 · 카페 골목", transit: "고속버스 약 2시간 40분 (서울 출발)", best: "연중",
      cost: { transport: 60000, lodging: 50000, food: 45000, activity: 15000 } },
    { name: "서울", emoji: "🌃", area: "서울", mode: "기차", themes: ["city", "food", "night"], nights: 1, hot: 90,
      blurb: "전시·쇼핑·야경을 한 번에, 하루로도 충분한 도시 여행", transit: "전철·KTX 약 40분~1시간 (인천 출발)", best: "연중",
      cost: { transport: 20000, lodging: 80000, food: 50000, activity: 30000 } },
    { name: "대구", emoji: "☀️", area: "대구", mode: "기차", themes: ["city", "food", "night"], nights: 1, hot: 74,
      blurb: "김광석길 골목과 야시장, 근대골목 투어", transit: "KTX 약 1시간 50분 (서울역 출발)", best: "4~5월 · 10월",
      cost: { transport: 90000, lodging: 50000, food: 38000, activity: 18000 } },
    { name: "통영·거제", emoji: "⛵", area: "경남", mode: "버스", themes: ["healing", "nature", "food", "active"], nights: 2, hot: 83,
      blurb: "한려수도 바다길 · 케이블카 · 해산물 시장", transit: "고속버스 약 4시간 20분 (서울 출발)", best: "4~6월 · 9~11월",
      cost: { transport: 70000, lodging: 60000, food: 40000, activity: 30000 } },
    { name: "포항", emoji: "🌅", area: "경북", mode: "기차", themes: ["healing", "nature"], nights: 1, hot: 72,
      blurb: "호미곶 일출과 스페이스워크, 영일대 야경", transit: "KTX 약 2시간 20분 (서울역 출발)", best: "연중 · 일출은 겨울",
      cost: { transport: 110000, lodging: 55000, food: 38000, activity: 22000 } },
    { name: "군산", emoji: "🏚️", area: "전북", mode: "버스", themes: ["food", "nature"], nights: 1, hot: 68,
      blurb: "근대건축 거리와 빵지순례, 새만금 바람길", transit: "고속버스 약 2시간 40분 (서울 출발)", best: "4~6월 · 9~10월",
      cost: { transport: 55000, lodging: 45000, food: 38000, activity: 15000 } },
    { name: "목포", emoji: "🦑", area: "전남", mode: "기차", themes: ["food", "healing", "nature"], nights: 1, hot: 70,
      blurb: "홍어·세발낙지 먹거리와 해상케이블카 야경", transit: "KTX 약 2시간 40분 (용산 출발)", best: "연중",
      cost: { transport: 100000, lodging: 45000, food: 40000, activity: 20000 } },
    { name: "안동", emoji: "🏡", area: "경북", mode: "기차", themes: ["nature", "food"], nights: 1, hot: 66,
      blurb: "하회마을 · 월영교 야경 · 찜닭과 한우", transit: "KTX 약 2시간 10분 (청량리 출발)", best: "3~5월 · 9~11월",
      cost: { transport: 80000, lodging: 50000, food: 35000, activity: 18000 } },
    { name: "춘천·가평", emoji: "🛶", area: "강원", mode: "기차", themes: ["active", "nature", "food"], nights: 1, hot: 76,
      blurb: "호수 자전거 · 카약 · 남이섬, 접근성 좋은 근교", transit: "ITX 약 1시간 10분 (용산 출발)", best: "5~10월",
      cost: { transport: 30000, lodging: 60000, food: 40000, activity: 35000 } }
  ],
  overseas: [
    { name: "도쿄", emoji: "🗼", country: "일본", themes: ["city", "food", "night"], nights: 3, hot: 95,
      blurb: "전시·쇼핑·야경과 골목 맛집까지 밀도 높은 도시 여행", transit: "항공 약 2시간 20분 (인천 출발)", best: "3~4월 벚꽃 · 11월",
      cost: { transport: 450000, lodging: 90000, food: 70000, activity: 50000 } },
    { name: "오사카·교토", emoji: "⛩️", country: "일본", themes: ["food", "night", "city", "nature"], nights: 2, hot: 93,
      blurb: "도톤보리 야경과 교토 사찰 골목, 먹거리 중심", transit: "항공 약 1시간 40분 (인천 출발)", best: "3~4월 · 10~11월",
      cost: { transport: 380000, lodging: 80000, food: 65000, activity: 45000 } },
    { name: "후쿠오카", emoji: "🍜", country: "일본", themes: ["food", "city", "night"], nights: 2, hot: 89,
      blurb: "하카타 라멘·야타이 골목, 짧고 굵은 미식 여행", transit: "항공 약 1시간 20분 (인천 출발)", best: "연중",
      cost: { transport: 300000, lodging: 75000, food: 60000, activity: 40000 } },
    { name: "삿포로", emoji: "❄️", country: "일본", themes: ["nature", "food", "active"], nights: 3, hot: 85,
      blurb: "설경과 스키, 스프카레·징기스칸 먹거리", transit: "항공 약 2시간 40분 (인천 출발)", best: "12~2월 설경 · 7월",
      cost: { transport: 500000, lodging: 85000, food: 70000, activity: 55000 } },
    { name: "오키나와", emoji: "🐠", country: "일본", themes: ["healing", "nature", "active"], nights: 3, hot: 84,
      blurb: "에메랄드 바다 · 스노클링 · 오션뷰 카페", transit: "항공 약 2시간 20분 (인천 출발)", best: "5~10월",
      cost: { transport: 520000, lodging: 95000, food: 75000, activity: 60000 } },
    { name: "타이베이", emoji: "🏮", country: "대만", themes: ["food", "city", "night"], nights: 2, hot: 87,
      blurb: "야시장 먹거리와 온천, 가성비 좋은 도시 여행", transit: "항공 약 2시간 30분 (인천 출발)", best: "10~4월",
      cost: { transport: 380000, lodging: 70000, food: 55000, activity: 35000 } },
    { name: "홍콩", emoji: "🌆", country: "기타", countryCustom: "홍콩", themes: ["city", "night", "food"], nights: 2, hot: 80,
      blurb: "빅토리아항 야경과 딤섬, 트램 골목 산책", transit: "항공 약 3시간 40분 (인천 출발)", best: "10~3월",
      cost: { transport: 450000, lodging: 100000, food: 70000, activity: 45000 } },
    { name: "방콕", emoji: "🛺", country: "태국", themes: ["food", "city", "active"], nights: 3, hot: 88,
      blurb: "야시장·루프탑바·마사지까지 가성비 좋은 휴양+도시", transit: "항공 약 5시간 30분 (인천 출발)", best: "11~2월",
      cost: { transport: 500000, lodging: 65000, food: 45000, activity: 45000 } },
    { name: "치앙마이", emoji: "🐘", country: "태국", themes: ["healing", "nature", "food"], nights: 3, hot: 78,
      blurb: "고요한 사원과 산속 카페, 느린 휴양", transit: "항공 약 5시간 50분 (인천 출발)", best: "11~2월",
      cost: { transport: 480000, lodging: 55000, food: 40000, activity: 40000 } },
    { name: "다낭", emoji: "🏖️", country: "베트남", themes: ["healing", "food", "active"], nights: 3, hot: 90,
      blurb: "미케비치 리조트와 호이안 야경, 가성비 휴양", transit: "항공 약 4시간 30분 (인천 출발)", best: "2~8월",
      cost: { transport: 450000, lodging: 70000, food: 45000, activity: 50000 } },
    { name: "하노이", emoji: "🍲", country: "베트남", themes: ["food", "city", "nature"], nights: 2, hot: 79,
      blurb: "쌀국수 골목과 호안끼엠 호수, 야시장", transit: "항공 약 5시간 (인천 출발)", best: "10~4월",
      cost: { transport: 420000, lodging: 65000, food: 42000, activity: 40000 } },
    { name: "싱가포르", emoji: "🌴", country: "싱가포르", themes: ["city", "food", "active"], nights: 3, hot: 82,
      blurb: "마리나베이 야경과 호커센터, 깔끔한 도시 여행", transit: "항공 약 6시간 20분 (인천 출발)", best: "연중",
      cost: { transport: 550000, lodging: 120000, food: 75000, activity: 55000 } },
    { name: "세부·보라카이", emoji: "🐬", country: "기타", countryCustom: "필리핀", themes: ["healing", "active"], nights: 3, hot: 81,
      blurb: "섬 호핑과 스노클링, 리조트에서 느긴 휴양", transit: "항공 약 4시간 30분 (인천 출발)", best: "12~5월",
      cost: { transport: 480000, lodging: 90000, food: 50000, activity: 60000 } },
    { name: "발리", emoji: "🌺", country: "기타", countryCustom: "인도네시아", themes: ["healing", "nature", "active"], nights: 4, hot: 83,
      blurb: "민박 끄떼 · 라이스테라스 · 선셋 비치클럽", transit: "항공 약 7시간 (인천 출발)", best: "4~10월",
      cost: { transport: 700000, lodging: 80000, food: 50000, activity: 60000 } },
    { name: "괌·사이판", emoji: "🏝️", country: "미국", themes: ["healing", "active"], nights: 3, hot: 76,
      blurb: "맑은 바다와 면세 쇼핑, 아이·어른 다 편한 휴양지", transit: "항공 약 4시간 20분 (인천 출발)", best: "12~5월",
      cost: { transport: 600000, lodging: 130000, food: 80000, activity: 60000 } },
    { name: "파리", emoji: "🗼", country: "유럽 (솅겐)", themes: ["city", "night", "food"], nights: 4, hot: 86,
      blurb: "미술관·골목 카페·센강 야경의 도시 미학", transit: "항공 약 14시간 (인천 출발)", best: "5~6월 · 9~10월",
      cost: { transport: 950000, lodging: 120000, food: 90000, activity: 70000 } },
    { name: "바르셀로나", emoji: "🏛️", country: "유럽 (솅겐)", themes: ["city", "night", "healing"], nights: 4, hot: 79,
      blurb: "가우디 건축과 지중해 해변, 타파스 골목", transit: "항공 약 15시간 (인천 출발)", best: "5~6월 · 9월",
      cost: { transport: 900000, lodging: 110000, food: 85000, activity: 70000 } },
    { name: "뉴욕", emoji: "🏙️", country: "미국", themes: ["city", "food", "night"], nights: 4, hot: 77,
      blurb: "뮤지컬·스카이라인·브런치까지 도시 여행의 정석", transit: "항공 약 14시간 (인천 출발)", best: "4~6월 · 9~11월",
      cost: { transport: 1100000, lodging: 150000, food: 95000, activity: 80000 } }
  ]
};

export let roulRegion = "domestic";
export let roulThemes = [];   // 취향 복수 선택
export let roulPeople = 2;    // 인원수 (1 / 2 / 3~4 / 5+)
export let roulNights = null; // 일정 길이 override (null = 추천대로)
export let roulParty = null;  // 여행 동행 유형 (couple/friends/parents/honeymoon/solo/family)
export let roulMount = "nts";   // 룰렛 블록이 지금 어느 설정 모달에 붙어 있는지 (nts = 국내, os = 해외)
export let roulOpen = false;
export let roulSpinning = false;
export let roulResults = [];

export const ROULETTE_PARTIES = [
  { key: "couple", label: "커플여행", emoji: "💑", themes: ["night", "healing", "food"] },
  { key: "friends", label: "친구들과 함께", emoji: "👯", themes: ["active", "night", "city", "food"] },
  { key: "parents", label: "효도여행", emoji: "🧓", themes: ["nature", "healing", "food"] },
  { key: "honeymoon", label: "신혼여행", emoji: "💍", themes: ["healing", "night", "city"] },
  { key: "solo", label: "혼자여행", emoji: "🎒", themes: ["food", "city", "nature"] },
  { key: "family", label: "가족여행", emoji: "👨‍👩‍👧", themes: ["nature", "active", "food"] }
];

export function roulPartyMeta(key) { return ROULETTE_PARTIES.find(p => p.key === key) || null; }

// 동행 유형과 여행지 취향이 몇 개 겹치는지 (0~3)
export function roulettePartyFit(d, party) {
  const meta = roulPartyMeta(party);
  if (!meta) return 0;
  return meta.themes.filter(k => (d.themes || []).includes(k)).length;
}

// 선택한 일정 길이와 여행지의 기본 체류 박수가 얼마나 맞는지
export function rouletteLengthFit(d) {
  if (roulNights == null) return 0;
  const base = Math.max(1, Number(d.nights) || 1);
  const diff = Math.abs(Number(roulNights) - base);
  return diff === 0 ? 2 : diff === 1 ? 1 : -1;
}

export function roulThemeMeta(key) { return ROULETTE_THEMES.find(t => t.key === key) || null; }

// 취향은 한 개(문자열)도 여러 개(배열)도 받는다
export function rouletteThemeKeys(theme) {
  if (Array.isArray(theme)) return theme.filter(k => !!k);
  return theme ? [theme] : [];
}
export function rouletteMatchCount(d, theme) {
  return rouletteThemeKeys(theme).filter(k => (d.themes || []).includes(k)).length;
}

export function rouletteCost(d, opts = {}) {
  const nights = Math.max(0, opts.nights != null ? Number(opts.nights) : Math.max(1, Number(d.nights) || 1));
  const days = nights + 1;
  const people = Math.max(1, Number(opts.travelers) || 1);
  const soloAdj = opts.travelers != null && people === 1 ? 1.25 : 1; // 혼자면 1인실·1인 숙박 할증
  const c = d.cost || {};
  const parts = {
    transport: Number(c.transport) || 0,
    lodging: Math.round((Number(c.lodging) || 0) * nights * soloAdj),
    food: (Number(c.food) || 0) * days,
    activity: (Number(c.activity) || 0) * days
  };
  const total = parts.transport + parts.lodging + parts.food + parts.activity;
  return { parts, total, nights, days, travelers: people, groupTotal: total * people };
}

export function rouletteFit(d, theme) {
  const keys = rouletteThemeKeys(theme);
  if (!keys.length) return Math.min(96, 74 + Math.round((d.hot || 50) / 5));
  let best = 0;
  keys.forEach(k => {
    const i = (d.themes || []).indexOf(k);
    const v = i === 0 ? 96 : i === 1 ? 88 : i === 2 ? 79 : 0;
    if (v > best) best = v;
  });
  const matched = rouletteMatchCount(d, keys);
  if (!matched) return 66;
  // 겹치는 취향이 많을수록 적합도가 올라간다
  return Math.min(99, best + (matched - 1) * 3);
}

export function renderRouletteSettings() {
  const people = document.getElementById("roul-people");
  if (people) people.value = String(roulPeople);
  const len = document.getElementById("roul-length");
  if (len) len.value = roulNights == null ? "auto" : String(roulNights);
  const host = document.getElementById("roul-party-chips");
  if (host) {
    host.innerHTML = ROULETTE_PARTIES.map(p => {
      const on = roulParty === p.key;
      return `<button type="button" class="roul-party ${on ? "active" : ""}" aria-pressed="${on ? "true" : "false"}" onclick="setRouletteParty('${p.key}')">${on ? "✓ " : ""}${p.emoji} ${p.label}</button>`;
    }).join("");
  }
}

export function setRoulettePeople(v) {
  roulPeople = Math.max(1, Number(v) || 2);
  renderRouletteSettings();
  if (roulResults.length) renderRouletteResults(roulResults, roulThemes, true);
}

export function setRouletteLength(v) {
  roulNights = v === "auto" || v === "" ? null : Math.max(0, Number(v) || 0);
  renderRouletteSettings();
  if (roulResults.length) renderRouletteResults(roulResults, roulThemes, true);
}

export function setRouletteParty(key) {
  roulParty = roulParty === key ? null : key;   // 한 번 더 누르면 선택 해제
  renderRouletteSettings();
  if (roulResults.length) {
    // 동행 유형에 맞춰 순위를 다시 정한다
    const pool = (ROULETTE_SPOTS[roulRegion] || []).filter(d => roulResults.some(x => x.name === d.name));
    roulResults = [...roulResults].sort((a, b) =>
      roulettePartyFit(b, roulParty) - roulettePartyFit(a, roulParty) ||
      rouletteMatchCount(b, roulThemes) - rouletteMatchCount(a, roulThemes) ||
      rouletteFit(b, roulThemes) - rouletteFit(a, roulThemes)
    );
    renderRouletteResults(roulResults, roulThemes, true);
  }
}

export function renderRouletteThemes() {
  const host = document.getElementById("roul-theme-chips");
  if (!host) return;
  const picked = roulThemes.slice();
  host.innerHTML = ROULETTE_THEMES.map(t => {
    const on = picked.includes(t.key);
    return `<button type="button" class="roul-theme ${on ? "active" : ""}" aria-pressed="${on ? "true" : "false"}" onclick="setRouletteTheme('${t.key}')">${on ? "✓ " : ""}${t.emoji} ${t.label}</button>`;
  }).join("");
  const clear = document.getElementById("roul-theme-clear");
  if (clear) clear.style.display = picked.length ? "inline-flex" : "none";
  const cnt = document.getElementById("roul-theme-count");
  if (cnt) cnt.textContent = picked.length ? `${picked.length}개 선택` : "";
}

export function renderRouletteRegion() {
  document.querySelectorAll("#roul-region-seg .roul-seg-btn").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-region") === roulRegion);
  });
  const host = document.getElementById("roul-theme-chips");
  if (host) host.setAttribute("data-region", roulRegion);
}

export function renderRouletteUI() {
  renderRouletteRegion();
  renderRouletteSettings();
  renderRouletteThemes();
  if (roulResults.length) renderRouletteResults(roulResults, roulThemes, true);
}

// 룰렛 블록을 국내/해외 설정 모달의 빈자리로 옮겨 붙인다 (id가 겹치지 않게 한 벌만 쓴다)
export function mountRouletteBlock(target) {
  roulMount = target === "overseas" ? "os" : "nts";
  const block = document.getElementById("roul-block");
  const slot = document.getElementById(roulMount === "os" ? "os-roul-slot" : "nts-roul-slot");
  if (block && slot && block.parentElement !== slot) slot.appendChild(block);
  if (block) block.style.display = "";
  return roulMount;
}

// 설정 모달을 열 때마다: 직전에 고른 국내/해외를 그대로 반영해 접힌 상태로 시작
export function prepareRouletteForSetup(target) {
  mountRouletteBlock(target);
  roulRegion = roulMount === "os" ? "overseas" : "domestic";
  roulThemes = [];
  roulPeople = 2;
  roulNights = null;
  roulParty = null;
  roulResults = [];
  roulSpinning = false;
  const host = document.getElementById("roul-results");
  if (host) host.innerHTML = "";
  const stage = document.getElementById("roul-stage");
  if (stage) stage.classList.remove("on");
  const slot = document.getElementById("roul-slot");
  if (slot) slot.innerHTML = `룰렛을 돌려 보세요<small id="roul-slot-sub">${roulRegion === "overseas" ? "해외" : "국내"} · 취향 선택은 자유</small>`;
  const note = document.getElementById("roul-fill-note");
  if (note) { note.style.display = "none"; note.innerHTML = ""; }
  const btn = document.getElementById("roul-spin-btn");
  if (btn) { btn.disabled = false; btn.textContent = roulRegion === "overseas" ? "🎰 해외 룰렛 돌리기" : "🎰 국내 룰렛 돌리기"; }
  toggleRouletteBox(false);
  renderRouletteUI();
}

export function toggleRouletteBox(force) {
  roulOpen = typeof force === "boolean" ? force : !roulOpen;
  const body = document.getElementById("roul-body");
  if (body) body.style.display = roulOpen ? "" : "none";
  const tbtn = document.getElementById("roul-toggle-btn");
  if (tbtn) tbtn.setAttribute("aria-expanded", roulOpen ? "true" : "false");
  const ic = document.getElementById("roul-toggle-ic");
  if (ic) ic.textContent = roulOpen ? "접기 ▴" : "펼치기 ▾";
  const block = document.getElementById("roul-block");
  if (block) block.classList.toggle("open", roulOpen);
  if (roulOpen) renderRouletteUI();
}

export function setRouletteRegion(region) {
  roulRegion = region === "overseas" ? "overseas" : "domestic";
  roulResults = [];
  const host = document.getElementById("roul-results");
  if (host) host.innerHTML = "";
  const stage = document.getElementById("roul-stage");
  if (stage) stage.classList.remove("on");
  const btn = document.getElementById("roul-spin-btn");
  if (btn) btn.textContent = roulRegion === "overseas" ? "🎰 해외 룰렛 돌리기" : "🎰 국내 룰렛 돌리기";
  renderRouletteRegion();
}

export function setRouletteTheme(key) {
  const i = roulThemes.indexOf(key);
  if (i >= 0) roulThemes.splice(i, 1);
  else roulThemes.push(key);
  renderRouletteThemes();
}

export function clearRouletteThemes() {
  roulThemes = [];
  renderRouletteThemes();
}

// 가중치 뽑기: 선택한 취향과 겹치는 취향이 많을수록 잘 나오도록 점수² 가중치로 3곳 추첨
export function pickRouletteTop3(pool, theme, party) {
  const keys = rouletteThemeKeys(theme);
  const scoreOf = (d) => {
    if (!keys.length && !party && roulNights == null) return 5;
    let s = 0;
    keys.forEach(k => {
      const i = (d.themes || []).indexOf(k);
      s += i === 0 ? 10 : i === 1 ? 6 : i === 2 ? 3 : 0;
    });
    s += roulettePartyFit(d, party) * 2.2;   // 동행 유형과 겹치는 취향 가점
    s += rouletteLengthFit(d) * 1.4;          // 고른 일정 길이와 잘 맞는 여행지 가점
    return s; // 여러 취향과 겹칠수록 커진다
  };
  const bag = pool.map(d => {
    const s = scoreOf(d);
    const w = (keys.length || party) && s === 0 ? 0.3 : s * s * (0.6 + (Number(d.hot) || 50) / 100);
    return { d, w };
  });
  const picked = [];
  const left = bag.slice();
  while (picked.length < Math.min(3, left.length)) {
    const totalW = left.reduce((s, x) => s + x.w, 0);
    let r = Math.random() * totalW;
    let idx = 0;
    for (let i = 0; i < left.length; i++) { r -= left[i].w; if (r <= 0) { idx = i; break; } idx = i; }
    picked.push(left.splice(idx, 1)[0].d);
  }
  // 뽑힌 3곳의 순위: 동행 유형 적합도 → 겹치는 취향 개수 → 적합도 → 인기 순
  return picked.sort((a, b) =>
    (party ? roulettePartyFit(b, party) - roulettePartyFit(a, party) : 0) ||
    rouletteMatchCount(b, keys) - rouletteMatchCount(a, keys) ||
    rouletteFit(b, keys) - rouletteFit(a, keys) ||
    (b.hot || 0) - (a.hot || 0)
  ).slice(0, 3);
}

export function spinRoulette() {
  if (roulSpinning) return;
  const pool = (ROULETTE_SPOTS[roulRegion] || []).slice();
  if (!pool.length) return;
  const keys = roulThemes.slice();
  let cand = keys.length ? pool.filter(d => keys.some(k => (d.themes || []).includes(k))) : pool;
  if (!cand.length) cand = pool;
  const label = keys.length
    ? keys.map(k => { const m = roulThemeMeta(k); return m ? m.emoji + " " + m.label : ""; }).filter(Boolean).join(" · ")
    : "랜덤 취향";
  roulSpinning = true;
  const btn = document.getElementById("roul-spin-btn");
  if (btn) { btn.disabled = true; btn.textContent = "🎰 룰렛 도는 중..."; }
  const stage = document.getElementById("roul-stage");
  const slot = document.getElementById("roul-slot");
  if (stage) stage.classList.add("on");
  if (slot) slot.classList.add("spinning");
  let tick = 0;
  const ticks = 18;
  const timer = setInterval(() => {
    tick++;
    const d = pool[Math.floor(Math.random() * pool.length)];
    if (slot) slot.innerHTML = `${d.emoji} ${d.name}<small>${label} 룰렛 도는 중...</small>`;
    if (tick < ticks) return;
    clearInterval(timer);
    roulResults = pickRouletteTop3(cand, keys, roulParty);
    if (slot) {
      slot.classList.remove("spinning");
      const top = roulResults[0];
      slot.innerHTML = top ? `<b>${top.emoji} ${top.name}</b>이(가) 1순위!<small>${roulRegion === "overseas" ? "해외" : "국내"} · ${label} · Top 3 도착</small>` : "결과 없음";
    }
    renderRouletteResults(roulResults, keys);
    roulSpinning = false;
    if (btn) { btn.disabled = false; btn.textContent = roulRegion === "overseas" ? "🎰 해외 룰렛 다시 돌리기" : "🎰 국내 룰렛 다시 돌리기"; }
  }, 80);
}

export function renderRouletteResults(picks, theme, keepQuiet = false) {
  const host = document.getElementById("roul-results");
  if (!host) return;
  if (!picks || !picks.length) { host.innerHTML = ""; return; }
  const rank = ["🥇", "🥈", "🥉"];
  const keys = rouletteThemeKeys(theme);
  const people = Math.max(1, Number(roulPeople) || 2);
  const partyMeta = roulPartyMeta(roulParty);
  host.innerHTML = picks.map((d, i) => {
    const { parts, total, nights, days, groupTotal } = rouletteCost(d, { nights: roulNights, travelers: people });
    const lengthTxt = nights === 0 ? "당일치기" : `${nights}박 ${days}일`;
    const fit = rouletteFit(d, theme);
    const matched = rouletteMatchCount(d, keys);
    const pFit = roulettePartyFit(d, roulParty);
    const regionLabel = d.country ? `해외 · ${d.country === "기타" ? (d.countryCustom || "해외") : d.country}` : "국내";
    const tags = (d.themes || []).slice(0, 3).map(k => {
      const t = roulThemeMeta(k);
      if (!t) return "";
      return `<span class="roul-tag${keys.includes(k) ? " fit" : ""}">${t.emoji} ${t.label}</span>`;
    }).join("");
    const fitTag = keys.length
      ? `<span class="roul-tag fit">취향 적합 ${fit}%${keys.length > 1 ? ` · ${matched}/${keys.length} 겹침` : ""}</span>`
      : `<span class="roul-tag fit">인기 지수 ${fit}%</span>`;
    const partyTag = partyMeta
      ? `<span class="roul-tag${pFit ? " fit" : ""}">${partyMeta.emoji} ${partyMeta.label}${pFit ? ` 적합 ${pFit}/${partyMeta.themes.length}` : " · 아쉬움"}</span>`
      : "";
    return `
          <div class="roul-card ${i === 0 ? "top1" : ""}">
            <div class="roul-card-head">
              <div class="roul-rank">${rank[i] || "•"}</div>
              <div style="flex:1;min-width:0;">
                <div class="roul-name">${d.emoji} ${d.name}</div>
                <div class="roul-meta">${regionLabel} · ${lengthTxt} · ${people}명</div>
              </div>
            </div>
            <div class="roul-tags">${fitTag}${partyTag}${tags}</div>
            <div class="roul-blurb">${d.blurb}</div>
            <div class="roul-cost-box">
              <div class="roul-cost-top"><span>1인 예상 경비 · ${lengthTxt}</span><b>${fmt(total)}</b></div>
              <div class="roul-cost-parts">
                <div>교통<b>${fmt(parts.transport)}</b></div>
                <div>숙박<b>${fmt(parts.lodging)}</b></div>
                <div>식비<b>${fmt(parts.food)}</b></div>
                <div>입장·체험<b>${fmt(parts.activity)}</b></div>
              </div>
              <div class="roul-cost-total">👥 ${people}명 합계 <b style="color:var(--ocean-dark);">${fmt(groupTotal)}</b>${people === 1 ? " · 1인 숙박 할증 포함" : ""}</div>
            </div>
            <div class="roul-meta" style="margin-top:8px;">🚉 ${d.transit}<br>🗓️ ${d.best}</div>
            <div class="roul-do">
              <button class="btn btn-primary btn-sm" onclick="fillTripSetupFromRoulette('${d.country ? "overseas" : "domestic"}','${String(d.name).replace(/'/g, "\\'")}')">🎯 이 여행지로 채우기</button>
              <a class="btn btn-soft btn-sm" style="text-decoration:none;" href="${escapeAttr(d.country ? googleMapSearchUrl(d.name) : kakaoMapSearchUrl(d.name))}" target="_blank" rel="noopener">${d.country ? "🗺️ 구글 지도" : "🗺️ 카카오맵"}</a>
            </div>
          </div>`;
  }).join("") + `<div class="roul-note">※ ${people}명 기준 · 숙박은 2인 1실 1박 평균가로 계산했어요. 선택한 일정 길이·계절·예매 시점에 따라 달라져요.</div>`;
}

// 뽑힌 여행지 → 새 여행 개설 화면에 미리 채워 둔다 (최종 개설은 사용자가 버튼으로)
// 추천 여행지 → 설정 모달 입력 칸에 채운다 (모달은 닫지 않는다)
export function rouletteTripPlan(d) {
  const nights = roulNights != null ? Math.max(0, Number(roulNights) || 0) : Math.max(1, Number(d.nights) || 1);
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  base.setDate(base.getDate() + 21);
  while (base.getDay() !== 6) base.setDate(base.getDate() + 1);
  const end = new Date(base.getFullYear(), base.getMonth(), base.getDate() + nights);
  return {
    nights,
    days: nights + 1,
    travelers: Math.max(1, Number(roulPeople) || 2),
    startStr: toLocalIso(base),
    endStr: toLocalIso(end),
    title: `${d.name} ${nights === 0 ? "당일치기" : `${nights}박 ${nights + 1}일`}`
  };
}

export function flashSetupFields(ids) {
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("setup-filled");
    void el.offsetWidth;
    el.classList.add("setup-filled");
    setTimeout(() => el.classList.remove("setup-filled"), 1700);
  });
}

export function fillTripSetupFromRoulette(region, name) {
  const r = region === "overseas" ? "overseas" : "domestic";
  const d = (ROULETTE_SPOTS[r] || []).find(x => x.name === name);
  if (!d) return;
  const plan = rouletteTripPlan(d);
  const switched = roulMount !== (r === "overseas" ? "os" : "nts");
  try {
    if (r === "overseas") {
      if (switched) {
        document.getElementById("new-trip-setup-modal").classList.remove("open");
        openOverseasSetupModal();
      }
      if (typeof selectOverseasCountry === "function") selectOverseasCountry(d.country || "기타");
      const custom = document.getElementById("os-country-custom");
      if (custom) custom.value = d.country === "기타" ? (d.countryCustom || "") : "";
      if (custom && d.country === "기타") custom.dispatchEvent(new Event("input", { bubbles: true }));
      document.getElementById("os-title").value = plan.title;
      document.getElementById("os-start").value = plan.startStr;
      document.getElementById("os-end").value = plan.endStr;
      const osTrav = document.getElementById("os-travelers");
      if (osTrav) osTrav.value = String(plan.travelers);
      const om = document.getElementById("os-out-mode"), im = document.getElementById("os-in-mode");
      if (om) om.value = "비행기";
      if (im) im.value = "비행기";
      try { renderOverseasPreview(); } catch (e) {}
      flashSetupFields(["os-title", "os-start", "os-end"]);
    } else {
      if (switched) {
        document.getElementById("overseas-setup-modal").classList.remove("open");
        openNewTripSetupModal(false);
      }
      document.getElementById("nts-title").value = plan.title;
      document.getElementById("nts-dest").value = d.name;
      document.getElementById("nts-start").value = plan.startStr;
      document.getElementById("nts-end").value = plan.endStr;
      const ntsTrav = document.getElementById("nts-travelers");
      if (ntsTrav) ntsTrav.value = String(plan.travelers);
      const om = document.getElementById("nts-out-mode"), im = document.getElementById("nts-in-mode");
      if (om) om.value = d.mode || "기차";
      if (im) im.value = d.mode || "기차";
      flashSetupFields(["nts-title", "nts-dest", "nts-start", "nts-end"]);
    }
  } catch (e) { console.warn("roulette trip prefetch", e); }
  // 같은 모달에서 채웠으면 결과를 그대로 두고, 모달을 옮겼으면 룰렛은 접어 둔다
  if (switched) toggleRouletteBox(false);
  else toggleRouletteBox(true);
  const note = document.getElementById("roul-fill-note");
  if (note) {
    note.style.display = "flex";
    note.innerHTML = `<span>✅</span><span><b>${d.emoji} ${d.name}</b> 추천 ${plan.nights === 0 ? "당일치기" : `${plan.nights}박 ${plan.days}일`} · ${plan.travelers}명으로 아래 칸을 채웠어요. 날짜·인원은 자유롭게 고쳐서 바로 시작하면 돼요.${switched ? " (해외 설정 칸으로 옮겨 채웠어요)" : ""}</span>`;
  }
  const anchor = document.getElementById(r === "overseas" ? "os-title" : "nts-title");
  try { anchor?.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
}

// 예전 이름 호환
export function startTripFromRoulette(region, name) { fillTripSetupFromRoulette(region, name); }

export const KNOWN_SPOT_META = {
  "이재모피자": { closed: "일", lat: 35.1558, lng: 129.0628, cat: "음식점", cost: 32000, stay: "체류 70분", desc: "전포점 추천 (일요일 전 지점 휴무 회피)" },
  "이가네": { closed: "일", lat: 35.0998, lng: 129.0273, cat: "음식점", cost: 12000, stay: "체류 35분", desc: "부평깡통시장 떡볶이 (일요일 휴무 회피)" },
  "다리집": { closed: "", lat: 35.1436, lng: 129.1103, cat: "음식점", cost: 18000, stay: "체류 45분", desc: "남천동 떡볶이·오징어튀김" },
  "본전돼지국밥": { closed: "", lat: 35.1165, lng: 129.0432, cat: "음식점", cost: 22000, stay: "체류 45분", desc: "부산역 인근 돼지국밥" },
  "광안리": { closed: "", lat: 35.1532, lng: 129.1187, cat: "관광", cost: 0, stay: "체류 60분", desc: "광안대교 정면 해변 산책" },
  "스카이캡슐": { closed: "", lat: 35.1617, lng: 129.1912, cat: "관광", cost: 35000, stay: "체류 40분", booking: "예약 권장", desc: "해운대 블루라인파크" },
  "흰여울": { closed: "", lat: 35.0789, lng: 129.0445, cat: "관광", cost: 0, stay: "체류 70분", desc: "영도 바다 절벽 산책로" },
  "해동용궁사": { closed: "", lat: 35.1884, lng: 129.2233, cat: "관광", cost: 0, stay: "체류 60분", desc: "기장 바다 절벽 사찰" },
  "동화가든": { closed: "수", lat: 37.7911, lng: 128.9144, cat: "음식점", cost: 24000, stay: "체류 50분", desc: "초당순두부마을 (수요일 휴무 회피)" },
  "경복궁": { closed: "화", lat: 37.5796, lng: 126.9770, cat: "관광", cost: 6000, stay: "체류 80분", desc: "매주 화요일 정기 휴궁 자동 회피" },
  "창덕궁": { closed: "월", lat: 37.5794, lng: 126.9910, cat: "관광", cost: 6000, stay: "체류 80분", desc: "매주 월요일 정기 휴궁 자동 회피" },
  "국립중앙박물관": { closed: "", lat: 37.5240, lng: 126.9804, cat: "관광", cost: 0, stay: "체류 90분", desc: "상설전시 무료 관람" },
  "국립현대미술관": { closed: "", lat: 37.5786, lng: 126.9804, cat: "관광", cost: 4000, stay: "체류 80분", desc: "전시 관람" },
  "자매국수": { closed: "", lat: 33.4985, lng: 126.5269, cat: "음식점", cost: 20000, stay: "체류 45분", desc: "제주 고기국수" }
};