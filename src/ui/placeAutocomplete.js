// @module src/ui/placeAutocomplete.js
// 장소 입력 연관검색어
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { SAVED_PLACE_BOXES } from "../config/constants.js";
import { escapeAttr, escapeHtmlText } from "../utils/format.js";
import { applySavedPlace, chipsTargetFor, cleanPlaceName, ensureSavedPlaces, krGazetteerSearch, krKindIcon, nearestSubwayStation, normalizePlaceKey, placeAddressText, placeKindMeta } from "../services/places.js";
import { smartPlaceSearch } from "../services/kakaoMap.js";
import { calcTransitEstimate } from "./transitModal.js";
import { setRouteEndpointCoord } from "../services/transitProxy.js";
import { previewBookingRoute, renderBookingScheduleCoordNote } from "./hotelSchedule.js";
import { openPlacesModal } from "./placesModal.js";
import { markRecommendDestEdited, renderRouteStyleChips } from "./recommend.js";



/* =====================================================================
   🔎 모든 장소 검색칸 공통 연관검색어(자동완성) 컴포넌트
   ===================================================================== */
export const PLACE_AC_WIRED = {};
export function closeAllPlaceAutocomplete(except) {
  document.querySelectorAll(".ac-list.open").forEach(el => {
    if (except && el === except) return;
    el.classList.remove("open");
  });
}

// 이미 저장해 둔 거점 이름('집'·'호텔 OO' 등)인지 — 위치가 이미 정해져 있으니 연관검색어를 띄우지 않는다
export function isSavedPlaceNameExact(v) {
  const key = normalizePlaceKey(cleanPlaceName(v) || String(v || ""));
  if (!key) return false;
  const list = Array.isArray(state?.savedPlaces) ? state.savedPlaces : [];
  return list.some(p => p && normalizePlaceKey(cleanPlaceName(p.label) || p.label) === key);
}

// 프로그램이 값을 넣을 때(예: 거점 칩 클릭)는 자동완성을 열지 않는다
// — 칩을 눌렀을 뿐인데 '집'을 검색하는 목록이 뜨던 문제를 막는다
export function setPlaceInputValueQuiet(el, val) {
  if (!el) return;
  try { el._acCancel && el._acCancel(); } catch (e) {}      // 예약된 자동완성 조회·목록 취소
  el.dataset.acSkip = "1";
  el.value = val;
  try { el.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
  delete el.dataset.acSkip;
  closeAllPlaceAutocomplete();
}

export function attachPlaceAutocomplete(inputId, opts = {}) {
  const input = document.getElementById(inputId);
  if (!input || PLACE_AC_WIRED[inputId]) return;
  PLACE_AC_WIRED[inputId] = true;
  const wrap = document.createElement("div");
  wrap.className = "ac-wrap";
  if (input.style.flex) { wrap.style.flex = input.style.flex; input.style.flex = "1 1 auto"; }
  if (input.style.width) wrap.style.width = input.style.width;
  wrap.style.minWidth = "0";
  input.style.width = "100%";
  input.style.minWidth = "0";
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  const list = document.createElement("div");
  list.className = "ac-list";
  list.id = "ac-" + inputId;
  wrap.appendChild(list);

  let timer = null;
  let items = [];
  let activeIdx = -1;
  let lastQuery = "";

  const paint = () => {
    if (!items.length) { list.classList.remove("open"); list.innerHTML = ""; return; }
    list.innerHTML = items.map((it, i) => `
          <div class="ac-item ${i === activeIdx ? "active" : ""}" data-i="${i}">
            <span class="ac-ico">${krKindIcon(it.kind)}</span>
            <span class="ac-main">
              <span class="ac-nm">${escapeHtmlText(it.name)}</span>
              ${it.sub ? `<div class="ac-sub">${escapeHtmlText(it.sub)}</div>` : ""}
            </span>
          </div>`).join("");
    list.classList.add("open");
  };

  const pick = (it) => {
    if (!it) return;
    input.value = it.name;
    try { opts.onPick && opts.onPick(it); } catch (e) { console.warn("ac pick", e); }
    items = []; activeIdx = -1;
    list.innerHTML = ""; list.classList.remove("open");
  };

  const run = async (q, allowRemote) => {
    const local = krGazetteerSearch(q, 6);
    items = local;
    activeIdx = -1;
    if (local.length) paint(); else if (allowRemote) { list.innerHTML = `<div class="ac-empty">검색 중...</div>`; list.classList.add("open"); }
    if (!allowRemote) return;
    const remote = await smartPlaceSearch(q, { limit: 8 });
    if (lastQuery !== q) return;
    items = remote;
    paint();
    if (!items.length) {
      list.innerHTML = `<div class="ac-empty">연관검색어가 없어요. 다른 이름으로 검색해 보세요.</div>`;
      list.classList.add("open");
    }
  };

  const cancelPending = () => {
    clearTimeout(timer); timer = null;
    items = []; activeIdx = -1;
    list.innerHTML = ""; list.classList.remove("open");
  };
  input._acCancel = cancelPending;   // 거점 칩처럼 값을 프로그램으로 넣을 때 예약된 조회를 취소한다
  const acSuppressed = () => input.dataset.acSkip === "1";

  const schedule = (allowRemote) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (acSuppressed()) return;
      const q = input.value.trim();
      if (!q) { items = []; paint(); return; }
      lastQuery = q;
      run(q, allowRemote).catch(() => {});
    }, 250);
  };

  input.setAttribute("autocomplete", "off");
  input.addEventListener("input", () => {
    if (acSuppressed()) return;                     // 거점 칩으로 넣은 값 — 검색 목록을 열지 않는다
    if (isSavedPlaceNameExact(input.value)) { cancelPending(); return; }
    schedule(true);
  });
  input.addEventListener("focus", () => {
    if (acSuppressed()) return;
    if (isSavedPlaceNameExact(input.value)) { cancelPending(); return; }
    if (input.value.trim()) schedule(true);
  });
  input.addEventListener("keydown", (ev) => {
    if (!list.classList.contains("open") || !items.length) return;
    if (ev.key === "ArrowDown") { activeIdx = (activeIdx + 1) % items.length; paint(); ev.preventDefault(); }
    else if (ev.key === "ArrowUp") { activeIdx = (activeIdx - 1 + items.length) % items.length; paint(); ev.preventDefault(); }
    else if (ev.key === "Enter" && activeIdx >= 0) { ev.preventDefault(); pick(items[activeIdx]); }
    else if (ev.key === "Escape") { list.classList.remove("open"); }
  });
  list.addEventListener("mousedown", (ev) => {
    const row = ev.target.closest(".ac-item");
    if (!row) return;
    ev.preventDefault();
    pick(items[Number(row.getAttribute("data-i"))]);
  });
  input.addEventListener("blur", () => setTimeout(() => list.classList.remove("open"), 160));
}

export function attachAllPlaceAutocompletes() {
  const setPlaceCoords = (it) => {
    pickedLat = it.lat; pickedLng = it.lng;
    const q = document.getElementById("pm-search-q");
    const p = document.getElementById("pm-place");
    if (q) q.value = it.name;
    if (it && p) p.value = it.name;
  };
  const setTransitCoords = (side) => (it) => {
    const coord = { lat: it.lat, lng: it.lng, name: it.name };
    if (side === "from") trFromCoord = coord; else trToCoord = coord;
    const el = document.getElementById(side === "from" ? "tr-from" : "tr-to");
    if (el) el.value = it.name;
    if (trFromCoord && trToCoord) { try { calcTransitEstimate(); } catch (e) {} }
  };
  const setHotelCoords = (withName) => (it) => {
    bkSchedCoords = { lat: it.lat, lng: it.lng, source: `검색: ${it.name}`, address: placeAddressText(it) };
    bkSchedStation = null; bkStationLoading = false;
    const nameEl = document.getElementById("bk-name");
    if (withName && nameEl && !nameEl.value.trim()) nameEl.value = it.name;
    try { renderBookingScheduleCoordNote(); } catch (e) {}
    nearestSubwayStation(it.lat, it.lng).then(st => {
      bkStationLoading = false; bkSchedStation = st;
      try { renderBookingScheduleCoordNote(); } catch (e) {}
    }).catch(() => {});
    try { previewBookingRoute(); } catch (e) {}
  };

  // 일정 추가·장소 수정
  attachPlaceAutocomplete("pm-search-q", { onPick: setPlaceCoords });
  attachPlaceAutocomplete("pm-place", { onPick: setPlaceCoords });
  attachPlaceAutocomplete("pm-from", { onPick: (it) => {
    document.getElementById("pm-from").value = it.name;
    setRouteEndpointCoord("from", { lat: it.lat, lng: it.lng, name: it.name });
  } });
  attachPlaceAutocomplete("pm-to", { onPick: (it) => {
    document.getElementById("pm-to").value = it.name;
    pickedLat = it.lat; pickedLng = it.lng;
    setRouteEndpointCoord("to", { lat: it.lat, lng: it.lng, name: it.name });
  } });
  // 교통편 출발·도착
  attachPlaceAutocomplete("tr-from", { onPick: setTransitCoords("from") });
  attachPlaceAutocomplete("tr-to", { onPick: setTransitCoords("to") });
  // 숙소 검색·주소 검색
  attachPlaceAutocomplete("bk-sched-search", { onPick: setHotelCoords(false) });
  attachPlaceAutocomplete("bk-hotel-search-q", { onPick: setHotelCoords(true) });
  attachPlaceAutocomplete("place-address", { onPick: (it) => {
    savedPlacePickCoords = { lat: it.lat, lng: it.lng };
    const note = document.getElementById("place-coord-note");
    if (note) note.textContent = `📍 ${it.name ? `'${it.name}' ` : ""}위치 확인됨 · 저장하면 지도·경로에 쓰여요.`;
  } });
  // 새 여행·추천 목적지
  attachPlaceAutocomplete("nts-dest", {});
  attachPlaceAutocomplete("route-dest", { onPick: () => { markRecommendDestEdited("route-dest"); try { renderRouteStyleChips(); } catch (e) {} } });
  attachPlaceAutocomplete("must-dest", { onPick: () => markRecommendDestEdited("must-dest") });
  ["route-dest", "must-dest"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", () => markRecommendDestEdited(id));
  });
  attachPlaceAutocomplete("must-spot-input", {});
}
export function renderSavedPlaceChips(boxId, note) {
  const box = document.getElementById(boxId);
  if (!box) return;
  const target = chipsTargetFor(boxId);
  if (!target) return;
  const list = ensureSavedPlaces().filter(p => p && (p.address || p.label));
  const chips = list.map(p => {
    const k = placeKindMeta(p.kind);
    const name = cleanPlaceName(p.label) || p.label || k.label;
    // 예약의 객실·인원은 말풍선(툴팁)에만 남긴다 — 칸에 채워지지는 않는다
    const title = [...new Set([k.label, name, p.room, p.address && p.address !== name ? p.address : ""].filter(Boolean))].join(" · ");
    return `<button type="button" class="sp-chip" title="${escapeAttr(title)}" onclick="applySavedPlace('${p.id}','${target}')">${k.icon} ${escapeAttr(name)}</button>`;
  }).join("");
  const manage = `<button type="button" class="sp-chip sp-manage" onclick="openPlacesModal()">＋ 관리</button>`;
  box.innerHTML = `<div class="sp-chips">${note ? `<span class="sp-empty" style="color:var(--success);align-self:center;">${escapeAttr(note)}</span>` : ""}${chips || `<span class="sp-empty">저장한 거점 없음</span>`}${manage}</div>`;
}
export function focusSavedPlaceChips(boxId) {
  renderSavedPlaceChips(boxId);
}
export function renderAllSavedPlaceChips() {
  SAVED_PLACE_BOXES.forEach(id => renderSavedPlaceChips(id));
}

// =====================================================================
// 📍 저장 거점 → 장소 모달에 위치까지 바로 채우기
//    집·호텔은 이미 검색해서 등록해 둔 곳이므로, 칩을 누르면 장소명·좌표·주소가
//    한 번에 확정되고 다시 '검색'할 필요가 없다.
// =====================================================================
export function showPlacePickHint(text, tone) {
  const el = document.getElementById("pm-pick-hint");
  if (!el) return;
  if (!text) { el.style.display = "none"; el.textContent = ""; el.style.color = "var(--success)"; return; }
  el.style.display = "block";
  el.style.color = tone === "muted" ? "var(--muted)" : tone === "warn" ? "var(--danger)" : "var(--success)";
  el.textContent = text;
}