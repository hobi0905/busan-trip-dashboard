// @module src/ui/betweenRoutes.js
// 일정 사이 구간 길찾기 커넥터
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { COORD_BY_ID } from "../config/constants.js";
import { canEdit, saveState } from "../state/store.js";
import { escapeAttr, escapeHtmlText } from "../utils/format.js";
import { cleanPlaceName, findSavedPlaceByName, normalizePlaceKey } from "../services/places.js";
import { isDomesticTrip } from "../services/kakaoMap.js";
import { viewDayFeed } from "./timeline.js";
import { showAppToast } from "./modals.js";
import { isMemoItem } from "./memo.js";
import { PM_TRANSIT_CACHE, fetchKakaoTransit, pickTopTransitRoutes, placeCostTravelers, pmCoordOf, routeCardBadge, transitFareAmount, transitFareText, transitMoveText, transitRouteLegs, transitRouteMinutes } from "../services/transitProxy.js";
import { bookingTimelineItems } from "./hotelCards.js";
import { findItemCoordsByName, geocodeByName } from "./hotelSchedule.js";



/* =====================================================================
   🧭 일정과 일정 사이 '구간 길찾기' 커넥터
   · 편집 모드: 두 일정 사이 ─── 🧭 길찾기 ─── 를 눌러 카카오 대중교통 루트 3개 중 하나를 고른다
   · 보기 모드: 저장된 구간만 '↓ 약 N분' 작은 화살표, 누르면 요금·이동수단이 펼쳐진다
   · 저장 키는 `앞일정id__뒤일정id` — 드래그로 순서가 바뀌어 인접하지 않으면 자동으로 안 보인다
     (앞 항목이 '이동'이면 그 목적지가, 뒤 항목이 '이동'이면 그 출발지가 구간의 끝이 된다)
   ===================================================================== */
export var brCtx = null;        // { day, fromId, toId, from:{name,lat,lng}, to:{...} }
export var brRoutes = [];       // 지금 모달에 뜬 루트 3개
export var brSeq = 0;           // 늦게 도착한 응답이 화면을 덮지 않게 하는 순번

export function betweenRouteKey(fromId, toId) { return `${String(fromId)}__${String(toId)}`; }

export function betweenRouteStore(dayObj, create) {
  if (!dayObj) return {};
  const cur = dayObj.betweenRoutes;
  if (!cur || typeof cur !== "object" || Array.isArray(cur)) {
    if (!create) return {};
    dayObj.betweenRoutes = {};
  }
  return dayObj.betweenRoutes;
}

export function getBetweenRoute(dayObj, fromId, toId) {
  const rec = betweenRouteStore(dayObj, false)[betweenRouteKey(fromId, toId)];
  return rec && typeof rec === "object" ? rec : null;
}

// '이동' 카드(출발 → 도착)인지 — 메모는 장소가 아니므로 제외
export function betweenIsMoveItem(it) {
  if (!it || isMemoItem(it)) return false;
  if (String(it.fromPlace || "").trim() || String(it.toPlace || "").trim()) return true;
  return /[→↔⇄]/.test(String(it.place || ""));
}

export function betweenMoveParts(it) {
  const fromPlace = String((it && it.fromPlace) || "").trim();
  const toPlace = String((it && it.toPlace) || "").trim();
  if (fromPlace || toPlace) return { from: fromPlace, to: toPlace };
  const src = String((it && it.place) || "");
  if (!/[→↔⇄]/.test(src)) return { from: "", to: "" };
  const parts = src.split(/[→↔⇄]/).map(s => s.trim());
  return { from: parts[0] || "", to: parts[1] || "" };
}

export function betweenNum(v) {
  const n = Number(v);
  return Number.isFinite(n) && n !== 0 ? n : null;
}

// 이름만 남은 장소의 좌표 — 저장 거점 → 일정 속 같은 이름 장소(좌표 있는 카드)
export function betweenCoordsByName(name) {
  const nm = cleanPlaceName(name) || String(name || "").trim();
  if (!nm) return null;
  const sp = findSavedPlaceByName(nm);
  if (sp && Number.isFinite(Number(sp.lat)) && Number.isFinite(Number(sp.lng))) return { lat: Number(sp.lat), lng: Number(sp.lng) };
  const hit = findItemCoordsByName(nm);
  if (hit && Number.isFinite(Number(hit.lat)) && Number.isFinite(Number(hit.lng))) return { lat: Number(hit.lat), lng: Number(hit.lng) };
  return null;
}

export function betweenNameKey(name) { return normalizePlaceKey(cleanPlaceName(name) || name); }

export function betweenSamePlace(a, b) {
  const ka = betweenNameKey(a), kb = betweenNameKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  return ka.length >= 3 && kb.length >= 3 && (ka.includes(kb) || kb.includes(ka));
}

// 구간 한쪽 끝 — side 'to' = 앞 일정에서 나가는 지점, 'from' = 뒤 일정에 들어가는 지점
export function betweenEndpointOf(it, side) {
  if (!it || isMemoItem(it)) return null;
  // 🏨 예약 자동 카드(숙소 출발·복귀) — 구간의 끝은 '호텔'이다 (카드 글씨의 출발·복귀는 뺄다)
  if (it.virtual && it.autoCard) {
    const name = String(it.hotelName || "").trim()
      || String(it.place || "").replace(/^🏨\s*/, "").replace(/\s*(출발|복귀)$/, "").trim();
    if (!name) return null;
    let lat = betweenNum(it.lat), lng = betweenNum(it.lng);
    if (lat == null || lng == null) { const c = betweenCoordsByName(name); if (c) { lat = c.lat; lng = c.lng; } }
    return { id: String(it.id), name, lat, lng };
  }
  if (!betweenIsMoveItem(it)) {
    const name = cleanPlaceName(it.place) || String(it.place || "").trim();
    if (!name) return null;
    let lat = betweenNum(it.lat), lng = betweenNum(it.lng);
    if (lat == null || lng == null) {
      const byId = COORD_BY_ID[it.id];
      if (Array.isArray(byId)) { lat = betweenNum(byId[0]); lng = betweenNum(byId[1]); }
    }
    if (lat == null || lng == null) { const c = betweenCoordsByName(name); if (c) { lat = c.lat; lng = c.lng; } }
    return { id: String(it.id), name, lat, lng };
  }
  const parts = betweenMoveParts(it);
  const name = side === "to" ? parts.to : parts.from;
  if (!name) return null;
  let lat = side === "to" ? (betweenNum(it.toLat) != null ? betweenNum(it.toLat) : betweenNum(it.lat)) : betweenNum(it.fromLat);
  let lng = side === "to" ? (betweenNum(it.toLng) != null ? betweenNum(it.toLng) : betweenNum(it.lng)) : betweenNum(it.fromLng);
  if ((lat == null || lng == null) && side === "to") {
    const byId = COORD_BY_ID[it.id];
    if (Array.isArray(byId)) { lat = betweenNum(byId[0]); lng = betweenNum(byId[1]); }
  }
  if (lat == null || lng == null) { const c = betweenCoordsByName(name); if (c) { lat = c.lat; lng = c.lng; } }
  return { id: String(it.id), name, lat, lng };
}

export function betweenRouteIcon(rec) {
  const t = `${(rec && rec.type) || ""} ${(rec && rec.legs) || ""} ${(rec && rec.mode) || ""}`;
  if (/SUBWAY|지하철|호선|전철/.test(t)) return "🚇";
  if (/BUS|버스|간선|지선|광역/.test(t)) return "🚌";
  if (/TRAIN|기차|KTX|SRT/.test(t)) return "🚆";
  return "🚌";
}

export function betweenRouteMinutesText(rec) {
  const m = Number(rec && rec.minutes);
  return Number.isFinite(m) && m > 0 ? `약 ${Math.round(m)}분` : "이동";
}

export function betweenFareDetailText(rec) {
  const per = Number(rec && rec.farePer) || 0;
  const n = placeCostTravelers();
  if (!(per > 0)) return "요금 정보 없음";
  const won = (v) => `${Math.round(v).toLocaleString("ko-KR")}원`;
  return n > 1 ? `1인 ${won(per)} · ${n}명 ${won(per * n)}` : `1인 ${won(per)}`;
}

export function betweenRouteModeText(rec) {
  const legs = String((rec && rec.legs) || "").trim();
  if (!legs) return String((rec && rec.mode) || "대중교통").replace(/\s*·\s*약\s*\d+분\s*$/, "");
  const transfers = Number(rec && rec.transfers) || 0;
  return `${legs} · ${transfers ? `환승 ${transfers}회` : "직통"}`;
}

// 두 카드 사이에 넣을 커넥터 한 줄 (편집 모드 버튼 / 보기 모드 화살표)
export function betweenConnectorHtml(dayObj, a, b, editing) {
  if (!dayObj || !a || !b) return "";
  const from = betweenEndpointOf(a, "to");
  const to = betweenEndpointOf(b, "from");
  if (!from || !to) return "";
  if (betweenSamePlace(from.name, to.name)) return "";   // 같은 곳이면 구간이 없다
  const rec = getBetweenRoute(dayObj, a.id, b.id);
  const key = betweenRouteKey(a.id, b.id);
  const safeKey = escapeAttr(key);
  const fromId = escapeAttr(a.id), toId = escapeAttr(b.id);
  const title = escapeAttr(`${from.name} → ${to.name}`);
  if (editing) {
    if (rec) {
      return `<div class="tl-br tl-br-edit tl-br-set" data-br-key="${safeKey}">
            <button type="button" class="tl-br-btn" title="${title} · 누르면 다른 루트로 바꿀 수 있어요" onclick="event.stopPropagation();openBetweenRouteModal('${fromId}','${toId}')">─── ${betweenRouteIcon(rec)} ${escapeHtmlText(betweenRouteMinutesText(rec))} · 변경 ───</button>
            <button type="button" class="tl-br-clear" aria-label="이 구간 길찾기 지우기" title="구간 길찾기 지우기" onclick="event.stopPropagation();clearBetweenRoute('${fromId}','${toId}')">✕</button>
          </div>`;
    }
    return `<div class="tl-br tl-br-edit" data-br-key="${safeKey}">
          <button type="button" class="tl-br-btn tl-br-empty" title="${title} 길찾기" onclick="event.stopPropagation();openBetweenRouteModal('${fromId}','${toId}')">─── 🧭 길찾기 ───</button>
        </div>`;
  }
  if (!rec) return "";
  return `<div class="tl-br tl-br-view" data-br-key="${safeKey}">
        <button type="button" class="tl-br-arrow" aria-expanded="false" title="${title}" onclick="event.stopPropagation();toggleBetweenRouteDetail(this)">↓ ${escapeHtmlText(betweenRouteMinutesText(rec))}</button>
        <div class="tl-br-detail" style="display:none;">
          <div class="tl-br-fare">💳 ${escapeHtmlText(betweenFareDetailText(rec))}</div>
          <div class="tl-br-mode">${betweenRouteIcon(rec)} ${escapeHtmlText(betweenRouteModeText(rec))}</div>
        </div>
      </div>`;
}

// 화면에 그려지는 순서에서 '위치가 있는 카드'끼리 이어 붙일 커넥터 자리 계산 (메모는 건너뛴다)
// 🏨🚆 예약 자동 카드도 한 칸으로 센다 — 호텔 다음 일정, 일정 다음 호텔 앞에도 길찾기가 생긴다
export function betweenConnectorPlan(dayObj, entries, editing) {
  const plan = new Map();
  let prev = -1;
  (entries || []).forEach((e, i) => {
    const it = e && e.it;
    if (!it || isMemoItem(it)) return;
    if (prev >= 0) {
      const html = betweenConnectorHtml(dayObj, entries[prev].it, it, editing);
      if (html) plan.set(i - 1, html);
    }
    prev = i;
  });
  return plan;
}

// 보기 모드 — 화살표를 누르면 요금·이동수단이 펼쳐지고 다시 누르면 접힌다
export function toggleBetweenRouteDetail(el) {
  const row = el && el.closest ? el.closest(".tl-br") : null;
  if (!row) return;
  const detail = row.querySelector(".tl-br-detail");
  const open = detail ? detail.style.display === "none" : false;
  if (detail) detail.style.display = open ? "block" : "none";
  row.classList.toggle("tl-br-open", open);
  if (el.setAttribute) el.setAttribute("aria-expanded", open ? "true" : "false");
}

export function renderBetweenRouteEndpoints() {
  const el = document.getElementById("br-endpoints");
  if (!el || !brCtx) return;
  el.innerHTML = `<span class="br-ep">${escapeHtmlText(brCtx.from.name)}</span><span class="br-arrow">→</span><span class="br-ep">${escapeHtmlText(brCtx.to.name)}</span>`;
}

export function brNotice(html) {
  const box = document.getElementById("br-box");
  if (box) box.innerHTML = html ? `<div class="pm-tr-note">${html}</div>` : "";
}

// 카드 id로 이 일차의 카드 찾기 — 일반 일정 + 🏨🚆 예약 자동 카드(bkvl-…) 둘 다
export function betweenDayItemExists(dayObj, id) {
  const key = String(id);
  if (((dayObj && dayObj.items) || []).some(it => String(it && it.id) === key)) return true;
  const m = /^bkvl-(.+?)-(out|ret|dep)(?:-|$)/.exec(key);
  if (!m) return false;
  return (state.bookings || []).some(b => String(b && b.id) === m[1]);
}

export function betweenItemById(dayObj, id) {
  const key = String(id);
  const real = ((dayObj && dayObj.items) || []).find(x => String(x.id) === key);
  if (real) return real;
  return bookingTimelineItems(dayObj).find(x => String(x.id) === key) || null;
}

export function openBetweenRouteModal(fromId, toId) {
  if (!canEdit()) return alert("읽기 전용 권한이라 구간 길찾기를 고를 수 없어요.");
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj) return;
  const a = betweenItemById(dayObj, fromId);
  const b = betweenItemById(dayObj, toId);
  if (!a || !b) return;
  const from = betweenEndpointOf(a, "to");
  const to = betweenEndpointOf(b, "from");
  if (!from || !to) return alert("두 일정의 위치를 찾지 못했어요. 일정에 장소를 먼저 정해 주세요.");
  brCtx = { day: dayObj.day, fromId: String(a.id), toId: String(b.id), from, to };
  brRoutes = [];
  brSeq++;
  const titleEl = document.getElementById("br-title");
  if (titleEl) titleEl.textContent = "🧭 구간 길찾기";
  renderBetweenRouteEndpoints();
  const clearBtn = document.getElementById("br-clear");
  if (clearBtn) clearBtn.style.display = getBetweenRoute(dayObj, a.id, b.id) ? "block" : "none";
  const box = document.getElementById("br-box");
  if (box) box.innerHTML = "";
  const modal = document.getElementById("between-route-modal");
  if (modal) modal.classList.add("open");
  loadBetweenRouteRoutes();
}

export function closeBetweenRouteModal() {
  brSeq++;
  const modal = document.getElementById("between-route-modal");
  if (modal) modal.classList.remove("open");
  brCtx = null;
  brRoutes = [];
}

export async function betweenGeocode(name) {
  try {
    const g = await geocodeByName(cleanPlaceName(name) || String(name || ""));
    return g && Number.isFinite(Number(g.lat)) ? { lat: Number(g.lat), lng: Number(g.lng) } : null;
  } catch (e) { return null; }
}

export async function loadBetweenRouteRoutes() {
  const box = document.getElementById("br-box");
  if (!box || !brCtx) return;
  const ctx = brCtx;
  const seq = ++brSeq;
  if (!isDomesticTrip()) {
    box.innerHTML = `<div class="pm-tr-note">🌏 해외 일정은 카카오 대중교통 루트 추천을 불러오지 않아요.</div>`;
    return;
  }
  let { from, to } = ctx;
  const hasFrom = from.lat != null && from.lng != null;
  const hasTo = to.lat != null && to.lng != null;
  if (!hasFrom || !hasTo) {
    box.innerHTML = `<div class="pm-tr-note">🔎 두 일정의 위치를 찾는 중...</div>`;
    const [fc, tc] = await Promise.all([hasFrom ? Promise.resolve(null) : betweenGeocode(from.name), hasTo ? Promise.resolve(null) : betweenGeocode(to.name)]);
    if (seq !== brSeq || brCtx !== ctx) return;
    if (fc) { from.lat = fc.lat; from.lng = fc.lng; }
    if (tc) { to.lat = tc.lat; to.lng = tc.lng; }
    if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) {
      box.innerHTML = `<div class="pm-tr-note err">두 일정 중 위치를 찾지 못한 곳이 있어요. 일정을 눌러 장소를 다시 골라 주세요.</div>`;
      return;
    }
  }
  const key = `${from.lat.toFixed(5)},${from.lng.toFixed(5)}>${to.lat.toFixed(5)},${to.lng.toFixed(5)}`;
  const cached = PM_TRANSIT_CACHE.get(key);
  if (cached) {
    brRoutes = cached.slice();
    if (brRoutes.length) renderBetweenRouteCards();
    else box.innerHTML = `<div class="pm-tr-note">이 두 일정으로는 대중교통 경로를 찾지 못했어요.</div>`;
    return;
  }
  brRoutes = [];
  box.innerHTML = `<div class="pm-tr-note">🚌 대중교통 루트 찾는 중...</div>`;
  let data = null;
  try {
    data = await fetchKakaoTransit(from, to);
  } catch (e) {
    if (seq === brSeq && brCtx === ctx) box.innerHTML = `<div class="pm-tr-note err">대중교통 루트를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</div>`;
    return;
  }
  if (seq !== brSeq || brCtx !== ctx) return;
  const list = pickTopTransitRoutes(data);
  if (list.length) PM_TRANSIT_CACHE.set(key, list);
  brRoutes = list;
  if (!list.length) {
    box.innerHTML = `<div class="pm-tr-note">이 두 일정으로는 대중교통 경로를 찾지 못했어요. 가까운 역·정류장이 있는 일정끼리 이어 보세요.</div>`;
    return;
  }
  renderBetweenRouteCards();
}

export function renderBetweenRouteCards() {
  const box = document.getElementById("br-box");
  if (!box) return;
  if (!brRoutes.length) { box.innerHTML = ""; return; }
  const dayObj = state.days.find(d => brCtx && d.day === brCtx.day);
  const cur = dayObj && brCtx ? getBetweenRoute(dayObj, brCtx.fromId, brCtx.toId) : null;
  box.innerHTML = `
        <div class="pm-tr-head">🚌 카카오맵 대중교통 <span class="hint">루트를 누르면 그 구간으로 바로 저장돼요</span></div>
        <div class="pm-tr-list">${brRoutes.map((r, i) => {
      const p = (r && r.properties) || {};
      const mins = transitRouteMinutes(r);
      const transfers = Math.max(0, Number(p.transfers) || 0);
      const fare = transitFareText(p.fare);
      const legs = transitRouteLegs(r).join(" → ") || "도보 위주";
      const isCur = Boolean(cur) && Number(cur.minutes) === mins && String(cur.legs || "") === transitRouteLegs(r).join(" → ");
      return `<button type="button" class="pm-tr-card${isCur ? " sel" : ""}" data-br-route="${i}" onclick="pickBetweenRoute(${i})">
            <span class="pm-tr-top">
              <span class="pm-tr-badge">${routeCardBadge(i)}</span>
              <strong class="pm-tr-min">약 ${mins}분</strong>
              <span class="pm-tr-meta">${transfers ? `환승 ${transfers}회` : "직통"}</span>
              ${fare ? `<span class="pm-tr-meta">· 1인 ${escapeHtmlText(fare)}</span>` : ""}
              ${isCur ? `<span class="pm-tr-sel">✓ 저장됨</span>` : ""}
            </span>
            <span class="pm-tr-legs">${escapeHtmlText(legs)}</span>
          </button>`;
    }).join("")}</div>`;
}

// 루트 하나를 누르면 그 구간으로 바로 저장하고 닫는다 (사용자 요청: "루트 하나 딱 고르고나면")
export function pickBetweenRoute(i) {
  if (!brCtx) return;
  const route = brRoutes[i];
  if (!route) return;
  const dayObj = state.days.find(d => d.day === brCtx.day);
  if (!dayObj) return;
  if (!canEdit()) return alert("읽기 전용 권한이라 저장할 수 없어요.");
  const p = (route && route.properties) || {};
  const rec = {
    minutes: transitRouteMinutes(route),
    farePer: transitFareAmount(p.fare),
    fareText: transitFareText(p.fare),
    legs: transitRouteLegs(route).join(" → "),
    transfers: Math.max(0, Number(p.transfers) || 0),
    type: String(p.type || ""),
    mode: transitMoveText(route),
    from: { name: brCtx.from.name, lat: brCtx.from.lat, lng: brCtx.from.lng },
    to: { name: brCtx.to.name, lat: brCtx.to.lat, lng: brCtx.to.lng },
    savedAt: new Date().toISOString()
  };
  const fromName = brCtx.from.name, toName = brCtx.to.name;
  betweenRouteStore(dayObj, true)[betweenRouteKey(brCtx.fromId, brCtx.toId)] = rec;
  closeBetweenRouteModal();
  saveState();
  showAppToast(`🧭 '${fromName} → ${toName}' 구간을 저장했어요 · ${betweenRouteMinutesText(rec)}`);
}

export function clearBetweenRoute(fromId, toId) {
  if (!canEdit()) return alert("읽기 전용 권한이라 구간 길찾기를 지울 수 없어요.");
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj) return;
  const store = betweenRouteStore(dayObj, false);
  const key = betweenRouteKey(fromId, toId);
  if (!store[key]) return;
  delete store[key];
  if (!Object.keys(store).length) delete dayObj.betweenRoutes;
  saveState();
  showAppToast("🧭 구간 길찾기를 지웠어요");
}

export function clearBetweenRouteFromModal() {
  if (!brCtx) return;
  const { fromId, toId } = brCtx;
  closeBetweenRouteModal();
  clearBetweenRoute(fromId, toId);
}

// '이동' 카드에도 출발·도착 좌표를 함께 보관 — 구간 길찾기·루트 재조회에 바로 쓴다
export function rememberRouteEndpointCoords(target) {
  if (!target) return;
  const fc = pmCoordOf(pmFromCoord);
  const tc = pmCoordOf(pmToCoord) || (typeof pickedLat === "number" && typeof pickedLng === "number"
    ? { lat: pickedLat, lng: pickedLng, name: "" } : null);
  if (fc) { target.fromLat = fc.lat; target.fromLng = fc.lng; } else { delete target.fromLat; delete target.fromLng; }
  if (tc) { target.toLat = tc.lat; target.toLng = tc.lng; } else { delete target.toLat; delete target.toLng; }
}

// 두 일정이 지금도 바로 옆에 붙어 있는지 (메모는 건너뛴다) — 안 붙어 있으면 구간은 없는 것으로 본다
export function betweenPairActive(dayObj, fromId, toId) {
  const list = viewDayFeed(dayObj, null).map(e => e.it);
  let prev = null;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it || isMemoItem(it)) continue;
    if (prev && String(prev.id) === String(fromId) && String(it.id) === String(toId)) return true;
    prev = it;
  }
  return false;
}

// 지운 일정의 구간 기록이 남아 경비에 유령 항목이 생기지 않게 정리
export function pruneBetweenRoutes() {
  (state.days || []).forEach(day => {
    const store = day && day.betweenRoutes;
    if (!store || typeof store !== "object" || Array.isArray(store)) return;
    Object.keys(store).forEach(key => {
      const cut = key.indexOf("__");
      if (cut < 0) { delete store[key]; return; }
      const fromId = key.slice(0, cut), toId = key.slice(cut + 2);
      if (!betweenDayItemExists(day, fromId) || !betweenDayItemExists(day, toId)) delete store[key];
    });
    if (!Object.keys(store).length) delete day.betweenRoutes;
  });
}