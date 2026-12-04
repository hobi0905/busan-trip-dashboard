// @module src/services/places.js
// 장소 검색 순위·주소 변환·저장 거점·숙소 좌표/역 조회
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { GENERIC_PLACE_WORDS, KR_KIND_ICON, KR_KIND_RANK, KR_PLACES, PLACE_KINDS } from "../config/constants.js";
import { kakaoCategorySearch, kakaoDocToPlace } from "./kakaoMap.js";
import { closeAllPlaceAutocomplete, renderSavedPlaceChips, setPlaceInputValueQuiet, showPlacePickHint } from "../ui/placeAutocomplete.js";
import { calcDistKm } from "../utils/geo.js";
import { placeEditMode } from "../ui/placeModal.js";
import { setRouteEndpointCoord } from "./transitProxy.js";
import { isDomesticTripSafe, kakaoMapsApi } from "./mapEngine.js";
import { findItemCoordsByName, geocodeByName, stationDisplayName } from "../ui/hotelSchedule.js";
import { renderPlacesList } from "../ui/placesModal.js";



export function normPlaceQuery(s) {
  return String(s || "").toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[()（）·.,'"’\-_/]/g, "");
}

export function krKindRank(kind) { return KR_KIND_RANK[kind] || KR_KIND_RANK.etc; }
export function krKindIcon(kind) { return KR_KIND_ICON[kind] || KR_KIND_ICON.etc; }

export function krPlaceScore(p, nq) {
  const n = normPlaceQuery(p.n);
  const alias = (p.a || []).map(normPlaceQuery);
  let s = 0;
  if (n === nq) s = 130;
  else if (n.startsWith(nq)) s = 108;
  else if (nq.startsWith(n) && n.length >= 2) s = 100;
  else if (n.includes(nq)) s = 84;
  else if (alias.some(a => a === nq)) s = 120;
  else if (alias.some(a => a.startsWith(nq) || (nq.startsWith(a) && a.length >= 2))) s = 92;
  else if (alias.some(a => a.includes(nq))) s = 74;
  else return 0;
  s += krKindRank(p.k) * 0.7;
  s -= Math.min(8, Math.max(0, n.length - nq.length) * 0.45);
  return s;
}

// 내장 DB 우선 매칭 — '명동역'을 치면 '명동역 (4호선)'이 최상단
export function krGazetteerSearch(q, limit = 6) {
  const raw = String(q || "").trim();
  const nq = normPlaceQuery(raw);
  if (!nq) return [];
  const tokens = raw.split(/\s+/).map(normPlaceQuery).filter(Boolean);
  let rows = KR_PLACES.map(p => ({ p, s: krPlaceScore(p, nq) })).filter(x => x.s > 0);
  // '부산 해운대'처럼 띄어 쓴 검색은 모든 토큰이 이름·별칭·지역·설명에 있어야 한다
  // (그래야 '롯데호텔 서울'에 엉뚱한 서울역들이 섞이지 않는다)
  if (tokens.length > 1) {
    rows = rows.filter(({ p }) => tokens.every(t =>
      normPlaceQuery(p.n).includes(t) ||
      normPlaceQuery(p.c).includes(t) ||
      normPlaceQuery(p.s).includes(t) ||
      (p.a || []).some(a => normPlaceQuery(a).includes(t))
    ));
  }
  return rows.sort((a, b) => b.s - a.s || normPlaceQuery(a.p.n).length - normPlaceQuery(b.p.n).length)
    .slice(0, limit)
    .map(({ p }) => ({
      name: p.n, sub: [p.c, p.s].filter(Boolean).join(" · "), lat: p.lat, lng: p.lng,
      kind: p.k, city: p.c, source: "내장"
    }));
}

/* =====================================================================
   📍 사람이 읽는 위치 표기 — 좌표 숫자 대신 도로명 주소를 쓴다
   ===================================================================== */
// '37.5428, 126.9497' 같은 좌표 문자열인지
export function looksLikeCoordText(s) {
  return /^-?\d{1,3}\.\d{2,}\s*,\s*-?\d{1,3}\.\d{2,}$/.test(String(s || "").trim());
}
// 검색 결과에서 화면에 보여줄 주소만 뽑는다 (도로명 → 지번 → 동네 순, 좌표 문자열은 버림)
export function placeAddressText(p) {
  if (!p) return "";
  const direct = [p.roadAddress, p.road_address, p.sub, p.address, p.addr];
  for (const c of direct) {
    const v = String(c || "").trim();
    if (v && !looksLikeCoordText(v)) return v;
  }
  const dn = String(p.display_name || "").trim();
  if (dn) {
    const short = dn.split(",").map(x => x.trim()).filter(Boolean).slice(0, 3).join(", ");
    if (short && !looksLikeCoordText(short)) return short;
  }
  return "";
}
// '📍 위치 확인됨 · 서울 마포구 마포대로 109' / '📍 위치 확인됨'
export function placeLocationText(addr) {
  const a = String(addr || "").trim();
  return a && !looksLikeCoordText(a) ? `📍 위치 확인됨 · ${a}` : "📍 위치 확인됨";
}

// 좌표만 아는 곳의 도로명 주소를 역으로 찾는다 (카카오 → OSM 역지오코딩)
export const __addrByCoordCache = new Map();
export async function reverseAddressOf(lat, lng) {
  const la = Number(lat), ln = Number(lng);
  if (!isFinite(la) || !isFinite(ln)) return "";
  const key = `${la.toFixed(4)},${ln.toFixed(4)}`;
  if (__addrByCoordCache.has(key)) return __addrByCoordCache.get(key);
  let addr = "";
  const kakao = kakaoMapsApi();
  if (kakao && kakao.maps && kakao.maps.services && isDomesticTripSafe()) {
    addr = await new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; resolve(String(v || "").trim()); };
      const timer = setTimeout(() => finish(""), 5000);
      try {
        if (!__kakaoGeocoder) __kakaoGeocoder = new kakao.maps.services.Geocoder();
        __kakaoGeocoder.coord2Address(ln, la, (result, status) => {
          clearTimeout(timer);
          if (status !== kakao.maps.services.Status.OK || !Array.isArray(result) || !result.length) return finish("");
          const road = result[0].road_address && result[0].road_address.address_name;
          const lot = result[0].address && result[0].address.address_name;
          finish(road || lot || "");
        });
      } catch (e) { clearTimeout(timer); finish(""); }
    });
  }
  if (!addr) {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=ko&lat=${la}&lon=${ln}`);
      const j = await r.json();
      const ad = (j && j.address) || {};
      const parts = [ad.road || ad.pedestrian || ad.neighbourhood, ad.house_number, ad.city || ad.town || ad.village || ad.county, ad.state].filter(Boolean);
      addr = parts.length ? parts.join(" ") : placeAddressText({ display_name: j && j.display_name });
    } catch (e) { addr = ""; }
  }
  addr = String(addr || "").trim();
  if (looksLikeCoordText(addr)) addr = "";
  __addrByCoordCache.set(key, addr);
  return addr;
}

// 좌표만 저장된 거점에 도로명 주소를 채워 둔다 (화면에는 주소만 보인다)
export let __addrFillBusy = false;
export async function fillSavedPlaceAddresses() {
  if (__addrFillBusy) return;
  const need = ensureSavedPlaces().filter(p => p && !String(p.roadAddress || "").trim() && typeof p.lat === "number" && typeof p.lng === "number");
  if (!need.length) return;
  __addrFillBusy = true;
  try {
    for (const p of need) {
      const addr = await reverseAddressOf(p.lat, p.lng);
      if (!addr) continue;
      p.roadAddress = addr;
      try { renderPlacesList(); } catch (e) {}
    }
  } finally { __addrFillBusy = false; }
}

// 🚇 역까지 거리·도보 시간 문구
export function stationLine(st) {
  if (!st || !st.name) return "";
  const nm = stationDisplayName(st.name);
  if (!(typeof st.distM === "number") || st.approx || st.distM <= 0) return `🚇 기준역: ${nm}`;
  const m = Math.round(st.distM);
  const distTxt = m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${m}m`;
  const walkTxt = `도보 ${Math.max(1, Math.round(m / 67))}분`;
  return `🚇 가장 가까운 역: ${nm} (직선 약 ${distTxt} · ${walkTxt})`;
}

// 호텔 좌표 주변 지하철역 목록 (카카오 지하철역 카테고리 · 거리순)
// — 카카오를 못 쓸 때만 Overpass·위키백과로 넘어가고, 결과는 세션 내 재사용
export const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter"
];
export const stationCache = new Map();   // 'lat,lng,radius' → 역 목록

export async function nearbySubwayStations(lat, lng, radius = 3000, limit = 6) {
  if (typeof lat !== "number" || typeof lng !== "number") return [];
  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)},${radius}`;
  if (stationCache.has(cacheKey)) return stationCache.get(cacheKey).slice(0, limit);
  let list = [];
  // 🚇 카카오 지하철역(SW8) 카테고리 검색 — 실제 거리 순서 그대로 돌려준다
  //   (기존 OSM·위키백과 경로가 '공덕역' 대신 '마포역'을 앞세우던 문제를 여기서 해결)
  if (kakaoMapsApi() && isDomesticTripSafe()) {
    try { list = await nearbyStationsFromKakao(lat, lng, radius); } catch { list = []; }
  }
  if (!list.length) {
    // 카카오를 못 쓸 때만 Overpass(정밀)와 위키백과 지리검색(빠른 보조)을 함께 돌린다
    const pOsm = nearbyStationsFromOsm(lat, lng, radius).catch(() => []);
    const pWiki = nearbyStationsFromWiki(lat, lng, radius, 12).catch(() => []);
    const first = await Promise.race([
      pOsm.then(l => ({ from: "osm", l: l || [] })),
      pWiki.then(l => ({ from: "wiki", l: l || [] }))
    ]);
    if (first.l.length) list = first.l;
    else list = (first.from === "osm" ? await pWiki : await pOsm) || [];
  }
  if (list.length) stationCache.set(cacheKey, list);
  return list.slice(0, limit);
}

// 카카오 지하철역 카테고리 검색 — location 기준 DISTANCE 정렬이라 가장 가까운 역이 1번
export async function nearbyStationsFromKakao(lat, lng, radius = 3000) {
  const docs = await kakaoCategorySearch("SW8", {
    location: { lat, lng }, radius, sort: "distance", limit: 15
  });
  const seen = new Set();
  return docs.map(doc => {
    const p = kakaoDocToPlace(doc);
    if (!p) return null;
    // '공덕역 5호선'처럼 노선이 붙은 이름은 역 이름만 남긴다 (호선별 중복 제거)
    let name = String(p.name || "");
    // '공덕역 5호선' · '공덕역 경의중앙선'처럼 노선 이름이 붙은 역명은 역 이름만 남긴다
    for (let pass = 0; pass < 3; pass++) {
      const next = name
        .replace(/\s*\(?수도권?[0-9]+호선\)?\s*$/g, "")
        .replace(/\s*\(?[0-9]+호선\)?\s*$/g, "")
        .replace(/\s*\(?(경의중앙|경춘|수인분당|신분당|공항철도|경강|서해|동해|우이신설|김포골드라인|김포골드|인천[0-9]?호선|신안산)선?\)?\s*$/g, "")
        .trim();
      if (next === name) break;
      name = next;
    }
    if (!name) return null;
    const key = name.replace(/역$/, "").replace(/\s+/g, "");
    const distM = Number(doc.distance);
    return {
      name,
      lat: p.lat, lng: p.lng,
      distM: isFinite(distM) ? Math.round(distM) : Math.round(calcDistKm(lat, lng, p.lat, p.lng) * 1000),
      key,
      source: "카카오"
    };
  }).filter(Boolean).sort((a, b) => a.distM - b.distM)
    .filter(s => { if (seen.has(s.key)) return false; seen.add(s.key); return true; });
}

export async function nearbyStationsFromOsm(lat, lng, radius = 3000) {
  const q = `[out:json][timeout:6];(`
    + `node["railway"="station"]["station"="subway"](around:${radius},${lat},${lng});`
    + `node["railway"="station"]["subway"="yes"](around:${radius},${lat},${lng});`
    + `node["public_transport"="station"]["subway"="yes"](around:${radius},${lat},${lng});`
    + `node["railway"="halt"]["subway"="yes"](around:${radius},${lat},${lng});`
    + `);out center 80;`;
  for (const ep of OVERPASS_ENDPOINTS) {
    try {
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
      const r = await fetch(ep + "?data=" + encodeURIComponent(q), ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (!r.ok) continue;
      const data = await r.json();
      const seen = new Set();
      const list = (data.elements || []).map(el => ({
        name: el.tags?.["name:ko"] || el.tags?.name || "",
        lat: el.lat ?? el.center?.lat,
        lng: el.lon ?? el.center?.lon
      })).filter(s => {
        if (!s.name || typeof s.lat !== "number" || typeof s.lng !== "number") return false;
        const k = s.name.replace(/역$/, "").replace(/\s+/g, "");
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      }).map(s => ({ ...s, distM: Math.round(calcDistKm(lat, lng, s.lat, s.lng) * 1000) }))
        .sort((a, b) => a.distM - b.distM);
      if (list.length) return list;
    } catch { /* 다음 서버로 */ }
  }
  return [];
}

export async function nearestSubwayStation(lat, lng, radius = 3000) {
  const list = await nearbySubwayStations(lat, lng, radius, 1);
  return list.length ? list[0] : null;
}

// Overpass가 막혔을 때 쓰는 보조 경로 — 위키백과 지리검색으로 주변 ‘~역’ 문서 찾기
export async function nearbyStationsFromWiki(lat, lng, radius = 3000, limit = 6, lang = "ko") {
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}%7C${lng}&gsradius=${radius}&gslimit=50&gsnamespace=0&format=json&origin=*`;
    const r = await fetch(url);
    if (!r.ok) return [];
    const d = await r.json();
    const seen = new Set();
    const rows = (d?.query?.geosearch || [])
      .map(g => ({ title: String(g.title || "").trim(), lat: g.lat, lon: g.lon, dist: g.dist }))
      .filter(g => typeof g.lat === "number" && (lang === "ko" ? /역$/.test(g.title) : /역$|Station$|駅$|Halt$/i.test(g.title)))
      .filter(g => { if (seen.has(g.title)) return false; seen.add(g.title); return true; })
      .map(g => ({
        name: lang === "ko" ? g.title.replace(/\s*[（(].*?[)）]$/, "").replace(/역$/, "").trim() : g.title,
        lat: g.lat, lng: g.lon, distM: Math.round(Number(g.dist) || 0)
      }))
      .sort((a, b) => a.distM - b.distM);
    return rows.slice(0, limit);
  } catch { return []; }
}

export function placeKindMeta(key) {
  return PLACE_KINDS.find(k => k.key === key) || PLACE_KINDS[0];
}
export function ensureSavedPlaces() {
  if (!Array.isArray(state.savedPlaces)) state.savedPlaces = [];
  syncPlacesFromBookings();
  return state.savedPlaces;
}

// 🏨 '룸타입·인원' 같은 예약 정보가 장소명에 섞이면 지도 검색이 엉뚱해진다
//    → 검색·저장에 쓰기 전에 호텔 이름만 남긴다.
//    예: "롯데호텔 부산 · 디럭스 더블 · 2명" → "롯데호텔 부산"
//        "파라다이스 호텔 부산 (스탠다드 트윈 / 2인)" → "파라다이스 호텔 부산"
export function isPlaceMetaText(s) {
  const t = String(s || "").trim();
  if (!t) return true;
  return /(?:\d+\s*(?:인|명|박|실)\s*(?:예약|기준)?|객실|룸\s*타입|트윈|더블|스위트|스탠다드|디럭스|이그제큐티브|패밀리룸|킹|퀸|조식|체크\s*인|체크\s*아웃|오션뷰|시티뷰|마운틴뷰|뷰|room|guest|twin|double|suite|king|queen|breakfast|check-?in|check-?out|view)/i.test(t);
}
export function cleanPlaceName(raw) {
  let s = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
  if (!s) return "";
  let prev = null;
  let guard = 0;
  while (s && s !== prev && guard++ < 8) {
    prev = s;
    // 꼬리 괄호 — (스탠다드 트윈 · 2인) · [2명] · (객실 2)
    s = s.replace(/\s*[(\[{]\s*([^()\[\]{}]*)[)\]}]$/, (m, inner) => (isPlaceMetaText(inner) ? "" : m)).trim();
    // 꼬리 '·' 구분 항목 — '· 디럭스 더블' · '· 2명 예약'
    s = s.replace(/\s*[·•|,/]\s*([^·•|,/]+)$/, (m, inner) => (isPlaceMetaText(inner) ? "" : m)).trim();
    // 구분자 없이 붙은 인원·박수 — '호텔 2인'
    s = s.replace(/\s+\d+\s*(?:인|명|박|실)$/, "").trim();
    // 이름 뒤에 붙은 꼬리 단어
    s = s.replace(/\s+(?:객실|숙박|조식\s*포함|조식포함)$/, "").trim();
  }
  return s.replace(/\s{2,}/g, " ").trim();
}

// 🏨🚆 예약 내역의 호텔·출발/도착 역·공항을 자주 쓰는 거점에 자동 반영 (중복 없이 갱신·삭제)
export function normalizePlaceKey(s) {
  return String(s || "").replace(/\s+/g, " ").replace(/[()\[\]{}·,]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

export function syncPlacesFromBookings() {
  if (!Array.isArray(state.savedPlaces)) state.savedPlaces = [];
  const bookings = Array.isArray(state.bookings) ? state.bookings : [];
  const wanted = [];
  bookings.forEach(b => {
    if (!b) return;
    if (b.type === "hotel" && b.name) {
      // 🏨 장소명·주소에는 호텔 이름만 — '객실·인원'은 따로 보관하고 검색어에 넣지 않는다
      const hotelName = cleanPlaceName(b.name) || String(b.name).trim();
      const rec = { kind: "hotel", label: hotelName, address: hotelName, room: String(b.room || "").trim() };
      const hotelAddr = String(b.addr || "").trim();
      if (hotelAddr && !looksLikeCoordText(hotelAddr)) rec.roadAddress = hotelAddr;
      if (typeof b.lat === "number" && typeof b.lng === "number") { rec.lat = b.lat; rec.lng = b.lng; }
      // 📅 일정 자동 반영으로 찾아 둔 숙소 위치도 그대로 쓴다 (좌표가 b.lat에 없을 때)
      else if (b.schedule && typeof b.schedule.lat === "number" && typeof b.schedule.lng === "number") { rec.lat = b.schedule.lat; rec.lng = b.schedule.lng; }
      wanted.push(rec);
    } else if (b.type === "transit") {
      const isAir = /항공|비행|air|plane/i.test([b.mode, b.name].filter(Boolean).join(" "));
      const kind = isAir ? "airport" : "station";
      [b.from, b.to].forEach(v => {
        const nm = String(v || "").trim();
        if (nm) wanted.push({ kind, label: nm, address: nm });
      });
    }
  });
  const seen = {};
  const uniq = wanted.filter(w => {
    const key = `${w.kind}|${normalizePlaceKey(w.label)}`;
    if (seen[key]) return false;
    seen[key] = true;
    return true;
  }).map(w => ({ ...w, key: `${w.kind}|${normalizePlaceKey(w.label)}` }));

  // 예약에서 사라진 자동 거점은 같이 정리
  state.savedPlaces = state.savedPlaces.filter(p => !p.auto || uniq.some(u => u.key === p.key));
  uniq.forEach(u => {
    const cur = state.savedPlaces.find(p => p.auto && p.key === u.key);
    if (cur) {
      cur.kind = u.kind;
      cur.label = u.label;
      cur.address = u.address;
      if (u.roadAddress) cur.roadAddress = u.roadAddress;
      if (u.room) cur.room = u.room; else delete cur.room;
      // 예약에 좌표가 있으면 거점에도 실어 두어야 지도 검색 없이 바로 핀이 찍힌다
      if (typeof u.lat === "number" && typeof u.lng === "number") { cur.lat = u.lat; cur.lng = u.lng; }
    } else if (!state.savedPlaces.some(p => !p.auto && p.kind === u.kind && normalizePlaceKey(p.label) === normalizePlaceKey(u.label))) {
      // 같은 곳을 직접 등록해 둔 경우는 그대로 두고 중복으로 추가하지 않는다
      const auto = {
        id: "pl-auto-" + u.key.replace(/[^a-z0-9가-힣]/gi, "").slice(0, 20),
        auto: true, key: u.key, kind: u.kind, label: u.label, address: u.address
      };
      if (u.roadAddress) auto.roadAddress = u.roadAddress;
      if (u.room) auto.room = u.room;
      if (typeof u.lat === "number" && typeof u.lng === "number") { auto.lat = u.lat; auto.lng = u.lng; }
      state.savedPlaces.push(auto);
    }
  });
}
export function defaultHomeCity() {
  return String(state.meta?.homeCity || "인천");
}
export function chipsTargetFor(boxId) {
  if (boxId === "pm-saved-single") return "pm-place";
  const m = String(boxId || "").match(/^(pm|tr|bk)-saved-(from|to)$/);
  return m ? `${m[1]}-${m[2]}` : "";
}
export function targetBoxFor(target) {
  if (target === "pm-place") return "pm-saved-single";
  const m = String(target || "").match(/^(pm|tr|bk)-(from|to)$/);
  return m ? `${m[1]}-saved-${m[2]}` : "";
}

// 거점에 함께 저장된 도로명 주소 (좌표 문자열·이름과 같은 값은 버림)
export function savedPlaceAddressText(p) {
  if (!p) return "";
  const nmKey = normalizePlaceKey(cleanPlaceName(p.label) || p.label || p.address || "");
  for (const c of [p.roadAddress, p.address, p.label]) {
    const v = String(c || "").trim();
    if (!v || looksLikeCoordText(v)) continue;
    if (normalizePlaceKey(v) === nmKey) continue;
    return v;
  }
  return "";
}
export function isGenericPlaceQuery(q) {
  const key = normalizePlaceKey(q);
  if (!key) return true;
  return GENERIC_PLACE_WORDS.has(key);
}

// 좌표가 없는 거점도 주소·이름·같은 이름의 일정으로 조용히 위치를 찾아 둔다
export async function resolveSavedPlaceCoords(pl) {
  if (!pl) return null;
  if (typeof pl.lat === "number" && typeof pl.lng === "number" && isFinite(pl.lat) && isFinite(pl.lng)) {
    return { lat: pl.lat, lng: pl.lng, address: savedPlaceAddressText(pl) };
  }
  const nm = cleanPlaceName(pl.label) || String(pl.label || "").trim();
  const fromItem = nm ? findItemCoordsByName(nm) : null;
  if (fromItem && typeof fromItem.lat === "number") {
    return { lat: fromItem.lat, lng: fromItem.lng, address: String(fromItem.address || "") };
  }
  // 지오코딩은 실제 주소(도로명·지번)로만 — '집' 같은 이름만으로는 찾지 않는다
  const queries = [];
  [pl.roadAddress, pl.address].forEach(v => {
    const q = String(v || "").trim();
    if (!q || looksLikeCoordText(q) || isGenericPlaceQuery(q) || queries.includes(q)) return;
    queries.push(q);
  });
  for (const q of queries) {
    let g = null;
    try { g = await geocodeByName(q); } catch (e) { g = null; }
    if (g && typeof g.lat === "number" && isFinite(g.lat) && isFinite(Number(g.lng))) {
      return { lat: g.lat, lng: Number(g.lng), address: String(g.address || "") };
    }
  }
  return null;
}

// 장소 모달의 단일 장소 칸에 거점의 위치를 바로 확정시킨다 (검색 결과가 필요 없음)
export function pickSavedPlaceIntoModal(pl, name) {
  const resEl = document.getElementById("pm-search-results");
  if (resEl) resEl.innerHTML = "";            // 예전 검색 결과가 남아 헷갈리지 않게
  const seq = ++pickedCoordSeq;
  const addr = savedPlaceAddressText(pl);
  if (typeof pl.lat === "number" && typeof pl.lng === "number" && isFinite(pl.lat) && isFinite(pl.lng)) {
    pickedLat = pl.lat; pickedLng = pl.lng; pickedAddress = addr;
    pickedCoordPromise = null;
    showPlacePickHint(`📍 등록된 위치 바로 사용됨${addr ? ` · ${addr}` : ""} — 검색하지 말고 그대로 저장하면 돼요`);
    // 주소가 아직 없으면 뒤에서 채워 문구만 살짝 보강 (저장을 막지 않는다)
    if (!addr) {
      reverseAddressOf(pl.lat, pl.lng).then(a => {
        if (!a || seq !== pickedCoordSeq) return;
        pickedAddress = pickedAddress || a;
        if (!pl.roadAddress) pl.roadAddress = a;
        showPlacePickHint(`📍 등록된 위치 바로 사용됨 · ${a} — 검색하지 말고 그대로 저장하면 돼요`);
      }).catch(() => {});
    }
    return;
  }
  // 좌표가 없는 거점(새로 넣은 예약 등) — 주소·이름으로 뒤에서 찾아 바로 채운다
  pickedLat = null; pickedLng = null; pickedAddress = addr;
  showPlacePickHint("📍 저장된 위치를 찾는 중...", "muted");
  pickedCoordPromise = resolveSavedPlaceCoords(pl).then(g => {
    if (seq !== pickedCoordSeq) return null;
    if (g && typeof g.lat === "number" && isFinite(g.lat) && isFinite(Number(g.lng))) {
      const a = String(g.address || addr || "").trim();
      pl.lat = g.lat; pl.lng = Number(g.lng);
      if (a && !looksLikeCoordText(a) && !pl.roadAddress) pl.roadAddress = a;
      pickedLat = g.lat; pickedLng = Number(g.lng); pickedAddress = a;
      showPlacePickHint(`📍 위치 확인됨${a ? ` · ${a}` : ""} — 검색하지 말고 그대로 저장하면 돼요`);
      return g;
    }
    showPlacePickHint("🔎 위치를 자동으로 찾지 못했어요. 그대로 저장해도 되고, 다른 곳이면 위에서 검색해 골라 주세요.", "warn");
    return null;
  }).catch(() => {
    if (seq === pickedCoordSeq) showPlacePickHint("🔎 위치를 자동으로 찾지 못했어요. 그대로 저장해도 되고, 다른 곳이면 위에서 검색해 골라 주세요.", "warn");
    return null;
  });
}

// 저장한 거점 이름을 직접 타자로 쳐도 위치를 찾아 준다 ('호텔 OO 체크인' 같은 꼬리말 허용)
export function findSavedPlaceByName(name) {
  const key = normalizePlaceKey(name);
  if (!key) return null;
  const list = ensureSavedPlaces();
  const exact = list.find(p => p && normalizePlaceKey(cleanPlaceName(p.label) || p.label) === key);
  if (exact) return exact;
  return list.find(p => {
    if (!p) return false;
    const pk = normalizePlaceKey(cleanPlaceName(p.label) || p.label);
    if (!pk || pk.length < 2 || !key.startsWith(pk)) return false;
    const tail = key.slice(pk.length).trim();
    return tail.length <= 8;
  }) || null;
}

export function applySavedPlace(pid, target) {
  const pl = ensureSavedPlaces().find(p => p.id === pid);
  const el = document.getElementById(target);
  if (!pl || !el) return;
  // 🏨 '룸타입 · 2명' 같은 예약 정보는 장소명에 넣지 않는다 (지도 검색이 깨진다)
  const raw = String(pl.address || pl.label || "").trim();
  const val = cleanPlaceName(pl.label) || cleanPlaceName(raw) || raw;
  if (!val) return;
  // 칩 클릭은 '고르기'지 '검색'이 아니다 — 자동완성(연관검색어)을 열지 않고 값을 바로 넣는다
  setPlaceInputValueQuiet(el, val);
  // 단일 장소 칸이면 지도 검색칸은 비워 둔다 (거점은 위치까지 이미 정해져 있어 검색할 것이 없다)
  if (target === "pm-place") {
    const q = document.getElementById("pm-search-q");
    if (q) {
      try { q._acCancel && q._acCancel(); } catch (e) {}
      q.value = "";
    }
    closeAllPlaceAutocomplete();
    // ✅ 이미 등록해 둔 집·호텔 — 위치까지 바로 넣고 다시 검색하지 않게 한다
    pickSavedPlaceIntoModal(pl, val);
  }
  if (typeof pl.lat === "number" && typeof pl.lng === "number") {
    if (target === "pm-place" || target === "pm-to") { pickedLat = pl.lat; pickedLng = pl.lng; }
    else if (target === "tr-from") trFromCoord = { lat: pl.lat, lng: pl.lng, name: val };
    else if (target === "tr-to") trToCoord = { lat: pl.lat, lng: pl.lng, name: val };
    if (target === "pm-from" || target === "pm-to") {
      setRouteEndpointCoord(target === "pm-from" ? "from" : "to", { lat: pl.lat, lng: pl.lng, name: val });
    }
  } else if (target === "pm-from" || target === "pm-to") {
    // 좌표가 아직 없는 거점(새 예약 등) — 뒤에서 조용히 찾아 대중교통 루트까지 이어 준다
    const side = target === "pm-from" ? "from" : "to";
    setRouteEndpointCoord(side, null);
    resolveSavedPlaceCoords(pl).then(g => {
      if (!g || placeEditMode !== "route" || !isFinite(Number(g.lat))) return;
      const cur = document.getElementById(target);
      if (!cur || cur.value.trim() !== val) return;   // 그새 다른 곳으로 바꿨다
      setRouteEndpointCoord(side, { lat: Number(g.lat), lng: Number(g.lng), name: val });
    }).catch(() => {});
  }
  const boxId = targetBoxFor(target);
  if (boxId) renderSavedPlaceChips(boxId, `✓ ${pl.label || val} 채움`);
}