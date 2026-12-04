// @module src/ui/placesModal.js
// 저장 거점 관리 모달
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { canEdit, saveState } from "../state/store.js";
import { escapeAttr } from "../utils/format.js";
import { cleanPlaceName, defaultHomeCity, ensureSavedPlaces, fillSavedPlaceAddresses, krKindIcon, looksLikeCoordText, placeAddressText, placeKindMeta, placeLocationText } from "../services/places.js";
import { smartPlaceSearch } from "../services/kakaoMap.js";
import { renderAllSavedPlaceChips } from "./placeAutocomplete.js";



export function renderPlacesList() {
  const box = document.getElementById("places-list");
  if (!box) return;
  const list = ensureSavedPlaces();
  if (!list.length) {
    box.innerHTML = `<div class="sp-empty" style="padding:4px 0;">아직 저장한 거점이 없어요. 아래에서 추가하고 '일정 추가'·'교통편' 입력칸에서 눌러 쓰세요.</div>`;
    return;
  }
  box.innerHTML = list.map(p => {
    const k = placeKindMeta(p.kind);
    const nm = cleanPlaceName(p.label) || p.label || k.label;
    const rawAddr = String(p.address || "").trim();
    const addrText = String(p.roadAddress || "").trim() || (rawAddr !== nm ? rawAddr : "");
    const hasCoord = typeof p.lat === "number" && typeof p.lng === "number";
    const line2 = addrText || (hasCoord ? "📍 위치 확인됨" : (rawAddr ? "" : "주소 미입력"));
    const tag = p.auto ? `<span class="tag blue" style="font-size:10px;padding:1px 5px;margin-left:4px;">예약 연동</span>` : "";
    return `<div class="place-row">
          <div style="flex:1;min-width:0;">
            <div style="font-size:12.5px;font-weight:800;">${k.icon} ${escapeAttr(p.label || k.label)}${tag}</div>
            <div style="font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeAttr(line2)}</div>
          </div>
          ${p.auto ? "" : `<button class="btn btn-soft btn-sm" onclick="editSavedPlace('${p.id}')">✏️</button>
          <button class="btn btn-danger btn-sm" onclick="deleteSavedPlace('${p.id}')">×</button>`}
        </div>`;
  }).join("");;
}

export function openPlacesModal() {
  const list = ensureSavedPlaces();
  const hasHome = list.some(p => p.kind === "home");
  document.getElementById("place-edit-id").value = "";
  document.getElementById("place-form-title").textContent = "＋ 거점 추가";
  document.getElementById("place-kind").value = hasHome ? "station" : "home";
  document.getElementById("place-label").value = hasHome ? "" : "집";
  document.getElementById("place-address").value = hasHome ? "" : defaultHomeCity();
  savedPlacePickCoords = null;
  document.getElementById("place-search-results").innerHTML = "";
  document.getElementById("place-coord-note").textContent = "📍 위치(선택): '위치 찾기'로 고르면 지도·경로 계산에 쓰여요.";
  renderPlacesList();
  document.getElementById("places-modal").classList.add("open");
  Promise.resolve().then(() => { try { fillSavedPlaceAddresses(); } catch (e) {} });
}
export function closePlacesModal() {
  document.getElementById("places-modal").classList.remove("open");
  renderAllSavedPlaceChips();
}

export function editSavedPlace(id) {
  const pl = ensureSavedPlaces().find(p => p.id === id);
  if (!pl) return;
  document.getElementById("place-edit-id").value = pl.id;
  document.getElementById("place-form-title").textContent = "✏️ 거점 수정";
  document.getElementById("place-kind").value = pl.kind || "home";
  document.getElementById("place-label").value = pl.label || "";
  document.getElementById("place-address").value = pl.address || "";
  savedPlacePickCoords = (typeof pl.lat === "number") ? { lat: pl.lat, lng: pl.lng } : null;
  document.getElementById("place-search-results").innerHTML = "";
  document.getElementById("place-coord-note").textContent = savedPlacePickCoords
    ? "📍 저장된 위치가 있어요 · 저장하면 지도·경로에 쓰여요."
    : "📍 위치(선택): '위치 찾기'로 고르면 지도·경로 계산에 쓰여요.";
}

export async function searchSavedPlaceAddress() {
  const q = document.getElementById("place-address").value.trim();
  if (!q) return alert("주소나 장소명을 입력해 주세요.");
  const box = document.getElementById("place-search-results");
  box.innerHTML = `<div style="font-size:12px;color:var(--muted);padding:4px;">'${escapeAttr(q)}' 찾는 중...</div>`;
  try {
    const list = await smartPlaceSearch(q, { limit: 6 });
    if (!list || !list.length) {
      box.innerHTML = `<div style="font-size:12px;color:var(--muted);padding:4px;">검색 결과가 없어요. 주소를 조금 더 자세히 적어 보세요.</div>`;
      return;
    }
    window._savedPlaceResults = list;
    box.innerHTML = list.map((p, i) => `
          <div class="expense-item" style="padding:6px 4px;cursor:pointer;" onclick="pickSavedPlaceCoords(${i})">
            <div style="font-size:12px;"><strong>${krKindIcon(p.kind)} ${escapeAttr(p.name || q)}</strong>
              <div style="color:var(--muted);font-size:11px;">${escapeAttr(p.sub || "")}</div>
            </div>
            <span class="tag blue">선택</span>
          </div>`).join("");
  } catch {
    box.innerHTML = `<div style="font-size:12px;color:var(--danger);padding:4px;">검색 중 오류가 발생했어요.</div>`;
  }
}

export function pickSavedPlaceCoords(i) {
  const p = (window._savedPlaceResults || [])[i];
  if (!p) return;
  const addrText = placeAddressText(p) || String(p.name || "").trim();
  savedPlacePickCoords = { lat: parseFloat(p.lat), lng: Number(p.lng != null ? p.lng : p.lon), address: addrText, name: String(p.name || "").trim() };
  const addrEl = document.getElementById("place-address");
  if (addrText) addrEl.value = addrText;
  const pickedLabel = savedPlacePickCoords.name || addrText;
  document.getElementById("place-search-results").innerHTML = `<div style="font-size:12px;color:var(--success);padding:4px;">✓ ${pickedLabel ? `'${escapeAttr(pickedLabel)}' ` : ""}위치 확인됨</div>`;
  document.getElementById("place-coord-note").textContent = placeLocationText(addrText);
}

export function savePlaceFromModal() {
  if (!canEdit()) return alert("읽기 전용 권한이라 거점을 저장할 수 없어요.");
  const kind = document.getElementById("place-kind").value;
  const label = document.getElementById("place-label").value.trim();
  const address = document.getElementById("place-address").value.trim();
  if (!label && !address) return alert("별명이나 주소를 입력해 주세요.");
  const list = ensureSavedPlaces();
  const editId = document.getElementById("place-edit-id").value;
  let rec = editId ? list.find(p => p.id === editId) : null;
  if (!rec) {
    rec = { id: "pl-" + Date.now().toString(36), createdAt: new Date().toISOString() };
    list.push(rec);
  }
  rec.kind = kind;
  rec.label = label || placeKindMeta(kind).label;
  rec.address = address || rec.label;
  if (savedPlacePickCoords && savedPlacePickCoords.address && !looksLikeCoordText(savedPlacePickCoords.address)) {
    rec.roadAddress = savedPlacePickCoords.address;
  }
  if (savedPlacePickCoords) { rec.lat = savedPlacePickCoords.lat; rec.lng = savedPlacePickCoords.lng; }
  if (kind === "home" && rec.address) {
    state.meta = state.meta || {};
    if (!state.meta.homeCity) state.meta.homeCity = rec.address;
  }
  saveState();
  document.getElementById("place-edit-id").value = "";
  document.getElementById("place-form-title").textContent = "＋ 거점 추가";
  document.getElementById("place-label").value = "";
  document.getElementById("place-address").value = "";
  savedPlacePickCoords = null;
  document.getElementById("place-search-results").innerHTML = "";
  renderPlacesList();
  renderAllSavedPlaceChips();
}

export function deleteSavedPlace(id) {
  if (!canEdit()) return alert("읽기 전용 권한이라 거점을 삭제할 수 없어요.");
  const pl = ensureSavedPlaces().find(p => p.id === id);
  if (!pl) return;
  if (pl.auto) return alert("예약 연동 거점이에요. 🏨 숙소·🚆 교통편 예약 내역에서 지우면 여기서도 같이 사라져요.");
  if (!confirm(`'${pl.label || pl.address}' 거점을 삭제할까요?`)) return;
  state.savedPlaces = ensureSavedPlaces().filter(p => p.id !== id);
  saveState();
  renderPlacesList();
  renderAllSavedPlaceChips();
}