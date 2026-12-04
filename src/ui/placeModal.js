// @module src/ui/placeModal.js
// 일정 추가/장소 편집 모달과 경로 추천
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { saveState } from "../state/store.js";
import { escapeAttr } from "../utils/format.js";
import { autoAlertForItem } from "../domain/bookingAlerts.js";
import { mapSearchUrl } from "../services/mapLinks.js";
import { cleanPlaceName, findSavedPlaceByName, krKindIcon, placeAddressText, savedPlaceAddressText } from "../services/places.js";
import { smartPlaceSearch } from "../services/kakaoMap.js";
import { renderSavedPlaceChips, showPlacePickHint } from "./placeAutocomplete.js";
import { moveMinutesFromText } from "./timeline.js";
import { isMemoItem, openMemoModal } from "./memo.js";
import { placeCostTravelers, pmLocalEndpointCoords, pmTransitNotice, resetPmTransitRoute, scheduleRouteRecommend, setRouteEndpointCoord, transitFareAmount, transitFareText } from "../services/transitProxy.js";
import { rememberRouteEndpointCoords } from "./betweenRoutes.js";
import { persistHotelCoords } from "./hotelSchedule.js";
import { applyAutoBookingBadge } from "../domain/routeOptimizer.js";



export let editingPlaceId = null;
export let placeEditMode = "single";
export let searchTargetSide = "single";
// 💳 추천 루트를 눌러 금액 칸에 자동으로 넣어 둔 값 — 사용자가 직접 고쳐 적은 금액은 덮어쓰지 않는다
export let pmCostAuto = "";

export function pmCostHint(text) {
  const el = document.getElementById("pm-cost-hint");
  if (!el) return;
  el.textContent = text || "";
  el.style.display = text ? "block" : "none";
}

// 다른 구간·다른 루트로 바뀌면 자동으로 넣어 둔 금액만 지운다 (직접 적은 숫자는 그대로)
export function clearAutoRouteCost() {
  const el = document.getElementById("pm-cost");
  if (el && pmCostAuto !== "" && String(el.value || "").trim() === pmCostAuto) el.value = "";
  pmCostAuto = "";
  pmCostHint("");
}

// 고른 루트의 요금을 금액 칸에 반영 — 1인 요금 × 인원수 = 총액
export function applyRouteFareToCost(route) {
  const el = document.getElementById("pm-cost");
  if (!el) return;
  const fare = (route && route.properties && route.properties.fare) || null;
  const per = transitFareAmount(fare);
  const n = placeCostTravelers();
  const total = per > 0 ? per * n : 0;
  const cur = String(el.value || "").trim();
  const isAuto = pmCostAuto !== "" && cur === pmCostAuto;
  // 비어 있거나 0원(예전에 금액 없이 저장된 이동 카드)은 루트 요금으로 채운다
  const isBlank = cur === "" || (isFinite(Number(cur)) && Number(cur) === 0);
  if (!isBlank && !isAuto) {
    // 직접 적은 금액은 건드리지 않는다 — 비우고 다시 누르면 루트 요금으로 바뀐다
    pmCostHint("✏️ 직접 적은 금액은 그대로 둘게요 — 루트 요금으로 바꾸려면 금액 칸을 비우고 루트를 다시 눌러 주세요.");
    return;
  }
  if (total > 0) {
    el.value = String(total);
    pmCostAuto = String(total);
    const perText = transitFareText(fare) || `${per.toLocaleString("ko-KR")}원`;
    pmCostHint(n > 1
      ? `🚌 1인 ${perText} × ${n}명 = ${total.toLocaleString("ko-KR")}원 — 금액 칸에 넣었어요`
      : `🚌 ${perText} — 금액 칸에 넣었어요`);
  } else {
    el.value = "";
    pmCostAuto = "";
    pmCostHint("이 루트는 요금 정보가 없어요 — 금액 칸에 직접 적어 주세요.");
  }
}

export function setPlaceMode(mode) {
  placeEditMode = mode;
  if (mode !== "route") { pmTransitSeq++; pmTransitNotice(""); pmCostHint(""); }   // 이동 모드가 아니면 추천 카드는 접는다
  document.getElementById("pm-single-box").style.display = mode === "single" ? "block" : "none";
  document.getElementById("pm-route-box").style.display = mode === "route" ? "block" : "none";
  document.getElementById("pm-mode-single").className = mode === "single" ? "btn btn-primary btn-sm" : "btn btn-soft btn-sm";
  document.getElementById("pm-mode-route").className = mode === "route" ? "btn btn-primary btn-sm" : "btn btn-soft btn-sm";
  document.getElementById("pm-search-results").innerHTML = "";
  document.getElementById("pm-saved-single") && renderSavedPlaceChips("pm-saved-single");
  renderSavedPlaceChips("pm-saved-from");
  renderSavedPlaceChips("pm-saved-to");
}

export function openPlaceModal(itemId) {
  // 📝 메모는 시간·장소가 없는 카드라 메모 편집기로 보낸다
  if (itemId) {
    const preDay = state.days.find(d => d.day === currentDay);
    const pre = (preDay?.items || []).find(x => String(x.id) === String(itemId));
    if (isMemoItem(pre)) return openMemoModal(pre.id);
  }
  editingPlaceId = itemId;
  const dayObj = state.days.find(d => d.day === currentDay);
  const it = itemId ? dayObj?.items.find(x => x.id === itemId) : null;
  document.getElementById("place-modal-title").textContent = it ? "✏️ 장소 수정 / 검색" : "➕ 새 일정 추가";
  const isRoute = Boolean(it && (it.fromPlace || it.toPlace || (it.place && it.place.includes("→"))));
  setPlaceMode(isRoute ? "route" : "single");
  // 새로 여는 모달이니 이전에 고른 위치·진행 중이던 자동 찾기·루트 추천은 모두 버린다
  resetPmTransitRoute();
  pickedCoordSeq++;
  pickedCoordPromise = null;
  pickedAddress = "";
  showPlacePickHint("");

  if (isRoute) {
    let src = it.place || "";
    const wrapped = src.match(/^[^()]*\((.*→.*)\)\s*$/);
    if (wrapped) src = wrapped[1];
    const parts = src.split("→").map(s => s.trim().replace(/\s*(출발|도착)$/, "").replace(/\(.*?\)/g, "").trim());
    document.getElementById("pm-from").value = it.fromPlace || parts[0] || "";
    document.getElementById("pm-to").value = it.toPlace || parts[1] || "";
    // 저장해 둔 이동 일정을 다시 열면, 남아 있는 도착 좌표·거점 이름으로 추천을 바로 다시 띄운다
    pmFromCoord = pmLocalEndpointCoords(document.getElementById("pm-from").value);
    pmToCoord = (typeof it?.lat === "number" && typeof it?.lng === "number" && isFinite(it.lat) && isFinite(it.lng))
      ? { lat: it.lat, lng: Number(it.lng), name: document.getElementById("pm-to").value }
      : pmLocalEndpointCoords(document.getElementById("pm-to").value);
    scheduleRouteRecommend();
  } else {
    // 예전에 '룸타입·인원'이 섞여 저장된 장소도 편집할 때는 깨끗한 이름으로 보여 준다
    const cleanPlace = it ? (cleanPlaceName(it.place) || String(it.place || "")) : "";
    document.getElementById("pm-search-q").value = cleanPlace;
    document.getElementById("pm-place").value = cleanPlace;
  }
  document.getElementById("pm-search-results").innerHTML = "";
  document.getElementById("pm-time").value = it ? (it.time || "") : "";
  document.getElementById("pm-move").value = it ? (it.moveMode || "") : "";
  document.getElementById("pm-stay").value = it ? (it.stay || "") : "";
  document.getElementById("pm-memo").value = it ? (it.memo || "") : "";
  document.getElementById("pm-cost").value = it ? (it.costTotal ?? it.moveCost ?? 0) : "";
  // 새로 여는 모달이니 이전에 루트가 넣어 둔 금액 표시는 지운다 (기존에 저장된 금액은 그대로 둔다)
  pmCostAuto = "";
  pmCostHint("");
  document.getElementById("pm-has-menus").checked = it ? Array.isArray(it.menus) : false;
  pickedLat = it?.lat ?? null;
  pickedLng = it?.lng ?? null;
  if (typeof pickedLat === "number" && typeof pickedLng === "number") {
    pickedAddress = String(it?.addr || "").trim();
    showPlacePickHint(`📍 저장된 위치${pickedAddress ? ` · ${pickedAddress}` : ""} 그대로 사용`);
  }
  document.getElementById("place-modal").classList.add("open");
}

export function closePlaceModal() {
  pmTransitSeq++;   // 닫은 뒤에 도착한 추천 응답은 버린다
  if (pmTransitTimer) { clearTimeout(pmTransitTimer); pmTransitTimer = null; }
  document.getElementById("place-modal").classList.remove("open");
}

export async function searchPlaceOnMap(side = "single") {
  searchTargetSide = side;
  const inputId = side === "from" ? "pm-from" : side === "to" ? "pm-to" : "pm-search-q";
  const rawQ = document.getElementById(inputId).value.trim();
  const q = cleanPlaceName(rawQ) || rawQ;
  if (!q) return alert("검색할 역이나 장소명을 입력해 주세요.");
  if (q !== rawQ) document.getElementById(inputId).value = q;
  const resEl = document.getElementById("pm-search-results");
  resEl.innerHTML = `<div style="font-size:12px;color:var(--muted);padding:4px;">'${q}' 검색 중...</div>`;
  try {
    const list = await smartPlaceSearch(q, { limit: 6 });
    if (!list.length) {
      resEl.innerHTML = `<div style="font-size:12px;color:var(--muted);padding:4px;">검색 결과가 없습니다. 역 이름이나 동네명으로 검색해 보세요.</div>`;
      return;
    }
    resEl.innerHTML = list.map((p, i) => `
          <div class="expense-item" style="padding:6px 4px;cursor:pointer;" onclick="selectSearchPlace(${i})">
            <div style="font-size:12px;">
              <strong>${krKindIcon(p.kind)} ${escapeAttr(p.name || q)}</strong>
              <div style="color:var(--muted);font-size:11px;">${escapeAttr(p.sub || "")}</div>
            </div>
            <span class="tag blue">선택</span>
          </div>
        `).join("");
    window._lastPlaceResults = list;
  } catch {
    resEl.innerHTML = `<div style="font-size:12px;color:var(--danger);padding:4px;">지도 검색 중 오류가 발생했습니다.</div>`;
  }
}

export function selectSearchPlace(i) {
  const p = (window._lastPlaceResults || [])[i];
  if (!p) return;
  const pickedName = p.name || "";
  if (searchTargetSide === "from") {
    if (pickedName) document.getElementById("pm-from").value = pickedName;
    setRouteEndpointCoord("from", { lat: p.lat, lng: p.lng != null ? p.lng : p.lon, name: pickedName });
  } else if (searchTargetSide === "to") {
    if (pickedName) document.getElementById("pm-to").value = pickedName;
    pickedLat = parseFloat(p.lat);
    pickedLng = Number(p.lng != null ? p.lng : p.lon);
    setRouteEndpointCoord("to", { lat: p.lat, lng: p.lng != null ? p.lng : p.lon, name: pickedName });
  } else {
    if (pickedName) document.getElementById("pm-place").value = pickedName;
    pickedLat = parseFloat(p.lat);
    pickedLng = Number(p.lng != null ? p.lng : p.lon);
    pickedCoordSeq++;
    pickedCoordPromise = null;
    pickedAddress = placeAddressText(p);
    showPlacePickHint(`📍 선택한 위치${pickedAddress ? ` · ${pickedAddress}` : ""}`);
  }
  document.getElementById("pm-search-results").innerHTML = `<div style="font-size:12px;color:var(--success);padding:4px;">✓ ${searchTargetSide === "from" ? "출발지" : searchTargetSide === "to" ? "도착지" : "장소"} 선택됨</div>`;
}

export async function savePlaceEdit() {
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj) return;
  // 저장한 거점의 위치를 뒤에서 찾는 중이면 잠깐만 기다린다 (길게 끌지 않고, 못 찾으면 이름만 저장)
  if (pickedCoordPromise) {
    try { await Promise.race([pickedCoordPromise, new Promise(r => setTimeout(r, 4000))]); } catch (e) {}
  }
  const time = document.getElementById("pm-time").value.trim();
  const timeOk = /^\d{1,2}:\d{2}$/.test(time) ? time : "";   // 비워 두면 시간 없이 순서로만
  let place = "", fromPlace = "", toPlace = "";
  if (placeEditMode === "route") {
    const rawFrom = document.getElementById("pm-from").value.trim();
    const rawTo = document.getElementById("pm-to").value.trim();
    fromPlace = cleanPlaceName(rawFrom) || rawFrom;
    toPlace = cleanPlaceName(rawTo) || rawTo;
    if (!fromPlace || !toPlace) return alert("출발지와 도착지를 모두 입력해 주세요.");
    place = `${fromPlace} → ${toPlace}`;
  } else {
    const rawPlace = document.getElementById("pm-place").value.trim();
    place = cleanPlaceName(rawPlace) || rawPlace;
    if (!place) return alert("장소명을 입력해 주세요.");
  }
  const moveMode = document.getElementById("pm-move").value.trim();
  const stay = document.getElementById("pm-stay").value.trim();      const memo = document.getElementById("pm-memo").value.trim();
  const costVal = document.getElementById("pm-cost").value.trim();
  const costNum = costVal === "" ? null : Math.max(0, Number(costVal) || 0);
  const hasMenus = document.getElementById("pm-has-menus").checked;
  // 칩을 안 누르고 이름만 직접 쳐도, 이미 저장해 둔 집·호텔이면 그 위치를 그대로 쓴다
  if (placeEditMode !== "route" && typeof pickedLat !== "number") {
    const sp = findSavedPlaceByName(place);
    if (sp && typeof sp.lat === "number" && typeof sp.lng === "number") {
      pickedLat = sp.lat; pickedLng = sp.lng;
      if (!pickedAddress) pickedAddress = savedPlaceAddressText(sp);
    }
  }
  const mapUrl = mapSearchUrl(toPlace || place,
    typeof pickedLat === "number" ? pickedLat : undefined,
    typeof pickedLng === "number" ? pickedLng : undefined);

  // 🚶 이동 시간은 '실제로 잡힌 경우'만 — 이동수단에 적은 시간(추천 루트 '약 19분' 포함)이나
  //    이동 모드의 체류(이동 80분)에서 읽는다. 일반 장소는 이동이 없으면 0으로 둔다
  const typedMoveMin = moveMinutesFromText(moveMode) || (placeEditMode === "route" ? moveMinutesFromText(stay) : 0);

  if (editingPlaceId) {
    const it = dayObj.items.find(x => x.id === editingPlaceId);
    if (it) {
      it.time = timeOk; it.place = place; it.moveMode = moveMode; it.stay = stay; it.memo = memo; it.mapUrl = mapUrl;
      // 이동수단을 지우면 이동 시간도 없다 · 시간을 새로 적었으면 그 값 · 이동 모드에서 시간이 안 잡히면 0
      // (일반 장소 수정에서 이동수단을 그대로 두었다면 원래 값은 건드리지 않는다)
      if (!String(moveMode).trim()) it.moveMin = 0;
      else if (typedMoveMin > 0) it.moveMin = typedMoveMin;
      else if (placeEditMode === "route") it.moveMin = 0;
      if (costNum !== null) {
        it.costTotal = costNum;
        if (placeEditMode === "route") it.moveCost = costNum;
      } else if (placeEditMode === "route") {
        // 금액 칸을 비워 저장하면 교통비도 지운다 (예전 요금이 남지 않게)
        it.costTotal = 0;
        it.moveCost = 0;
      }
      if (placeEditMode === "route") { it.fromPlace = fromPlace; it.toPlace = toPlace; rememberRouteEndpointCoords(it); }
      else { delete it.fromPlace; delete it.toPlace; delete it.fromLat; delete it.fromLng; delete it.toLat; delete it.toLng; }
      if (typeof pickedLat === "number") { it.lat = pickedLat; it.lng = pickedLng; }
      if (pickedAddress && placeEditMode !== "route") it.addr = pickedAddress; else if (placeEditMode !== "route") delete it.addr;
      // 한 번 찾은 호텔 위치는 예약 거점에도 남겨 다음에 또 찾지 않게 한다
      if (typeof pickedLat === "number" && placeEditMode !== "route") persistHotelCoords(place, { lat: pickedLat, lng: pickedLng, address: pickedAddress });
      if (hasMenus && !Array.isArray(it.menus)) it.menus = [];
      if (!hasMenus) delete it.menus;
      applyAutoBookingBadge(it);
      autoAlertForItem(dayObj, it);
    }
  } else {
    const c = costNum ?? 0;
    const newItem = {
      id: "d" + currentDay + "-" + Date.now(),
      time: timeOk, place, stay, moveMode,
      // 새 일반 장소에는 이동이 없다 — '도보 10분' 기본값을 넣지 않는다
      moveMin: typedMoveMin, moveCost: placeEditMode === "route" ? c : 0, costTotal: c,
      badges: [], mapUrl, memo
    };
    if (placeEditMode === "route") { newItem.fromPlace = fromPlace; newItem.toPlace = toPlace; rememberRouteEndpointCoords(newItem); }
    if (typeof pickedLat === "number") { newItem.lat = pickedLat; newItem.lng = pickedLng; }
    if (pickedAddress && placeEditMode !== "route") newItem.addr = pickedAddress;
    if (typeof pickedLat === "number" && placeEditMode !== "route") persistHotelCoords(place, { lat: pickedLat, lng: pickedLng, address: pickedAddress });
    if (hasMenus) newItem.menus = [];
    applyAutoBookingBadge(newItem);
    autoAlertForItem(dayObj, newItem);
    dayObj.items.push(newItem);
  }
  closePlaceModal();
  saveState();
}