// @module src/ui/dayMap.js
// 오늘의 동선 지도 · 큰 지도 모달
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { COORD_BY_ID } from "../config/constants.js";
import { escapeAttr, fmt } from "../utils/format.js";
import { dayItemNumbers } from "./timeline.js";
import { mapMetersBetween, mapNameAlike, spreadPinPoints } from "../utils/geo.js";
import { isMemoItem } from "./memo.js";
import { createMapSurface, ensureMapEngine, mapEngineLoading, mapEngineUsable, pickMapBackend } from "../services/mapEngine.js";
import { mapGroupAt, mapGroupNum, mapGroupPopupHtml } from "./pinMerge.js";
import { bookingAutoOn, hotelCoordsForBooking, hotelStayDates, placeCoreKey } from "./hotelSchedule.js";
import { accentColor } from "./theme.js";



/* =====================================================================
   📍 같은 장소는 지도 위에 핀 하나만
   · 일정에 같은 곳을 여러 번 넣거나 숙소 자동 핀(출발·복귀)과 숙소 일정 카드가
     겹쳐도 마커(아이콘)는 1개만 — 동선(polyline)은 실제 방문 순서 그대로 잇는다
   ===================================================================== */
export const MAP_SAME_NAME_M = 300;   // 이름이 똑같으면 이 거리 안은 같은 곳 (같은 건물의 입구 차이)
export const MAP_SAME_SPOT_M = 30;    // 이름이 같거나 비슷할 때 같은 곳으로 보는 거리
export const MAP_SAME_HOTEL_M = 25;   // 숙소 자동 핀·숙소 일정 카드는 이 거리 안이면 같은 숙소

// '🏨 호텔 OO 출발' · '호텔 OO 체크인' → 같은 키('oo')로 맞춘다
export function mapPlaceKeyOf(place) {
  const s = String(place || "").replace(/^[^0-9A-Za-z가-힣]+/, "").trim();
  return placeCoreKey(s);
}

export function isHotelMapPoint(p) {
  if (!p) return false;
  if (p.kind && String(p.kind).indexOf("hotel") === 0) return true;
  if (p.it && p.it.hotelPin) return true;
  const place = String((p.it && p.it.place) || "");
  return /🏨/.test(place) || /호텔|숙소|리조트|펜션|게스트하우스|모텔/.test(place);
}

// 지도에 올릴 점 목록 → 같은 장소끼리 묶은 그룹 (순서는 처음 나온 자리 그대로)
export function mergeMapPoints(pts) {
  const groups = [];
  (pts || []).forEach((p, idx) => {
    if (!p || !Array.isArray(p.ll)) return;
    if (!isFinite(p.ll[0]) || !isFinite(p.ll[1])) return;
    const key = mapPlaceKeyOf(p.it && p.it.place);
    const hotel = isHotelMapPoint(p);
    let hit = null;
    for (const g of groups) {
      const d = mapMetersBetween(g.ll, p.ll);
      if (d > MAP_SAME_NAME_M) continue;
      if (key && g.key && key === g.key) { hit = g; break; }        // 같은 이름 — 같은 건물·같은 곳
      if (key && g.key && mapNameAlike(key, g.key) && d <= MAP_SAME_SPOT_M) { hit = g; break; }
      // 숙소 자동 핀·숙소 일정 카드 — 이름이 조금 달라도 사실상 한 건물이면 하나로
      if (hotel && g.hotel && d <= MAP_SAME_HOTEL_M
        && (mapNameAlike(key, g.key) || !key || !g.key || d <= 8)) { hit = g; break; }
      if (!key && !g.key && d <= 10) { hit = g; break; }
    }
    if (!hit) {
      hit = { ll: [p.ll[0], p.ll[1]], key, hotel, entries: [], indexes: [], nums: [] };
      groups.push(hit);
    }
    hit.indexes.push(idx);
    hit.entries.push(p);
    if (p.num != null) hit.nums.push(p.num);
    if (hotel) hit.hotel = true;
  });
  return groups;
}

export let leafletMap = null;
export let dayMapPts = [];
export let dayMapPopupAt = 0;

export function renderDayMap() {
  const mapEl = document.getElementById("day-map");
  if (!mapEl) return;
  ensureMapEngine();
  if (!mapEngineUsable()) return;
  // 숨은 탭에서는 지도를 만들지 않는다 (크기 0으로 만들면 배율·핀이 어긋난다) — 탭을 열 때 다시 그린다
  if (!mapEl.offsetWidth || !mapEl.offsetHeight) return;
  const backend = pickMapBackend();
  if (!leafletMap || leafletMap.backend !== backend || !leafletMap.alive) {
    try { if (leafletMap) leafletMap.destroy(); } catch (e) {}
    leafletMap = createMapSurface("day-map", {});
    if (!leafletMap) return;
    leafletMap.on("zoomend", () => { if (dayMapPts.length) drawDayPins(dayMapPts); });
    // 지도 카드(빈 곳)를 탭하면 큰 지도로 — 핀 말풍선을 닫는 탭은 제외
    leafletMap.on("click", () => {
      if (Date.now() - (leafletMap.lastPopupAt || 0) < 600) return;
      openBigMap(0);
    });
  }
  const dayObj = state.days.find(d => d.day === currentDay) || state.days[0];
  dayMapPts = dayMapGeoPts(dayObj);
  leafletMap.closePopup();
  leafletMap.clear();
  if (!dayMapPts.length) { leafletMap.applyDefaultView(); return; }
  // 다른 탭에 있다가 돌아온 경우 크기가 늦게 잡혀 엉뚱한 배율로 맞춰지는 것을 막는다
  leafletMap.relayout();
  leafletMap.fitBounds(dayMapPts.map(p => p.ll), { top: 26, right: 26, bottom: 26, left: 26 });
  drawDayPins(dayMapPts);
  setTimeout(() => { if (!leafletMap) return; leafletMap.relayout(); if (dayMapPts.length) drawDayPins(dayMapPts); }, 60);
}

// 하루 지도에 올릴 점 = 숙소 출발 핀 · 일정 순서대로 · 숙소 복귀 핀
// 1·2·3·4 핀 번호 = 일정 카드의 방문 번호와 같은 번호
export function dayMapGeoPts(dayObj) {
  if (!dayObj) return [];
  const stopNums = dayItemNumbers(dayObj);
  const itemPts = (dayObj.items || []).map(it => {
    if (isMemoItem(it)) return null;   // 📝 메모는 지도 핀·폴리라인에서 제외
    const ll = (typeof it.lat === "number" && typeof it.lng === "number") ? [it.lat, it.lng] : (COORD_BY_ID[it.id] || null);
    return ll ? { it, ll, num: stopNums.get(String(it.id)) } : null;
  }).filter(Boolean);
  // 🏨 숙소 자동 카드와 같은 순서로 지도 핀도 이어 준다 (아침엔 숙소에서 출발, 밤엔 숙소로 복귀)
  const startPts = [], endPts = [];
  if (dayObj.date) {
    (state.bookings || []).forEach(b => {
      if (!b || b.type !== "hotel") return;
      const c = hotelCoordsForBooking(b);
      if (!c) return;
      const s = hotelStayDates(b);
      const nm = `🏨 ${b.name || "숙소"}`;
      const inStay = s.mornings.includes(dayObj.date) || s.nights.includes(dayObj.date);
      if (!inStay) return;
      if (!bookingAutoOn(b)) {
        // 자동 동선을 꺼 둠 — 숙소 위치 핀 하나만 조용히 보여 준다
        endPts.push({ it: { place: nm, time: "", moveMode: "", hotelPin: true }, ll: [c.lat, c.lng], num: "🏨", kind: "hotelPin" });
        return;
      }
      if (s.mornings.includes(dayObj.date)) startPts.push({ it: { place: `${nm} 출발`, time: "", moveMode: "" }, ll: [c.lat, c.lng], num: "🏨", kind: "hotelStart" });
      if (s.nights.includes(dayObj.date)) endPts.push({ it: { place: `${nm} 복귀`, time: "", moveMode: "" }, ll: [c.lat, c.lng], num: "🏨", kind: "hotelEnd" });
    });
  }
  return [...startPts, ...itemPts, ...endPts];
}

// 번호 핀이 서로 가려지지 않도록, 지금 확대 수준에서 겹치는 핀만 화면상에서 조금씩 떼어 놓는다.
// 실제 위치에서 벗어나는 거리는 최대 약 330m로 묶어 두고, 확대하면 실제 좌표로 돌아간다.
export function drawDayPins(pts) {
  if (!leafletMap || !leafletMap.alive) return;
  leafletMap.clearMarkers();
  leafletMap.clearShapes();
  const list = Array.isArray(pts) ? pts : [];
  // 숙소 출발·복귀 핀과 숙소 일정 카드처럼 같은 곳은 핀 하나로
  const groups = mergeMapPoints(list);
  const shown = spreadPinPoints(leafletMap, groups.map(g => g.ll), 16);
  groups.forEach((g, gi) => {
    // 방문 시간·체류 대신 타임라인과 같은 번호 + 이동수단
    leafletMap.addMarker({
      ll: shown[gi], num: mapGroupNum(g), size: 22,
      popup: mapGroupPopupHtml(g)
    });
  });
  if (list.length > 1) {
    const at = mapGroupAt(groups, list.length);
    const path = list.map((p, i) => shown[at[i]] || p.ll);
    leafletMap.polyline(path, { color: accentColor(), weight: 3.5, dashArray: "6, 6", opacity: 0.85 });
  }
}

/* =====================================================================
   🗺️ 큰 지도 모달 + ◀ ▶ 스텝 투어 (번호·장소·할 일 스트립)
   ===================================================================== */
export let bigMap = null, bigMapPts = [], bigMapMarkers = [];
export let bigMapIdx = 0;
export let bigMapFlyToken = 0;

export function bigMapOpenPopup() {
  const mk = bigMapMarkers[bigMapIdx];
  if (mk) { try { mk.openPopup(); } catch (e) {} }
}

export function activeDayGeoPts() {
  const dayObj = state.days.find(d => d.day === currentDay) || state.days[0];
  const stopNums = dayItemNumbers(dayObj);
  return (dayObj?.items || []).map(it => {
    if (isMemoItem(it)) return null;   // 📝 메모는 큰 지도 스텝에서도 제외
    const ll = (typeof it.lat === "number" && typeof it.lng === "number") ? [it.lat, it.lng] : (COORD_BY_ID[it.id] || null);
    return ll ? { it, ll, num: stopNums.get(String(it.id)) } : null;
  }).filter(Boolean);
}

export function bigMapDetailHtml(p, idx, total) {
  const it = p.it;
  const menus = Array.isArray(it.menus) ? it.menus.filter(m => Number(m.qty) > 0) : [];
  const menuTxt = menus.length ? menus.map(m => `${m.name}×${m.qty}`).join(" · ") : "";
  const doParts = [];
  if (it.memo) doParts.push(it.memo);
  if (menuTxt) doParts.push(`🍴 ${menuTxt}`);
  if (it.moveMode) doParts.push(`🚶 ${it.moveMode}${it.moveMin ? ` (${it.moveMin}분)` : ""}`);
  // 방문 시간·체류는 적지 않는다 — 타임라인·핀과 같은 1·2·3·4 번호와 경비만
  const sub = it.costTotal ? fmt(it.costTotal) : "";
  return `
        <div class="bm-top">
          <span class="bm-step">${p.num != null ? p.num : idx + 1} / ${total}</span>
          <span class="bm-place">${escapeAttr(it.place || "")}</span>
        </div>
        ${sub ? `<div class="bm-sub">${escapeAttr(sub)}</div>` : ""}
        <div class="bm-do">${escapeAttr(doParts.join(" · ") || "메모 없음")}</div>`;
}

export function drawBigPins() {
  if (!bigMap || !bigMap.alive) return;
  bigMap.clearMarkers();
  bigMap.clearShapes();
  // 같은 장소는 핀 하나로 — 스텝(◀ ▶)은 일정 순서 그대로 같은 핀을 가리킨다
  const groups = mergeMapPoints(bigMapPts);
  const at = mapGroupAt(groups, bigMapPts.length);
  const activeGroup = bigMapPts.length ? at[Math.max(0, Math.min(bigMapPts.length - 1, bigMapIdx))] : -1;
  bigMapMarkers = new Array(bigMapPts.length).fill(null);
  groups.forEach((g, gi) => {
    const active = gi === activeGroup;
    const mk = bigMap.addMarker({
      ll: g.ll, num: mapGroupNum(g), size: active ? 28 : 22, active,
      popup: mapGroupPopupHtml(g), zIndexOffset: active ? 1000 : 0
    });
    g.indexes.forEach(i => { bigMapMarkers[i] = mk; });
  });
  if (bigMapPts.length > 1) {
    const path = bigMapPts.map((p, i) => groups[at[i]] ? groups[at[i]].ll : p.ll);
    bigMap.polyline(path, { color: accentColor(), weight: 3.5, dashArray: "6, 6", opacity: 0.85 });
  }
}

export function bigMapGoto(idx, fly = true) {
  if (!bigMapPts.length) return;
  bigMapIdx = Math.max(0, Math.min(bigMapPts.length - 1, idx));
  const p = bigMapPts[bigMapIdx];
  const info = document.getElementById("big-map-info");
  if (info) info.innerHTML = bigMapDetailHtml(p, bigMapIdx, bigMapPts.length);
  const prev = document.getElementById("big-prev");
  const next = document.getElementById("big-next");
  if (prev) prev.disabled = bigMapIdx === 0;
  if (next) next.disabled = bigMapIdx === bigMapPts.length - 1;
  if (!bigMap) return;
  if (fly) {
    // fly가 끝난 뒤(zoomend 재그리기 포함)에 활성 핀 말풍선을 연다
    bigMapFlyToken++;
    const token = bigMapFlyToken;
    let done = false;
    const finish = () => {
      if (done || token !== bigMapFlyToken) return;
      done = true;
      drawBigPins();
      bigMapOpenPopup();
    };
    bigMap.flyTo(p.ll, 15);
    bigMap.once("moveend", finish);
    setTimeout(finish, 1150);
    drawBigPins();
    return;
  }
  drawBigPins();
  setTimeout(bigMapOpenPopup, 80);
}

export function bigMapStep(delta) { bigMapGoto(bigMapIdx + delta, true); }

export function openBigMap(startIdx = 0) {
  ensureMapEngine();
  if (!mapEngineUsable()) {
    if (mapEngineLoading()) return alert("지도를 불러오는 중이에요. 잠시 후 다시 눌러 주세요.");
    return alert("지도를 아직 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
  const pts = activeDayGeoPts();
  if (!pts.length) return alert("이 날은 위치가 잡힌 장소가 없어서 큰 지도를 열 수 없어요.\n장소 수정에서 위치를 지정하면 크게 보기와 화살표 투어가 됩니다.");
  bigMapPts = pts;
  bigMapIdx = Math.max(0, Math.min(pts.length - 1, startIdx));
  const dayObj = state.days.find(d => d.day === currentDay) || state.days[0];
  const titleEl = document.getElementById("big-map-title");
  if (titleEl) titleEl.textContent = `🗺️ ${dayObj?.label || currentDay + "일차"} 동선 · ${bigMapPts.length}곳`;
  document.getElementById("big-map-modal").classList.add("open");
  // 모달이 화면에 붙은 직후 크기를 먼저 확정한다 (0 크기로 지도를 만들면 배율이 틀어진다)
  void document.getElementById("big-map-canvas").offsetHeight;
  const backend = pickMapBackend();
  if (!bigMap || bigMap.backend !== backend || !bigMap.alive) {
    try { if (bigMap) bigMap.destroy(); } catch (e) {}
    bigMap = createMapSurface("big-map-canvas", { center: [35.15, 129.11], zoom: 13 });
    if (!bigMap) return;
    bigMap.on("zoomend", () => { if (bigMapPts.length) drawBigPins(); });
  }
  setTimeout(() => {
    try {
      bigMap.relayout();
      document.getElementById("big-map-info").innerHTML = bigMapDetailHtml(bigMapPts[bigMapIdx], bigMapIdx, bigMapPts.length);
      const prev = document.getElementById("big-prev");
      const next = document.getElementById("big-next");
      if (prev) prev.disabled = bigMapIdx === 0;
      if (next) next.disabled = bigMapIdx === bigMapPts.length - 1;
      if (bigMapPts.length > 1) bigMap.fitBounds(bigMapPts.map(p => p.ll), { top: 40, right: 40, bottom: 40, left: 40, maxZoom: 16 });
      else bigMap.setView(bigMapPts[0].ll, 15);
      drawBigPins();
      setTimeout(bigMapOpenPopup, 260);
    } catch (e) { console.warn("big map open", e); }
  }, 90);
}

export function closeBigMap() {
  const el = document.getElementById("big-map-modal");
  if (el) el.classList.remove("open");
  if (bigMap) bigMap.closePopup();
}

document.addEventListener("keydown", (e) => {
  const el = document.getElementById("big-map-modal");
  if (!el || !el.classList.contains("open")) return;
  if (e.key === "ArrowRight") { e.preventDefault(); bigMapStep(1); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); bigMapStep(-1); }
  else if (e.key === "Escape") closeBigMap();
});