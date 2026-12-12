// @module src/ui/home.js
// 홈 탭 — 지도 + 일정 요약
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { COORD_BY_ID } from "../config/constants.js";
import { CITY_GEO, seasonalEstimate } from "../config/presets.js";
import { escapeAttr } from "../utils/format.js";
import { fetchPlacePhotoUrl, photoRegionOfDay, photoThumbElement, shouldLookupPhoto } from "../services/placePhoto.js";
import { isDomesticTrip } from "../services/kakaoMap.js";
import { dayItemNumbers, renderTimeline, updateDayFloatBar } from "./timeline.js";
import { spreadPinPoints } from "../utils/geo.js";
import { isMemoItem } from "./memo.js";
import { createMapSurface, ensureMapEngine, mapEngineUsable, pickMapBackend } from "../services/mapEngine.js";
import { leafletMap, mergeMapPoints, renderDayMap } from "./dayMap.js";
import { mapGroupAt, mapGroupNum, mapGroupPopupHtml } from "./pinMerge.js";
import { activateTab } from "./tabs.js";
import { isPcWidth } from "./viewMode.js";
import { accentColor } from "./theme.js";
import { moveKindOf, placeBadgeHtml, weatherGlyphSvg } from "./icons.js";



/* =====================================================================
   🏠 홈 탭 — 지도 중심 + 하단 일정 요약 시트 (시안 2)
   ===================================================================== */
export let homeMap = null;
export let homePts = [], homeMarkers = {}, homeFocusNum = null;

// 여행 제목을 지도 위 알약에 맞게 줄인다 (예: 부산 2박 3일)
export function homeShortTitle() {
  const m = state.meta || {};
  const dest = String(m.destination || m.title || "여행").split(/[(\s·>]/)[0].trim() || "여행";
  const s = new Date(String(m.startDate || "") + "T00:00:00");
  const e = new Date(String(m.endDate || "") + "T00:00:00");
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return m.title || dest;
  const days = Math.max(1, Math.round((e - s) / 86400000) + 1);
  const nights = days - 1;
  return nights > 0 ? `${dest} ${nights}박 ${days}일` : `${dest} ${days}일`;
}

export function homeDdayText() {
  const m = state.meta || {};
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(String(m.startDate || "") + "T00:00:00");
  if (isNaN(start.getTime())) return "";
  const diff = Math.ceil((start - today) / 86400000);
  return diff > 0 ? `D-${diff}` : diff === 0 ? "D-Day" : `D+${Math.abs(diff)}`;
}

// 해당 일차 날씨 알약 — 실시간 예보가 있으면 그것, 없으면 여행 시기 평년 기온
export function homeDayWeather(dayObj) {
  const list = state.weather || [];
  const idx = (state.days || []).findIndex(d => d.day === dayObj?.day);
  const w = list.find(x => x.dayNum === dayObj?.day) || (idx >= 0 ? list[idx] : null);
  const r = (v) => Math.round(v);
  if (w && typeof w.minTemp === "number" && typeof w.maxTemp === "number") {
    return { icon: w.icon || "🌤️", text: `${r(w.minTemp)}°/${r(w.maxTemp)}°`, tip: `${w.sourceLabel || "날씨"}${w.condition ? " · " + w.condition : ""}` };
  }
  const dest = String(state.meta?.destination || state.meta?.title || "");
  const key = Object.keys(CITY_GEO).find(k => dest.includes(k));
  const geo = key ? CITY_GEO[key] : { lat: 35.17, lon: 129.07 };
  const d = new Date(String(dayObj?.date || state.meta?.startDate || "") + "T00:00:00");
  const month = isNaN(d.getTime()) ? 0 : d.getMonth();
  const est = seasonalEstimate(key || dest, month, geo.lat);
  return { icon: "🌤️", text: `${est.min}°/${est.max}°`, tip: "여행 시기 평년 기온 (실시간 예보는 출발 16일 전부터)" };
}

// 홈 상단(저널 커버) — 여행 요약 줄
function homeMetaLine() {
  const m = state.meta || {};
  const s = new Date(String(m.startDate || "") + "T00:00:00");
  const e = new Date(String(m.endDate || "") + "T00:00:00");
  const dot = (d) => isNaN(d.getTime()) ? "" : `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  const days = (!isNaN(s.getTime()) && !isNaN(e.getTime())) ? Math.max(1, Math.round((e - s) / 86400000) + 1) : 0;
  const nights = days > 0 ? days - 1 : 0;
  const parts = [];
  if (dot(s)) parts.push(dot(s) + (dot(e) ? ` — ${dot(e)}` : ""));
  if (days) parts.push(nights > 0 ? `${nights}박 ${days}일` : "당일치기");
  parts.push(`성인 ${Math.max(1, Number(m.travelers) || 2)}명`);
  const lodging = String(m.lodging || m.hotel || "").split(/[(\s·]/)[0];
  if (lodging) parts.push(lodging);
  return parts.join(" · ");
}

function homeDayPillHtml(d) {
  const dt = new Date(String(d.date || "") + "T00:00:00");
  const wd = isNaN(dt.getTime()) ? "" : "일월화수목금토"[dt.getDay()];
  const sub = isNaN(dt.getTime()) ? "" : `${String(dt.getMonth() + 1).padStart(2, "0")}.${String(dt.getDate()).padStart(2, "0")} (${wd})`;
  return `<button class="home-day-pill ${d.day === currentDay ? "active" : ""}" data-day="${d.day}" aria-pressed="${d.day === currentDay}" onclick="setHomeDay(${d.day})"><span class="d1">Day ${d.day}</span>${sub ? `<span class="d2">${sub}</span>` : ""}</button>`;
}

// 지도에 올릴 순서 = 요약 시트 번호와 같은 번호를 쓴다
export function homeGeoPts() {
  const dayObj = (state.days || []).find(d => d.day === currentDay) || (state.days || [])[0];
  const stopNums = dayItemNumbers(dayObj);
  return (dayObj?.items || []).map((it) => {
    if (isMemoItem(it)) return null;   // 📝 메모는 홈 지도 핀·동선에 넣지 않는다
    const ll = (typeof it.lat === "number" && typeof it.lng === "number") ? [it.lat, it.lng] : (COORD_BY_ID[it.id] || null);
    return ll ? { it, num: stopNums.get(String(it.id)), ll } : null;
  }).filter(Boolean);
}

// 홈 요약에는 '직접 추가' 같은 꼬리표를 붙이지 않는다 (예전에 저장된 배지도 걸러낸다)
export const HOME_HIDDEN_BADGE_RE = /^\s*직접\s*추가\s*$/;
export function homeMemoLine(it) {
  const raw = String(it.memo || "").replace(/\s+/g, " ").trim();
  if (raw) return raw;
  // 체류 시간은 적지 않는다 — 메모가 없으면 배지, 그것도 없으면 이동수단
  const b = (it.badges || []).filter(Boolean).filter(x => !HOME_HIDDEN_BADGE_RE.test(String(x)));
  return b.length ? b.join(" · ") : String(it.moveMode || "");
}

// 🗺️ 핀 말풍선 — 순번·장소·이동수단까지만. 체류 시간은 말풍선 어디에도 적지 않는다
export function pinPopupHtml(num, place, sub) {
  const line = String(sub || "").trim();
  return `<strong>${escapeAttr(num)}. ${escapeAttr(place || "")}</strong>${line ? `<br>${escapeAttr(line)}` : ""}`;
}

// 말풍선 둘째 줄 = 이동수단 (체류 문구가 없으니 값이 비면 줄도 만들지 않는다)
export function pinPopupSub(it) {
  return String((it && it.moveMode) || "").trim();
}

export function homePlaceEmoji(it) {
  const p = String(it.place || "");
  if (/스카이캡슐|해변열차|블루라인/.test(p)) return "🚡";
  if (/페리|선착장|유람선/.test(p)) return "⛴️";
  if (/호텔|숙소|체크인/.test(p)) return "🏨";
  if (/KTX|기차|열차|전철|역/.test(p)) return "🚆";
  if (/버스/.test(p)) return "🚌";
  if (/카페|커피|워킹홀리데이/.test(p)) return "☕";
  if (/국밥|피자|떡볶이|식당|시장|상국|국수|빵/.test(p)) return "🍽️";
  if (/→|출발|도착|이동|체크아웃|물품보관/.test(p)) return "🧭";
  return "📍";
}

// 홈 요약 타일 — 이모지 대신 장소 종류 듀오톤 뱃지
export function homePlaceBadge(it) {
  return placeBadgeHtml(it, "sm");
}

export function homeMoveChip(it) {
  const mode = String(it.moveMode || "");
  const min = Number(it.moveMin);
  const hasMin = Number.isFinite(min) && min > 0;
  // 이동이 없는 일반 장소는 칩을 만들지 않는다 ('🚶 —' 빈 칩 금지)
  if (!mode.trim() && !hasMin) return "";
  const ico = moveKindOf(mode);
  const txt = hasMin ? `${Math.round(min)}분` : "—";
  return `<span class="hr-move mk-${ico}">${iconSvgSmall(ico)} ${txt}</span>`;
}

function iconSvgSmall(name) {
  const paths = {
    taxi: '<path d="M4.6 15.2h14.8v-2.8a1.9 1.9 0 0 0-1.3-1.8l-1.5-.5-1.2-2H8.6l-1.2 2-1.5.5a1.9 1.9 0 0 0-1.3 1.8z" fill="currentColor"/><circle cx="8.2" cy="16.2" r="1.3" fill="currentColor"/><circle cx="15.8" cy="16.2" r="1.3" fill="currentColor"/>',
    bus: '<rect x="5.4" y="4.8" width="13.2" height="11.4" rx="2.6" fill="currentColor"/><rect x="7.4" y="7" width="9.2" height="3.2" rx="1" fill="#fff" opacity=".9"/><circle cx="9" cy="13.6" r="1.1" fill="#fff"/><circle cx="15" cy="13.6" r="1.1" fill="#fff"/>',
    cable: '<path d="M4 5.4l16 2.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><rect x="7" y="11.6" width="10" height="7.4" rx="2" fill="currentColor"/><rect x="9" y="13.4" width="6" height="2.8" rx=".9" fill="#fff" opacity=".9"/>',
    ferry: '<path d="M5 13h14l-1.8 4.8a1.8 1.8 0 0 1-1.7 1.2H8.5a1.8 1.8 0 0 1-1.7-1.2z" fill="currentColor"/><path d="M8.4 12.8V7.2h7.2v5.6" stroke="currentColor" stroke-width="1.5" fill="none"/>',
    train: '<rect x="5.4" y="4" width="13.2" height="11.4" rx="3.2" fill="currentColor"/><rect x="7.4" y="6.2" width="9.2" height="2.8" rx="1.2" fill="#fff" opacity=".9"/><circle cx="9" cy="12.8" r="1.1" fill="#fff"/><circle cx="15" cy="12.8" r="1.1" fill="#fff"/>',
    walk: '<circle cx="13.2" cy="5.4" r="1.6" fill="currentColor"/><path d="M11.2 19.6l1.2-4.4-1.8-1.8.6-3.4 2.2 1.4 1.8 1.9M12.4 15.2l2.4 2 .6 2.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/>'
  };
  return `<svg class="move-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.walk}</svg>`;
}

export function defaultMapView() {
  // 🇰🇷 국내 여행에 좌표가 하나도 없을 때: 부산 기본 좌표로 줌인하지 않고 대한민국 전체가 보이게
  if (isDomesticTrip()) return { center: [36.35, 127.85], zoom: 6 };
  return { center: [22, 10], zoom: 2 };
}

export function applyDefaultMapView(map) {
  if (!map) return;
  // 새 지도 엔진(카카오·Leaflet 공통 표면)이면 그대로 맡긴다
  if (typeof map.applyDefaultView === "function") { try { map.applyDefaultView(); return; } catch (e) {} }
  const v = defaultMapView();
  try { map.setView(v.center, v.zoom, { animate: false }); } catch (e) {}
}

export function renderHomeMap() {
  const el = document.getElementById("home-map");
  if (!el) return;
  ensureMapEngine();
  if (!mapEngineUsable()) return;
  if (!el.offsetWidth) return; // 아직 화면에 없으면 탭이 열릴 때 다시 그린다
  const backend = pickMapBackend();
  if (!homeMap || homeMap.backend !== backend || !homeMap.alive) {
    try { if (homeMap) homeMap.destroy(); } catch (e) {}
    // 🏠 홈 지도는 그 자리에서 확대·축소·드래그가 되게 (지도 탭을 여는 클릭 동작은 없앰)
    homeMap = createMapSurface("home-map", {});
    if (!homeMap) return;
    homeMap.on("zoomend", () => { if (homePts.length) drawHomePins(); });
  }
  homePts = homeGeoPts();
  homeMap.relayout();
  homeMap.clear();
  homeMarkers = {};
  if (!homePts.length) { homeMap.applyDefaultView(); return; }
  homeMap.fitBounds(homePts.map(p => p.ll), { top: 92, right: 42, bottom: 64, left: 42 });
  drawHomePins();
  setTimeout(() => {
    if (!homeMap) return;
    homeMap.relayout();
    if (!homePts.length) return;
    homeMap.fitBounds(homePts.map(p => p.ll), { top: 92, right: 42, bottom: 64, left: 42 });
    drawHomePins();
  }, 140);
}

export function drawHomePins() {
  if (!homeMap || !homeMap.alive) return;
  homeMap.clearMarkers();
  homeMap.clearShapes();
  homeMarkers = {};
  // 같은 장소(숙소 등)는 핀 하나로 — 동선은 방문 순서 그대로 이어 그린다
  const groups = mergeMapPoints(homePts);
  const shown = spreadPinPoints(homeMap, groups.map(g => g.ll), 17);
  groups.forEach((g, gi) => {
    const mk = homeMap.addMarker({
      ll: shown[gi], num: mapGroupNum(g), homePin: true, size: 26, popup: mapGroupPopupHtml(g)
    });
    g.indexes.forEach(i => {
      const p = homePts[i];
      if (p && p.num != null) homeMarkers[p.num] = mk;
    });
  });
  if (homePts.length > 1) {
    const at = mapGroupAt(groups, homePts.length);
    const path = homePts.map((p, i) => shown[at[i]] || p.ll);
    homeMap.polyline(path, { color: accentColor(), weight: 3.5, dashArray: "7, 7", opacity: 0.9 });
  }
  // 확대·이동으로 핀을 다시 그리면 말풍선이 사라지므로, 보고 있던 항목은 다시 열어 준다
  if (homeFocusNum && homeMarkers[homeFocusNum]) {
    try { homeMarkers[homeFocusNum].openPopup(); } catch (e) {}
  }
}

export function renderHomeSheet(dayObj) {
  const bodyEl = document.getElementById("home-sheet-body");
  if (!bodyEl) return;
  // 📝 메모는 홈 요약에서 빼고 장소 일정만 보여 준다 (메모는 일정 탭에서)
  const items = (dayObj?.items || []).filter(it => !isMemoItem(it));
  const region = photoRegionOfDay(dayObj);
  // 번호는 일정 탭·지도 핀과 같은 1·2·3·4 (메모는 번호를 받지 않으므로 건너뛴다)
  const stopNums = dayItemNumbers(dayObj);
  bodyEl.innerHTML = items.map((it) => {
    const num = stopNums.get(String(it.id));
    const hasPin = homePts.some(p => p.num === num);
    const photo = shouldLookupPhoto(it)
      ? `<span class="ph-slot ph-sm" data-ph="${escapeAttr(it.place)}" data-ph-region="${escapeAttr(region)}" data-emo="${homePlaceEmoji(it)}" data-badge="${escapeAttr(homePlaceBadge(it))}"></span>`
      : homePlaceBadge(it);
    return `<div class="home-row" data-num="${num}" role="button" tabindex="0" onclick="homeFocusPin(${num})">
          <span class="hr-num${hasPin ? "" : " no-pin"}">${num}</span>
          <span class="hr-main">
            <span class="hr-place">${escapeAttr(it.place || "이름 없음")}</span>
            <span class="hr-memo">${escapeAttr(homeMemoLine(it))}</span>
          </span>
          <span class="hr-photo">${photo}</span>
          ${homeMoveChip(it)}
          <button class="hr-chev" onclick="event.stopPropagation();openTimelineFromHome(${dayObj?.day || currentDay})" title="일정 탭에서 상세히 보기">›</button>
        </div>`;
  }).join("");
  const titleEl = document.getElementById("home-sheet-title");
  if (titleEl) titleEl.textContent = `${dayObj?.day || currentDay}일차 일정 요약`;
  const countEl = document.getElementById("home-sheet-count");
  if (countEl) countEl.textContent = ` · ${items.length}곳`;
  syncHomeRowsHidden();
  try { hydrateHomePhotos(bodyEl); } catch (e) { console.warn(e); }
}

// 사진이 없는 작은 맛집·카페 등은 빈 버튼 대신 장소 이모지 타일로 채운다
export async function hydrateHomePhotos(root) {
  const slots = Array.from(root.querySelectorAll(".ph-slot[data-ph]:not([data-ph-done])"));
  for (const slot of slots) {
    slot.setAttribute("data-ph-done", "1");
    const name = slot.getAttribute("data-ph") || "";
    const region = slot.getAttribute("data-ph-region") || "";
    if (!name) continue;
    let res = null;
    try { res = await fetchPlacePhotoUrl(name, region); } catch { res = null; }
    if (!slot.isConnected) continue;
    slot.innerHTML = "";
    if (res && res.url) {
      slot.appendChild(photoThumbElement(name, res));
    } else {
      const wrap = document.createElement("span");
      wrap.innerHTML = slot.getAttribute("data-badge") || "";
      const badge = wrap.firstElementChild;
      if (badge) slot.appendChild(badge);
      else {
        const em = document.createElement("span");
        em.className = "hr-emo";
        em.textContent = slot.getAttribute("data-emo") || "📍";
        slot.appendChild(em);
      }
    }
  }
}

// 접힌 상태에서는 4개만, 펼치면 전부 보여 준다
export function syncHomeRowsHidden() {
  const sheet = document.getElementById("home-sheet");
  const moreBtn = document.getElementById("home-more-btn");
  if (!sheet) return;
  const rows = Array.from(sheet.querySelectorAll(".home-row"));
  // 2026-12 리뉴얼: 요약 시트가 스스로 스크롤되는 팬이 되어 접지 않고 그 일차 전체를 보여 준다.
  // (접어 두면 '펼쳐서 더 보기' 버튼이 하단 탭 뒤로 숨는 문제도 없어진다)
  rows.forEach((row) => row.classList.remove("hr-hide"));
  if (moreBtn) {
    moreBtn.classList.add("hide");
    moreBtn.innerHTML = "";
  }
}

export function refreshHomeHeader() {
  if (!document.getElementById("tab-home")) return;
  const dayObj = (state.days || []).find(d => d.day === currentDay) || (state.days || [])[0];
  const titleEl = document.getElementById("home-trip-title");
  if (titleEl) titleEl.textContent = homeShortTitle();
  const dd = document.getElementById("home-dday");
  if (dd) dd.textContent = homeDdayText();
  // 저널 키커 — 도시 · TRAVEL JOURNAL
  const kickEl = document.getElementById("home-kicker");
  if (kickEl) {
    const dest = String(state.meta?.destination || state.meta?.title || "여행").split(/[(\s·>]/)[0] || "여행";
    kickEl.textContent = `${dest} · TRAVEL JOURNAL`;
  }
  const metaEl = document.getElementById("home-meta");
  if (metaEl) metaEl.textContent = homeMetaLine();
  const pills = document.getElementById("home-day-pills");
  if (pills) {
    pills.innerHTML = (state.days || []).map(homeDayPillHtml).join("");
  }
  const wxBtn = document.getElementById("home-wx-pill");
  if (wxBtn) {
    const wx = homeDayWeather(dayObj);
    wxBtn.innerHTML = `${weatherGlyphSvg(wx.icon)}<span class="wx-txt">${wx.text}</span>`;
    wxBtn.title = `${wx.tip} · 눌러서 날씨·짐 탭으로`;
  }
}

export function renderHome() {
  if (!document.getElementById("tab-home")) return;
  homeFocusNum = null;
  refreshHomeHeader();
  const dayObj = (state.days || []).find(d => d.day === currentDay) || (state.days || [])[0];
  homePts = homeGeoPts();
  renderHomeSheet(dayObj);
  renderHomeMap();
}

// Day 알약 — 지도 핀·동선과 요약 시트를 그 일차로 즉시 바꾼다
export function setHomeDay(d) {
  currentDay = Number(d) || 1;
  homeFocusNum = null;
  try { renderTimeline(); } catch (e) { console.warn(e); }
  try { renderDayMap(); } catch (e) { console.warn(e); }
  try { updateDayFloatBar(); } catch (e) {}
  renderHome();
}

// 요약 시트의 항목 → 지도 핀으로 초점
export function homeFocusPin(num) {
  const row = document.querySelector(`.home-row[data-num="${num}"]`);
  document.querySelectorAll(".home-row.focused").forEach(r => r.classList.remove("focused"));
  if (row) row.classList.add("focused");
  const p = homePts.find(x => x.num === Number(num));
  if (!p || !homeMap) return;
  homeFocusNum = Number(num);
  const mapEl = document.getElementById("home-map");
  if (mapEl && mapEl.getBoundingClientRect().top < 0) {
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch { window.scrollTo(0, 0); }
  }
  homeMap.flyTo(p.ll, Math.max(homeMap.getZoom(), 14));
  const mk = homeMarkers[Number(num)];
  if (mk) setTimeout(() => { try { mk.openPopup(); } catch (e) {} }, 620);
}

// 요약 시트 높이 확장 / 기본 전환
export function toggleHomeSheet(next) {
  const sheet = document.getElementById("home-sheet");
  const scrim = document.getElementById("home-scrim");
  if (!sheet) return;
  const open = typeof next === "boolean" ? next : !sheet.classList.contains("expanded");
  sheet.classList.toggle("expanded", open);
  if (scrim) scrim.classList.toggle("open", open);
  document.body.classList.toggle("home-sheet-open", open);
  syncHomeRowsHidden();
  if (open) {
    try { sheet.scrollTop = 0; } catch (e) {}
  }
}

// 전체 일정 보기 → 📅 일정 탭의 같은 일차 상세로
export function openTimelineFromHome(dayNum) {
  if (typeof dayNum === "number") currentDay = dayNum;
  try { toggleHomeSheet(false); } catch (e) {}
  activateTab("timeline");
  try { renderTimeline(); } catch (e) { console.warn(e); }
  setTimeout(() => { try { if (leafletMap) leafletMap.invalidateSize(); renderDayMap(); } catch (e) {} }, 70);
  setTimeout(() => { try { renderDayMap(); } catch (e) {} }, 340);
}

// 화면 폭이 바뀌면 홈 지도 크기도 다시 잡는다
window.addEventListener("resize", () => {
  if (!homeMap) return;
  if (!document.body.classList.contains("home-mode")) return;
  try { homeMap.invalidateSize(); } catch (e) {}
});