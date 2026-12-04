// @module src/ui/hotelSchedule.js
// 예약 → 일정 자동 배치 · 역/좌표 · 예약 경로
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { COORD_BY_ID } from "../config/constants.js";
import { CITY_GEO } from "../config/presets.js";
import { dateShift, fmtMD } from "../utils/date.js";
import { escapeAttr, fmt } from "../utils/format.js";
import { mapRouteUrl } from "../services/mapLinks.js";
import { cleanPlaceName, krGazetteerSearch, krKindIcon, looksLikeCoordText, nearbySubwayStations, nearestSubwayStation, normPlaceQuery, normalizePlaceKey, placeAddressText, placeLocationText, stationLine } from "../services/places.js";
import { isDomesticTrip, kakaoGeocodeOne, smartPlaceSearch } from "../services/kakaoMap.js";
import { renderTimeline } from "./timeline.js";
import { calcDistKm } from "../utils/geo.js";
import { isMemoItem } from "./memo.js";
import { isDomesticTripSafe, kakaoMapsApi } from "../services/mapEngine.js";


export let bkFallbackStations = [];      // 호텔명을 못 찾았을 때 여행지 주요 역 후보
export const bkRouteCache = new Map();   // '출발|도착' → 계산 결과 (세션 내 재사용)
export const bkRouteInflight = new Set();

export function bkTimeCmp(a, b) { return String(a || "99:99").localeCompare(String(b || "99:99")); }
export function bookingSortedItems(dayNum) {
  const dayObj = (state.days || []).find(d => Number(d.day) === Number(dayNum));
  return (dayObj?.items || []).slice().sort((a, b) => bkTimeCmp(a.time, b.time));
}
export function bookingDayNumForDate(dateStr) {
  const d = (state.days || []).find(x => x.date && x.date === dateStr);
  return d ? d.day : ((state.days || [])[0]?.day || 1);
}
export function bookingDayLabel(dayNum) {
  const d = (state.days || []).find(x => Number(x.day) === Number(dayNum));
  if (!d) return `${dayNum}일차`;
  return `${d.label || `${d.day}일차`}${d.date ? ` · ${fmtMD(d.date)}` : ""}`;
}

// 숙소 이름 비교용 (호텔·체크인 같은 꾸밈말 제거)
export function placeCoreKey(s) {
  return normalizePlaceKey(String(s || "").replace(/호텔|숙소|리조트|펜션|게스트하우스|모텔|체크인|체크아웃|출발|복귀|숙박/g, ""));
}

// 체크인~체크아웃 사이 '밤' 날짜들과 '아침' 날짜들 (2박3일 → 밤 1/31·2/1 / 아침 2/1·2/2)
export function hotelStayDates(b) {
  const out = { nights: [], mornings: [], nightsCount: 0 };
  if (!b || !b.inDate || !b.outDate) return out;
  const diff = Math.round((new Date(b.outDate + "T00:00:00") - new Date(b.inDate + "T00:00:00")) / 86400000);
  const n = Number.isFinite(diff) ? diff : 0;
  out.nightsCount = Math.max(0, n);
  if (n <= 0) {
    // 당일(0박) 예약 — 체크인 날 복귀·출발 카드 한 장씩만
    out.nights = [b.inDate];
    out.mornings = [b.outDate || b.inDate];
    return out;
  }
  for (let i = 0; i < n; i++) out.nights.push(dateShift(b.inDate, i));
  for (let i = 1; i <= n; i++) out.mornings.push(dateShift(b.inDate, i));
  return out;
}

export function bookingAutoOn(b) {
  // 예전 레코드(일차·순서 선택)도 자동 배치로 읽고, 일정 정보가 아예 없는 숙소는 기본 ON.
  // 사용자가 체크를 꺼서 저장한 경우(schedule.on === false)만 OFF.
  if (!b || b.type !== "hotel") return false;
  if (b.schedule) return b.schedule.on !== false;
  return Boolean(b.inDate && b.outDate);
}

export function bookingSchedulePlanText(b) {
  const s = hotelStayDates(b);
  if (!s.nights.length && !s.mornings.length) return "체크인·체크아웃 날짜를 넣으면 자동 배치돼요";
  const dates = [...new Set([...s.nights, ...s.mornings])].sort();
  return dates.map(d => {
    const tags = [];
    if (s.nights.includes(d)) tags.push("밤 복귀");
    if (s.mornings.includes(d)) tags.push(`아침 출발${d === b.outDate && b.outTime ? `(체크아웃 ${b.outTime})` : ""}`);
    return `${fmtMD(d)} ${tags.join("·")}`;
  }).join(" / ");
}

export function onBookingScheduleToggle() {
  const on = Boolean(document.getElementById("bk-sched-on")?.checked);
  const box = document.getElementById("bk-sched-fields");
  if (box) box.style.display = on ? "block" : "none";
  if (!on) {
    const pv = document.getElementById("bk-sched-preview");
    if (pv) pv.innerHTML = "";
    return;
  }
  renderBookingScheduleCoordNote();
}

export function onBookingNameInput() {
  // 이름을 바꾸면 이전 이름으로 찾은 좌표는 버린다
  bkSchedCoords = null;
  bkSchedStation = null;
  bkStationLoading = false;
  bkFallbackStations = [];
  if (document.getElementById("bk-sched-on")?.checked) renderBookingScheduleCoordNote();
}

// 일정에 같은 숙소 카드가 이미 있으면 알려 준다 (두 장으로 보이는 걸 미리 막기 위해)
export function duplicateScheduleHint() {
  const name = document.getElementById("bk-name")?.value.trim() || "";
  const key = placeCoreKey(name);
  if (!key || key.length < 3) return "";
  const hits = [];
  (state.days || []).forEach(d => (d.items || []).forEach(it => {
    const k = placeCoreKey(it.place);
    if (k && (k.includes(key) || key.includes(k))) hits.push(`${d.label || `${d.day}일차`}${it.time ? ` ${it.time}` : ""} '${it.place}'`);
  }));
  if (!hits.length) return "";
  return `<div style="color:#b45309;font-size:11px;line-height:1.5;margin-top:4px;">⚠️ 일정에 이미 숙소 관련 카드가 있어요 — ${escapeAttr(hits.slice(0, 3).join(", "))}. 자동 카드와 겹쳐 보이면 기존 카드를 지워 주세요.</div>`;
}

// 🚇 역 이름 표시 (OSM은 '광안'처럼 역 이름만 두는 경우가 많다)
export function stationDisplayName(name) {
  const n = String(name || "").trim();
  if (!n) return "";
  if (/[\uac00-\ud7a3]/.test(n) && !/역$/.test(n)) return `${n}역`;
  return n;
}

export function renderBookingScheduleCoordNote() {
  const el = document.getElementById("bk-sched-coord");
  if (!el) return;
  if (bkSchedCoords && typeof bkSchedCoords.lat === "number") {
    const addr = placeAddressText(bkSchedCoords);
    const src = String(bkSchedCoords.source || "").trim();
    el.innerHTML = `${placeLocationText(addr)}${(!addr && src) ? ` <span style="color:var(--muted);">(${escapeAttr(src)})</span>` : ""}`
      + (bkStationLoading
        ? `<div style="color:var(--muted);margin-top:2px;">🚇 가장 가까운 지하철역 찾는 중...</div>`
        : (bkSchedStation
          ? `<div style="color:var(--ocean-dark);font-weight:800;margin-top:2px;">${escapeAttr(stationLine(bkSchedStation))}</div>`
          : ""));
    return;
  }
  const name = document.getElementById("bk-name")?.value.trim() || "";
  const pl = hotelSavedPlaceMatch(name);
  el.innerHTML = (pl && typeof pl.lat === "number")
    ? `📍 저장된 거점 '${escapeAttr(pl.label || name)}'에 위치가 있어요 — 미리보기를 누르면 계산해요.`
    : `📍 위치가 아직 없어요. 저장할 때 저장된 거점·일정 장소·카카오맵에서 자동으로 찾아요. 못 찾으면 호텔 주소·가까운 역으로 '🔎 위치 검색'을 해 주세요.`;
}

export function hotelSavedPlaceMatch(name) {
  const key = normalizePlaceKey(name);
  if (!key) return null;
  const list = Array.isArray(state.savedPlaces) ? state.savedPlaces : [];
  return list.find(p => p && p.kind === "hotel" && normalizePlaceKey(p.label || p.address) === key)
    || list.find(p => p && typeof p.lat === "number" && key.length >= 2 && normalizePlaceKey(p.label || "").includes(key))
    || null;
}

// OSM 보조 검색 (해외 여행·카카오 장애 때만 쓰는 대체 경로)
export async function nominatimSearch(query, limit = 5) {
  const q = String(query || "").trim();
  if (!q) return [];
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=${limit}${state.meta?.tripType === "overseas" ? "" : "&countrycodes=kr"}&q=${encodeURIComponent(q)}`);
    const list = await r.json();
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

export async function geocodeByName(name) {
  const q0 = cleanPlaceName(name);
  if (!q0) return null;
  // 🇰🇷 내장 지명·역 DB를 먼저 본다 (네트워크 없이도 정확)
  const gz = krGazetteerSearch(q0, 1)[0];
  if (gz && normPlaceQuery(gz.name) === normPlaceQuery(q0)) {
    return { lat: gz.lat, lng: gz.lng, source: "내장 지명·역 DB", address: placeAddressText(gz) };
  }
  // 🏙️ 여행지 도시 자체를 물었으면 도시 중심 위치로 바로 답한다
  const cityKey = Object.keys(CITY_GEO).find(k => k === q0);
  if (cityKey) return { lat: CITY_GEO[cityKey].lat, lng: CITY_GEO[cityKey].lon, source: "도시 중심", address: q0 };
  const city = String(state.meta?.destination || "").split(/[(\s·,]/)[0].trim();
  // 🗺️ 국내는 카카오맵이 기준 — 호텔·상호·역 이름을 한 번에 정확히 찾는다
  if (kakaoMapsApi() && isDomesticTripSafe()) {
    try {
      const viaKakao = await kakaoGeocodeOne(q0, { cityHint: city });
      if (viaKakao) return viaKakao;
    } catch (e) { /* 카카오 실패 → 아래 OSM 보조 */ }
  }
  const bare = q0.replace(/^(호텔|Hotel|HOTEL)\s*/i, "").replace(/\s*(호텔|Hotel)$/i, "").trim();
  // 🇰🇷 한글 상호는 붙여쓰기·'호텔' 붙임말로만 OSM에 있는 경우가 많다 (예: '아쿠아 펠리스' → '아쿠아펠리스호텔')
  const compact = q0.replace(/\s+/g, "");
  const variants = [];
  const addVariant = v => {
    const t = String(v || "").trim();
    if (t && !variants.includes(t)) variants.push(t);
  };
  addVariant(q0);
  addVariant(bare);
  addVariant(compact);
  addVariant(`${compact}호텔`);
  if (city && !q0.includes(city)) {
    addVariant(`${q0} ${city}`);
    addVariant(`${compact}${city}`);
    if (bare && bare !== q0) addVariant(`${bare} ${city}`);
  }
  for (let i = 0; i < variants.length; i++) {
    const q = variants[i];
    if (i) await new Promise(r => setTimeout(r, 260));   // Nominatim 1req/s 예의
    const list = await nominatimSearch(q, 1);
    if (list.length) {
      const lat = parseFloat(list[0].lat), lng = parseFloat(list[0].lon);
      if (!isNaN(lat) && !isNaN(lng)) return { lat, lng, source: "Nominatim 검색", query: q, address: placeAddressText({ display_name: list[0].display_name }) };
    }
  }
  return null;
}

// 일정에 이미 같은 이름의 장소(예: '호텔 OO 체크인')가 좌표와 함께 있으면 그 좌표를 쓴다
export function findItemCoordsByName(name) {
  const key = normalizePlaceKey(name);
  const core = placeCoreKey(name);
  if ((!key || key.length < 3) && (!core || core.length < 2)) return null;
  let hit = null;
  (state.days || []).forEach(d => (d.items || []).forEach(it => {
    if (hit || typeof it.lat !== "number" || typeof it.lng !== "number") return;
    const texts = [it.place, it.toPlace, it.fromPlace].filter(Boolean);
    const match = texts.some(t => {
      const k = normalizePlaceKey(t);
      if (key && key.length >= 3 && k && (k.includes(key) || key.includes(k))) return true;
      const c = placeCoreKey(t);
      return Boolean(core && core.length >= 2 && c && (c.includes(core) || core.includes(c)));
    });
    if (match) {
      hit = { lat: it.lat, lng: it.lng, source: `일정 '${it.place || "장소"}'`, address: String(it.address || "").trim() };
    }
  }));
  return hit;
}

export async function resolveBookingHotelCoords(name) {
  if (bkSchedCoords && typeof bkSchedCoords.lat === "number") return bkSchedCoords;
  const pl = hotelSavedPlaceMatch(name);
  if (pl && typeof pl.lat === "number") {
    bkSchedCoords = { lat: pl.lat, lng: pl.lng, source: "저장된 거점" };
    return bkSchedCoords;
  }
  const fromItem = findItemCoordsByName(name);
  if (fromItem) { bkSchedCoords = fromItem; return bkSchedCoords; }
  const g = await geocodeByName(name);
  if (g) bkSchedCoords = g;
  return g;
}

export async function searchBookingHotelByName() {
  const qInput = document.getElementById("bk-hotel-search-q");
  const nameInput = document.getElementById("bk-name");
  const q = String(qInput?.value || "").trim() || String(nameInput?.value || "").trim();
  const box = document.getElementById("bk-hotel-search-results");
  if (!q) return alert("숙소 이름이나 주소를 입력해 주세요.");
  if (box) box.innerHTML = `<div style="font-size:11.5px;color:var(--muted);padding:3px;">'${escapeAttr(q)}' 숙소 위치 찾는 중...</div>`;
  const list = await smartPlaceSearch(q, { limit: 6 });
  if (!list.length) {
    if (box) box.innerHTML = `<div style="font-size:11.5px;color:var(--muted);padding:3px;">결과가 없어요. 호텔명·주소·가까운 역 이름으로 다시 찾아 보세요.</div>`;
    return;
  }
  window._bkHotelNameResults = list;
  if (box) box.innerHTML = list.map((p, i) => `
        <div class="expense-item" style="padding:5px 4px;cursor:pointer;" onclick="pickBookingHotelName(${i})">
          <div style="font-size:11.5px;"><strong>${krKindIcon(p.kind)} ${escapeAttr(p.name)}</strong>
            <div style="color:var(--muted);font-size:10.5px;">${escapeAttr(p.sub || "")}</div>
          </div>
          <span class="tag blue">선택</span>
        </div>`).join("");
}

export function pickBookingHotelName(i) {
  const p = (window._bkHotelNameResults || [])[i];
  if (!p) return;
  const lat = Number(p.lat), lng = Number(p.lng);
  if (isNaN(lat) || isNaN(lng)) return;
  bkSchedCoords = { lat, lng, source: `숙소 검색: ${p.name}`, address: placeAddressText(p) };
  bkSchedStation = null;
  bkStationLoading = false;
  const nameEl = document.getElementById("bk-name");
  if (nameEl && !nameEl.value.trim()) nameEl.value = p.name;
  const qEl = document.getElementById("bk-hotel-search-q");
  if (qEl) qEl.value = p.name;
  const sEl = document.getElementById("bk-sched-search");
  if (sEl) sEl.value = p.name;
  const box = document.getElementById("bk-hotel-search-results");
  if (box) box.innerHTML = `<div style="font-size:11.5px;color:var(--success);padding:3px;">✓ '${escapeAttr(p.name)}' 위치 확인됨${placeAddressText(p) ? ` · ${escapeAttr(placeAddressText(p))}` : ""} — 저장하면 일정 카드·지도 핀에 반영돼요.</div>`;
  renderBookingScheduleCoordNote();
  nearestSubwayStation(lat, lng).then(st => {
    bkStationLoading = false;
    bkSchedStation = st;
    renderBookingScheduleCoordNote();
  }).catch(() => {});
  previewBookingRoute();
}

export async function searchBookingHotelCoords() {
  const q = (document.getElementById("bk-sched-search")?.value || "").trim();
  const box = document.getElementById("bk-sched-search-results");
  if (!q) return alert("호텔 주소나 가까운 역·동네 이름을 입력해 주세요.");
  if (box) box.innerHTML = `<div style="font-size:11.5px;color:var(--muted);padding:3px;">'${escapeAttr(q)}' 찾는 중...</div>`;
  const list = await smartPlaceSearch(q, { limit: 6, krOnly: isDomesticTrip() });
  if (!list.length) {
    if (box) box.innerHTML = `<div style="font-size:11.5px;color:var(--muted);padding:3px;">결과가 없어요. 가까운 역·동네·도로명주소로 다시 찾아 보세요.</div>`;
    return;
  }
  window._bkCoordResults = list;
  if (box) box.innerHTML = list.map((p, i) => `
        <div class="expense-item" style="padding:5px 4px;cursor:pointer;" onclick="pickBookingHotelCoords(${i})">
          <div style="font-size:11.5px;"><strong>${krKindIcon(p.kind)} ${escapeAttr(p.name || q)}</strong>
            <div style="color:var(--muted);font-size:10.5px;">${escapeAttr(p.sub || "")}</div>
          </div>
          <span class="tag blue">선택</span>
        </div>`).join("");
}

export function pickBookingHotelCoords(i) {
  const p = (window._bkCoordResults || [])[i];
  if (!p) return;
  const lat = parseFloat(p.lat), lng = Number(p.lng != null ? p.lng : p.lon);
  if (isNaN(lat) || isNaN(lng)) return;
  bkSchedCoords = { lat, lng, source: `검색: ${String(p.name || p.display_name || "").slice(0, 24)}`, address: placeAddressText(p) };
  bkSchedStation = null;
  const box = document.getElementById("bk-sched-search-results");
  if (box) box.innerHTML = `<div style="font-size:11.5px;color:var(--success);padding:3px;">✓ 위치 확인됨${placeAddressText(p) ? ` · ${escapeAttr(placeAddressText(p))}` : ""}</div>`;
  renderBookingScheduleCoordNote();
  // 선택한 좌표 기준 가장 가까운 역도 함께 찾아 준다
  bkStationLoading = true;
  renderBookingScheduleCoordNote();
  nearestSubwayStation(lat, lng).then(st => {
    bkStationLoading = false;
    bkSchedStation = st;
    renderBookingScheduleCoordNote();
  });
  previewBookingRoute();
}

export function persistHotelCoords(name, coords) {
  if (!coords || typeof coords.lat !== "number") return;
  const pl = hotelSavedPlaceMatch(name);
  if (pl) {
    pl.lat = coords.lat;
    pl.lng = coords.lng;
    const addrText = String(coords.address || "").trim();
    if (addrText && !looksLikeCoordText(addrText)) pl.roadAddress = addrText;
  }
}

// 지정한 순서의 '직전 장소' 일정 항목 (맨 처음이면 전날 마지막 일정)
export async function coordsForPlace(it) {
  if (!it) return null;
  if (typeof it.lat === "number" && typeof it.lng === "number") return { lat: it.lat, lng: it.lng, name: it.place || "" };
  const key = normalizePlaceKey(it.place);
  const pl = (Array.isArray(state.savedPlaces) ? state.savedPlaces : [])
    .find(p => p && typeof p.lat === "number" && key && normalizePlaceKey(p.label || p.address).includes(key));
  if (pl) return { lat: pl.lat, lng: pl.lng, name: it.place || pl.label || "" };
  const g = await geocodeByName(String(it.place || "").replace(/\s*(체크인|체크아웃).*$/, ""));
  return g ? { lat: g.lat, lng: g.lng, name: it.place || "" } : null;
}

// 화면을 그릴 때 쓰는 동기 좌표 (네트워크 없이 아는 것만)
export function coordsOfItem(it) {
  if (!it) return null;
  if (isMemoItem(it)) return null;   // 📝 메모는 장소가 아니다 — 지도·동선·거리 계산에서 제외
  if (typeof it.lat === "number" && typeof it.lng === "number") return { lat: it.lat, lng: it.lng, name: it.place || "" };
  const byId = COORD_BY_ID[it.id];
  if (Array.isArray(byId)) return { lat: byId[0], lng: byId[1], name: it.place || "" };
  const key = placeCoreKey(it.place) || normalizePlaceKey(it.place);
  if (!key) return null;
  const pl = (Array.isArray(state.savedPlaces) ? state.savedPlaces : [])
    .find(p => p && typeof p.lat === "number" && normalizePlaceKey(p.label || p.address).includes(key));
  return pl ? { lat: pl.lat, lng: pl.lng, name: it.place || pl.label || "" } : null;
}

// 숙소 좌표 (저장된 schedule → 거점 → 일정 속 같은 이름 장소)
export function hotelCoordsForBooking(b) {
  if (!b) return null;
  const sch = b.schedule || {};
  if (typeof sch.lat === "number" && typeof sch.lng === "number") return { lat: sch.lat, lng: sch.lng };
  // 일정 자동 반영을 꺼도 저장해 둔 숙소 좌표로 지도 핀은 보여 준다
  if (typeof b.lat === "number" && typeof b.lng === "number") return { lat: b.lat, lng: b.lng };
  const pl = hotelSavedPlaceMatch(b.name || "");
  if (pl && typeof pl.lat === "number") return { lat: pl.lat, lng: pl.lng };
  const it = findItemCoordsByName(b.name || "");
  if (it) return { lat: it.lat, lng: it.lng };
  return null;
}

export async function fetchDriveRoute(from, to) {
  if (!from || !to) return null;
  try {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 7000) : null;
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`, ctl ? { signal: ctl.signal } : undefined);
    if (timer) clearTimeout(timer);
    const d = await r.json();
    const rt = d?.routes?.[0];
    if (!rt) return null;
    return { distM: Number(rt.distance) || 0, durS: Number(rt.duration) || 0 };
  } catch { return null; }
}

export function taxiFareForSchedule(dayNum, timeStr, distM, durS) {
  const dayObj = (state.days || []).find(d => Number(d.day) === Number(dayNum));
  const dow = dayObj?.date ? new Date(`${dayObj.date}T00:00:00`).getDay() : new Date().getDay();
  const weekend = dow === 0 || dow === 6;
  const m = String(timeStr || "").match(/^(\d{1,2}):(\d{2})$/);
  const minsOfDay = m ? Number(m[1]) * 60 + Number(m[2]) : 600;
  let factor = 1.05, night = false;
  if (minsOfDay >= 1320 || minsOfDay < 240) { factor = 0.85; night = true; }
  else if (!weekend && ((minsOfDay >= 450 && minsOfDay <= 570) || (minsOfDay >= 1050 && minsOfDay <= 1200))) factor = 1.28;
  else if (weekend && minsOfDay >= 780 && minsOfDay <= 1140) factor = 1.12;
  const baseFare = 4800 + Math.max(0, (Number(distM) || 0) - 1600) / 131 * 100;
  return {
    mins: Math.max(2, Math.round(((Number(durS) || 0) / 60) * factor)),
    fare: Math.round((baseFare * (night ? 1.2 : 1.0)) / 100) * 100
  };
}

export function naverDirectionsUrl(from, to, mode) {
  const seg = (p, n) => `${Number(p.lng).toFixed(6)},${Number(p.lat).toFixed(6)},${encodeURIComponent(String(n || "").slice(0, 40))}`;
  const kind = mode === "택시" ? "car" : mode === "도보" ? "walk" : "transit";
  return `https://map.naver.com/p/directions/${seg(from, from.name)}/${seg(to, to.name)}/-/${kind}`;
}

// 직전 장소 → 호텔 : 거리·도보/대중교통/택시 비교 후 최적 수단과 네이버 길찾기 링크
export function hotelRouteNumbers(from, to, drive) {
  const km = calcDistKm(from.lat, from.lng, to.lat, to.lng);
  const walkMin = Math.max(1, Math.round((km / 4.2) * 60));
  const driveDurS = drive?.durS || Math.max(60, (km / 22) * 3600);
  const driveDistM = drive?.distM || km * 1000;
  const taxi = taxiFareForSchedule(to.dayNum, to.time, driveDistM, driveDurS);
  const transitMin = Math.max(4, Math.round((driveDurS / 60) * 1.7 + 8));
  const transitFare = 1550;
  const cands = [
    { mode: "도보", min: walkMin, cost: 0 },
    { mode: "지하철·버스", min: transitMin, cost: transitFare },
    { mode: "택시", min: taxi.mins, cost: taxi.fare }
  ].filter(c => !(c.mode === "도보" && km > 3));
  const score = (c) => c.min + (c.cost / 1000) * 1.2;
  const best = cands.slice().sort((a, b) => score(a) - score(b))[0];
  const walkPart = km > 3 ? "" : `도보 ${walkMin}분 / `;
  const summary = `${from.name || "출발지"} → ${to.name || "숙소"} · ${walkPart}지하철·버스 ${transitMin}분 ₩${transitFare.toLocaleString("ko-KR")} / 택시 ${taxi.mins}분 ₩${taxi.fare.toLocaleString("ko-KR")} → 최적 ${best.mode}`;
  return {
    moveMode: best.mode,
    moveMin: best.min,
    moveCost: best.cost,
    moveKm: Math.round(km * 10) / 10,
    bestMode: best.mode,
    routeUrl: mapRouteUrl(from, to, best.mode),
    summary,
    candidates: cands,
    exact: Boolean(drive)
  };
}

export function bkRouteKey(from, to) {
  return `${normalizePlaceKey(from?.name)}|${normalizePlaceKey(to?.name)}`;
}

// 화면을 바로 그려야 하므로 네트워크 없이 거리 기반으로 먼저 계산해 둔다
export function hotelRouteSync(from, to) {
  if (!from || !to) return null;
  const key = bkRouteKey(from, to);
  const hit = bkRouteCache.get(key);
  if (hit) return hit;
  const est = hotelRouteNumbers(from, to, null);
  bkRouteCache.set(key, est);
  return est;
}

// 도로 경로(OSRM)로 한 번 더 정확히 계산해 캐시를 갱신한다
export async function primeHotelRoute(from, to) {
  if (!from || !to) return false;
  const key = bkRouteKey(from, to);
  if (bkRouteCache.get(key)?.exact || bkRouteInflight.has(key)) return false;
  bkRouteInflight.add(key);
  try {
    const drive = await fetchDriveRoute(from, to);
    if (!drive) return false;
    bkRouteCache.set(key, hotelRouteNumbers(from, to, drive));
    return true;
  } catch { return false; } finally { bkRouteInflight.delete(key); }
}

export async function estimateHotelRoute(from, to) {
  const drive = await fetchDriveRoute(from, to);
  const est = hotelRouteNumbers(from, to, drive);
  bkRouteCache.set(bkRouteKey(from, to), est);
  return est;
}

// 이 일차에 필요한 호텔↔장소 구간 (복귀: 마지막 장소→호텔 / 출발: 호텔→첫 장소)
export function bookingRoutePairs(dayObj) {
  const out = [];
  if (!dayObj || !dayObj.date) return out;
  (state.bookings || []).forEach(b => {
    if (!bookingAutoOn(b)) return;
    const coord = hotelCoordsForBooking(b, dayObj);
    if (!coord) return;
    const s = hotelStayDates(b);
    const items = (dayObj.items || []).slice().sort((a, c) => bkTimeCmp(a.time, c.time));
    const name = b.name || "숙소";
    if (s.mornings.includes(dayObj.date) && items[0]) {
      const c = coordsOfItem(items[0]);
      if (c) out.push({ from: { ...coord, name }, to: { ...c, name: items[0].place, dayNum: dayObj.day, time: items[0].time } });
    }
    if (s.nights.includes(dayObj.date) && items.length) {
      const c = coordsOfItem(items[items.length - 1]);
      if (c) out.push({ from: { ...c, name: items[items.length - 1].place }, to: { ...coord, name, dayNum: dayObj.day, time: items[items.length - 1].time } });
    }
  });
  return out;
}

export let bkRouteRefining = false;
export const bkRouteTried = new Set();
export async function refineBookingRoutes(dayObj) {
  if (bkRouteRefining || !dayObj) return;
  const pairs = bookingRoutePairs(dayObj).filter(p => {
    const k = bkRouteKey(p.from, p.to);
    return !bkRouteCache.get(k)?.exact && !bkRouteTried.has(k);
  });
  if (!pairs.length) return;
  pairs.forEach(p => bkRouteTried.add(bkRouteKey(p.from, p.to)));
  bkRouteRefining = true;
  let improved = false;
  try {
    for (const p of pairs) { if (await primeHotelRoute(p.from, p.to)) improved = true; }
  } finally { bkRouteRefining = false; }
  const stillHere = (state.days || []).find(d => d.day === currentDay);
  if (improved && stillHere === dayObj && document.getElementById("timeline-list")) renderTimeline();
}

export async function previewBookingRoute() {
  const box = document.getElementById("bk-sched-preview");
  if (!box) return;
  if (!document.getElementById("bk-sched-on")?.checked) { box.innerHTML = ""; return; }
  const name = document.getElementById("bk-name")?.value.trim() || "";
  const inDate = document.getElementById("bk-in-date")?.value || "";
  const outDate = document.getElementById("bk-out-date")?.value || "";
  const outTime = document.getElementById("bk-out-time")?.value || "";
  if (!name) { box.innerHTML = `<span style="color:var(--muted);">숙소 이름을 먼저 입력해 주세요.</span>`; return; }
  if (!inDate || !outDate) { box.innerHTML = `<span style="color:var(--muted);">체크인·체크아웃 날짜를 먼저 넣어 주세요.</span>`; return; }
  box.innerHTML = `<span style="color:var(--muted);">동선·이동 루트 계산 중...</span>`;
  const coord = await resolveBookingHotelCoords(name);
  renderBookingScheduleCoordNote();
  const hotel = coord ? { lat: coord.lat, lng: coord.lng, name } : null;
  const stay = hotelStayDates({ inDate, outDate, outTime });
  const rows = [];
  const dayOf = (date) => (state.days || []).find(d => d.date === date) || null;

  for (const date of stay.nights) {
    const dayObj = dayOf(date);
    const items = dayObj ? (dayObj.items || []).slice().sort((a, c) => bkTimeCmp(a.time, c.time)) : [];
    const last = items[items.length - 1] || null;
    let line = `<div style="margin-top:3px;">🌙 <b>${fmtMD(date)} 마지막</b> · `;
    if (!dayObj) line += `<span style="color:var(--muted);">여행 일정에 없는 날짜예요</span>`;
    else if (!last) line += `<span style="color:var(--muted);">일정이 비어 있어 복귀 카드만 들어가요</span>`;
    else if (!hotel) line += `<span style="color:var(--danger);">호텔 위치가 없어 소요시간을 못 재요</span>`;
    else {
      const pc = await coordsForPlace(last);
      if (!pc) line += `'${escapeAttr(last.place)}' → 숙소 <span style="color:var(--muted);">(장소 위치 없음)</span>`;
      else {
        const est = await estimateHotelRoute(pc, { ...hotel, dayNum: dayObj.day, time: last.time });
        line += `'${escapeAttr(last.place)}' → 숙소 <b>${escapeAttr(est.moveMode)} ${est.moveMin}분</b>${est.moveCost ? ` · ${fmt(est.moveCost)}` : ""} · <a href="${est.routeUrl}" target="_blank" rel="noopener">길찾기</a>`;
      }
    }
    rows.push(line + `</div>`);
  }
  for (const date of stay.mornings) {
    const dayObj = dayOf(date);
    const items = dayObj ? (dayObj.items || []).slice().sort((a, c) => bkTimeCmp(a.time, c.time)) : [];
    const first = items[0] || null;
    const isOut = date === outDate;
    let line = `<div style="margin-top:3px;">☀️ <b>${fmtMD(date)} 맨 처음</b> · `;
    if (!dayObj) line += `<span style="color:var(--muted);">여행 일정에 없는 날짜예요</span>`;
    else if (!first) line += `숙소 출발 카드만 들어가요`;
    else if (!hotel) line += `'${escapeAttr(first.place)}'으로 출발 <span style="color:var(--muted);">(호텔 위치 없음)</span>`;
    else {
      const nc = await coordsForPlace(first);
      if (!nc) line += `숙소 → '${escapeAttr(first.place)}' <span style="color:var(--muted);">(장소 위치 없음)</span>`;
      else {
        const est = await estimateHotelRoute({ ...hotel, dayNum: dayObj.day, time: first.time }, { ...nc, name: first.place, dayNum: dayObj.day, time: first.time });
        line += `숙소 → '${escapeAttr(first.place)}' <b>${escapeAttr(est.moveMode)} ${est.moveMin}분</b>${est.moveCost ? ` · ${fmt(est.moveCost)}` : ""}`;
      }
    }
    if (isOut) line += ` · <b>체크아웃 ${outTime || "?"}</b>`;
    rows.push(line + `</div>`);
  }
  box.innerHTML = `<div style="font-weight:800;">📅 일정 자동 배치 미리보기</div>`
    + (bkSchedStation && bkSchedStation.name ? `<div style="color:var(--ocean-dark);font-weight:800;">${escapeAttr(stationLine(bkSchedStation))}</div>` : "")
    + rows.join("")
    + `<div style="margin-top:4px;color:var(--muted);font-size:10.5px;">저장하면 이 날짜마다 맨 마지막에 '숙소 복귀', 맨 처음에 '숙소 출발' 카드가 자동으로 들어갑니다.</div>`
    + duplicateScheduleHint();
}

// 호텔명으로 좌표를 못 찾았을 때: 여행지 기준 가까운 역 후보를 보여 준다
export async function renderHotelStationFallbacks() {
  const box = document.getElementById("bk-station-cands");
  if (!box) return;
  bkFallbackStations = [];
  const city = String(state.meta?.destination || "").split(/[(\s·,]/)[0].trim();
  if (!city) { box.innerHTML = ""; return; }
  box.innerHTML = `<div style="color:var(--muted);">📍 ${escapeAttr(city)} 기준 가까운 역을 찾는 중...</div>`;
  const cityCoords = await geocodeByName(city);
  const list = cityCoords ? await nearbySubwayStations(cityCoords.lat, cityCoords.lng, 7000, 5) : [];
  bkFallbackStations = list;
  if (list.length) {
    box.innerHTML = `<div style="margin-bottom:3px;">📍 ${escapeAttr(city)} 기준 가까운 역 — 호텔 위치를 모를 땐 동네 기준으로 잡아 둘 수 있어요.</div>`
      + `<div class="chip-group" style="margin-top:2px;">`
      + list.map((s, i) => `<span class="chip" onclick="pickHotelFallbackStation(${i})">${escapeAttr(stationDisplayName(s.name))} · ${s.distM >= 1000 ? (s.distM / 1000).toFixed(1) + "km" : s.distM + "m"}</span>`).join("")
      + `</div>`;
    return;
  }
  // 역 목록을 못 받아도 바로 써볼 수 있는 검색어 칩은 항상 준다
  const quick = [`${city}역`, `${city}시청역`, `${city} 지하철역`];
  box.innerHTML = `<div style="margin-bottom:3px;color:var(--muted);">여행지 기준 역 목록을 지금은 못 받았어요. 아래로 바로 검색해 볼 수 있어요.</div>`
    + `<div class="chip-group" style="margin-top:2px;">`
    + quick.map(q => `<span class="chip" onclick="fillHotelSearchAndSearch('${escapeAttr(q).replace(/'/g, "")}')">🔎 ${escapeAttr(q)}</span>`).join("")
    + `</div>`;
}

// 칩을 누르면 주소·가까운 역 칸에 그 검색어를 넣고 바로 좌표 검색
export function fillHotelSearchAndSearch(q) {
  const el = document.getElementById("bk-sched-search");
  if (el) el.value = q;
  searchBookingHotelCoords();
}

export function pickHotelFallbackStation(i) {
  const st = bkFallbackStations[i];
  if (!st) return;
  bkSchedCoords = { lat: st.lat, lng: st.lng, source: `여행지 기준역(${st.name}) 근사`, address: `${st.name}역 근처` };
  bkSchedStation = { ...st, distM: 0, approx: true };
  bkStationLoading = false;
  renderBookingScheduleCoordNote();
  const pv = document.getElementById("bk-sched-preview");
  if (pv) {
    pv.innerHTML = `<span style="color:var(--success);">✓ '${escapeAttr(st.name)}' 역 기준으로 위치를 잡았어요.</span>`
      + `<div style="color:#b45309;margin-top:3px;">⚠️ 호텔 정확한 위치가 아니에요. 주소를 알면 ‘호텔 주소·가까운 역’ 칸에 넣고 '🔎 위치 검색'으로 다시 맞춰 주세요.</div>`;
  }
  previewBookingRoute();
}

export async function findBookingHotelCoords() {
  const name = document.getElementById("bk-name")?.value.trim() || "";
  if (!name) return alert("숙소 이름을 먼저 입력해 주세요.");
  const box = document.getElementById("bk-sched-preview");
  if (box) box.innerHTML = `<span style="color:var(--muted);">'${escapeAttr(name)}' 위치 찾는 중...</span>`;
  bkSchedCoords = null;
  bkSchedStation = null;
  bkStationLoading = false;
  bkFallbackStations = [];
  renderBookingScheduleCoordNote();
  const g = await geocodeByName(name);
  if (!g) {
    if (box) {
      box.innerHTML = `<span style="color:var(--danger);">위치를 찾지 못했어요. 위 칸에 호텔 주소나 가까운 역 이름을 넣고 '🔎 위치 검색'을 눌러 보세요.</span>`
        + `<div id="bk-station-cands" style="margin-top:5px;font-size:11px;line-height:1.6;"></div>`;
    }
    renderHotelStationFallbacks();
    return;
  }
  bkSchedCoords = g;
  bkStationLoading = true;
  renderBookingScheduleCoordNote();
  if (box) {
    box.innerHTML = `<span style="color:var(--success);">✓ '${escapeAttr(name)}' 위치를 찾았어요${placeAddressText(g) ? ` · ${escapeAttr(placeAddressText(g))}` : ""}.</span>`
      + `<div style="color:var(--muted);margin-top:3px;">🚇 가장 가까운 지하철역 찾는 중...</div>`;
  }
  const st = await nearestSubwayStation(g.lat, g.lng);
  bkStationLoading = false;
  bkSchedStation = st;
  renderBookingScheduleCoordNote();
  // 주소·가까운 역 칸이 비어 있으면 가장 가까운 역 이름을 채워 둔다
  const searchEl = document.getElementById("bk-sched-search");
  if (st && searchEl && !searchEl.value.trim()) searchEl.value = stationDisplayName(st.name);
  if (box) {
    box.innerHTML = `<span style="color:var(--success);">✓ '${escapeAttr(name)}' 위치를 찾았어요${placeAddressText(g) ? ` · ${escapeAttr(placeAddressText(g))}` : ""}.</span>`
      + (st
        ? `<div style="color:var(--ocean-dark);font-weight:800;margin-top:3px;">${escapeAttr(stationLine(st))}</div>`
        : `<div style="color:var(--muted);margin-top:3px;">🚇 주변 역 정보를 지금은 못 받았어요(3km 안에 역이 없는 경우도 있어요). 잠시 뒤 ‘📍 호텔명으로 위치 찾기’를 한 번 더 누르면 재시도하고, ‘호텔 주소·가까운 역’ 칸에 역 이름을 직접 넣어 검색해도 돼요.</div>`);
  }
  previewBookingRoute();
}