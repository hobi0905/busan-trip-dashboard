// @module src/services/transitProxy.js
// 카카오 대중교통 프록시 호출과 경로 요약
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { escapeHtmlText } from "../utils/format.js";
import { cleanPlaceName, findSavedPlaceByName, normalizePlaceKey } from "./places.js";
import { isDomesticTrip } from "./kakaoMap.js";
import { applyRouteFareToCost, clearAutoRouteCost, placeEditMode } from "../ui/placeModal.js";



/* =====================================================================
   🚌 '이동' 모드 — 카카오맵 기준 대중교통 3개 루트 자동 추천
   · 출발·도착 좌표가 모두 잡히면(검색 선택·저장 거점·예약 호텔 칩) 바로 조회한다
   · 1순위는 가장 빨리 도착하는 경로, 2~3순위는 카카오가 그 뒤로 보여 준 순서
   · 국내 여행에서만 부른다 — 해외는 기존 동작 그대로 (카카오 대중교통 미호출)
   ===================================================================== */
export const KAKAO_TRANSIT_PROXY = "https://lnmjpktrrpxgolaetlap.supabase.co/functions/v1/kakao-transit";
export const PM_TRANSIT_CACHE = new Map();
export let pmTransitRoutes = [];             // 지금 화면에 뜬 추천 3개
export let pmTransitPick = -1;               // 선택한 카드 (없으면 -1)
export let pmTransitKey = "";            // 조회 디바운스

export function pmCoordOf(v) {
  if (!v) return null;
  const lat = Number(v.lat), lng = Number(v.lng);
  if (!isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) return null;
  return { lat, lng, name: String(v.name || "") };
}

// 출발·도착 중 한 쪽이 정해졌을 때 — 검색 선택·저장 거점 칩·예약 호텔 칩이 모두 이 길로 들어온다
export function setRouteEndpointCoord(side, coord) {
  const c = pmCoordOf(coord);
  if (side === "from") pmFromCoord = c; else pmToCoord = c;
  scheduleRouteRecommend();
}

// 이름을 직접 고쳐 쳤거나 지웠을 때 — 그 쪽 좌표는 버리고 다시 맞춘다
// (저장 거점·일정 장소에 있는 이름이면 검색 없이 그 위치를 그대로 쓴다)
export function onRouteEndpointEdited(side) {
  if (side === "from") pmFromCoord = null; else pmToCoord = null;
  const el = document.getElementById(side === "from" ? "pm-from" : "pm-to");
  const local = el ? pmLocalEndpointCoords(el.value) : null;
  if (local) { if (side === "from") pmFromCoord = local; else pmToCoord = local; }
  scheduleRouteRecommend();
}

export function scheduleRouteRecommend() {
  if (pmTransitTimer) { clearTimeout(pmTransitTimer); pmTransitTimer = null; }
  if (placeEditMode !== "route") return;
  if (!isDomesticTrip() || !pmCoordOf(pmFromCoord) || !pmCoordOf(pmToCoord)) {
    pmTransitSeq++;                    // 진행 중이던 조회 결과는 버린다
    pmTransitRoutes = []; pmTransitPick = -1; pmTransitKey = "";
    pmTransitNotice("");
    return;
  }
  pmTransitTimer = setTimeout(() => { pmTransitTimer = null; loadRouteRecommendations(); }, 220);
}

// 모달을 다시 열거나 모드를 바꿀 때 — 이전 출발·도착·카드가 남지 않게 모두 지운다
export function resetPmTransitRoute() {
  pmTransitSeq++;
  if (pmTransitTimer) { clearTimeout(pmTransitTimer); pmTransitTimer = null; }
  pmFromCoord = null; pmToCoord = null;
  pmTransitRoutes = []; pmTransitPick = -1; pmTransitKey = "";
  pmTransitNotice("");
  clearAutoRouteCost();
}

export function pmTransitNotice(text, tone, opts = {}) {
  const box = document.getElementById("pm-transit-box");
  if (!box) return;
  if (!text) { box.style.display = "none"; box.innerHTML = ""; return; }
  box.style.display = "block";
  const retry = opts.retry ? `<button type="button" class="pm-tr-retry" onclick="loadRouteRecommendations({force:true})">다시 찾기</button>` : "";
  box.innerHTML = `<div class="pm-tr-note${tone === "err" ? " err" : ""}">${escapeHtmlText(text)}${retry}</div>`;
}

// 이름만 남은 출발·도착도 저장 거점·일정 장소에서 조용히 좌표를 찾는다 (네트워크 호출 없음)
export function pmLocalEndpointCoords(name) {
  const nm = cleanPlaceName(name) || String(name || "").trim();
  const key = normalizePlaceKey(nm);
  if (!key) return null;
  const sp = findSavedPlaceByName(nm);
  if (sp && isFinite(Number(sp.lat)) && isFinite(Number(sp.lng))) {
    return { lat: Number(sp.lat), lng: Number(sp.lng), name: nm };
  }
  let hit = null;
  (state.days || []).forEach(d => (d.items || []).forEach(it => {
    if (hit) return;
    if (it.fromPlace || it.toPlace || /→/.test(String(it.place || ""))) return;   // 이동 카드는 건너뛴다
    if (typeof it.lat !== "number" || typeof it.lng !== "number") return;
    const k = normalizePlaceKey(cleanPlaceName(it.place) || it.place);
    if (k && (k === key || k.includes(key) || key.includes(k))) hit = { lat: it.lat, lng: Number(it.lng), name: nm };
  }));
  return hit;
}

export async function loadRouteRecommendations(opts = {}) {
  const box = document.getElementById("pm-transit-box");
  if (!box) return;
  if (placeEditMode !== "route" || !isDomesticTrip()) { pmTransitNotice(""); return; }
  const from = pmCoordOf(pmFromCoord), to = pmCoordOf(pmToCoord);
  if (!from || !to) { pmTransitNotice(""); return; }
  const key = `${from.lat.toFixed(5)},${from.lng.toFixed(5)}>${to.lat.toFixed(5)},${to.lng.toFixed(5)}`;
  const cached = PM_TRANSIT_CACHE.get(key);
  if (cached) {
    const sameList = key === pmTransitKey && cached.length === pmTransitRoutes.length;
    pmTransitKey = key; pmTransitRoutes = cached.slice();
    if (!sameList) { pmTransitPick = -1; clearAutoRouteCost(); }   // 다른 구간이면 앞서 넣은 금액도 지운다 (같은 구간을 다시 띄울 땐 고른 카드·금액 그대로)
    if (cached.length) renderRouteRecommendations();
    else pmTransitNotice("이 출발·도착으로는 대중교통 경로를 찾지 못했어요. 가까운 역·정류장 이름으로 바꿔 보세요.", "", { retry: true });
    return;
  }
  if (!opts.force && key === pmTransitKey && pmTransitRoutes.length) { renderRouteRecommendations(); return; }
  const seq = ++pmTransitSeq;
  pmTransitKey = key;
  pmTransitRoutes = []; pmTransitPick = -1;
  if (pmTransitTimer) { clearTimeout(pmTransitTimer); pmTransitTimer = null; }   // 예약된 재조회가 뒤늦게 또 돌지 않게
  clearAutoRouteCost();   // 새 구간을 찾기 시작했으니 앞서 넣어 둔 루트 요금은 지운다
  pmTransitNotice("🚌 대중교통 루트 찾는 중...");
  let data = null;
  try {
    data = await fetchKakaoTransit(from, to);
  } catch (e) {
    if (seq !== pmTransitSeq || placeEditMode !== "route") return;
    pmTransitNotice("대중교통 루트를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.", "err", { retry: true });
    return;
  }
  if (seq !== pmTransitSeq || placeEditMode !== "route") return;   // 그새 출발·도착이 바뀌었다
  const list = pickTopTransitRoutes(data);
  if (list.length) PM_TRANSIT_CACHE.set(key, list);   // 빈 결과·오류는 캐시하지 않는다 (다시 시도할 수 있게)
  pmTransitRoutes = list;
  pmTransitPick = -1;
  if (!list.length) {
    pmTransitNotice("이 출발·도착으로는 대중교통 경로를 찾지 못했어요. 가까운 역·정류장 이름으로 바꿔 보세요.", "", { retry: true });
    return;
  }
  renderRouteRecommendations();
}

// 카카오 대중교통 길찾기 프록시 (국내 주소→좌표는 이미 위에서 확인됨)
export async function fetchKakaoTransit(from, to) {
  const body = JSON.stringify({
    start_x: from.lng, start_y: from.lat, end_x: to.lng, end_y: to.lat,
    s_name: String(from.name || "").trim() || "출발지",
    e_name: String(to.name || "").trim() || "도착지"
  });
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, 12000) : null;
  try {
    const res = await fetch(KAKAO_TRANSIT_PROXY, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      ...(ctrl ? { signal: ctrl.signal } : {})
    });
    if (!res || !res.ok) throw new Error("대중교통 조회 실패 " + (res && res.status));
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// 🥇 가장 빨리 도착하는 경로 1개 + 카카오가 그 뒤로 보여 준 순서 2개 = 최대 3개
export function pickTopTransitRoutes(data) {
  const routes = Array.isArray(data && data.routes) ? data.routes : [];
  if (!routes.length || (data.status && data.status !== "OK")) return [];
  let bestIdx = -1, bestTime = Infinity;
  routes.forEach((r, i) => {
    const t = Number(r && r.properties && r.properties.totalTime);
    if (isFinite(t) && t > 0 && t < bestTime) { bestTime = t; bestIdx = i; }
  });
  if (bestIdx < 0) return [];
  const ordered = [routes[bestIdx]].concat(routes.filter((r, i) => i !== bestIdx));
  const seen = new Set();
  const out = [];
  ordered.forEach(r => {
    if (!r || !r.properties) return;
    const sig = transitRouteSignature(r);
    if (seen.has(sig)) return;        // 같은 노선·같은 환승이면 한 번만 (안내가 겹치지 않게)
    seen.add(sig);
    out.push(r);
  });
  return out.slice(0, 3);
}

// 도보를 뺀 실제 탑승 구간만 뽑는다 (지하철·버스·기차 등)
export function transitRideSteps(route) {
  const steps = Array.isArray(route && route.steps) ? route.steps : [];
  return steps.map(s => (s && s.properties) || {}).filter(p => {
    const t = String(p.type || "");
    if (!t) return Boolean(p.guidance);
    return !/WALK|도보/i.test(t);
  });
}

// '간선 271외 3대 (홍대입구역(중) > 종로1가.종각역)' → '간선 271 (홍대입구역 > 종로1가.종각역)'
export function cleanTransitGuidance(g) {
  return String(g || "")
    .replace(/외\s*\d+\s*대/g, "")
    .replace(/\(중\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function transitRouteLegs(route) {
  const legs = transitRideSteps(route)
    .map(p => cleanTransitGuidance(p.guidance || ((p.vehicles && p.vehicles[0] && p.vehicles[0].name) || "")))
    .filter(Boolean);
  return [...new Set(legs)];
}

export function transitRouteSignature(route) {
  const p = (route && route.properties) || {};
  return [String(p.type || ""), Number(p.transfers) || 0, transitRouteLegs(route).join(">")].join("|");
}

export function transitRouteMinutes(route) {
  const t = Number(route && route.properties && route.properties.totalTime);
  return isFinite(t) && t > 0 ? Math.max(1, Math.round(t / 60)) : 0;
}

export function transitFareText(fare) {
  if (!fare) return "";
  const won = (v) => Math.round(Number(v) || 0).toLocaleString("ko-KR");
  if (isFinite(Number(fare.value)) && Number(fare.value) > 0) return `${won(fare.value)}원`;
  const min = Number(fare.min), max = Number(fare.max);
  if (isFinite(min) && isFinite(max) && max > 0) {
    if (min <= 0) return `최대 ${won(max)}원`;
    return min === max ? `${won(min)}원` : `${won(min)}~${won(max)}원`;
  }
  return "";
}

// 카카오가 주는 요금은 1인 기준 — 금액 칸에 넣을 대표 금액(1인)을 고른다
// (value가 있으면 그 값, 범위 요금이면 max, 그것도 없으면 min, 무료·미상이면 0)
export function transitFareAmount(fare) {
  if (!fare) return 0;
  const pick = (v) => { const n = Number(v); return isFinite(n) && n > 0 ? Math.round(n) : 0; };
  return pick(fare.value) || pick(fare.max) || pick(fare.min) || 0;
}

// 일정 금액 칸(#pm-cost)은 여행 인원 전체의 총액 기준 — 화면 표시도 이 인원수로 1인 금액을 나눈다
export function placeCostTravelers() {
  return Math.max(1, Number(state && state.meta && state.meta.travelers) || 2);
}

// 이동수단 칸에 들어갈 한 줄 — '2호선 (홍대입구 > 을지로입구) · 약 19분'
export function transitMoveText(route) {
  const legs = transitRouteLegs(route);
  const mins = transitRouteMinutes(route);
  const head = legs.length ? legs.join(" → ") : "대중교통";
  return mins ? `${head} · 약 ${mins}분` : head;
}

export function routeCardBadge(i) { return i === 0 ? "빠른 도착" : `추천 ${i + 1}`; }

export function renderRouteRecommendations() {
  const box = document.getElementById("pm-transit-box");
  if (!box) return;
  if (!pmTransitRoutes.length) { pmTransitNotice(""); return; }
  box.style.display = "block";
  box.innerHTML = `
        <div class="pm-tr-head">🚌 카카오맵 대중교통 <span class="hint">누르면 이동수단·금액(요금) 칸에 들어가요</span></div>
        <div class="pm-tr-list">${pmTransitRoutes.map((r, i) => routeCardHtml(r, i)).join("")}</div>`;
}

export function routeCardHtml(route, i) {
  const p = (route && route.properties) || {};
  const mins = transitRouteMinutes(route);
  const transfers = Math.max(0, Number(p.transfers) || 0);
  const fare = transitFareText(p.fare);
  const legs = transitRouteLegs(route).join(" → ") || "도보 위주";
  return `<button type="button" class="pm-tr-card${pmTransitPick === i ? " sel" : ""}" onclick="selectRouteRecommendation(${i})">
        <span class="pm-tr-top">
          <span class="pm-tr-badge">${routeCardBadge(i)}</span>
          <strong class="pm-tr-min">약 ${mins}분</strong>
          <span class="pm-tr-meta">${transfers ? `환승 ${transfers}회` : "직통"}</span>
          ${fare ? `<span class="pm-tr-meta">· 1인 ${escapeHtmlText(fare)}</span>` : ""}
          ${pmTransitPick === i ? `<span class="pm-tr-sel">✓ 선택됨</span>` : ""}
        </span>
        <span class="pm-tr-legs">${escapeHtmlText(legs)}</span>
      </button>`;
}

// 카드를 누르면 이동수단 칸과 금액(교통비) 칸에 모두 채운다 — 이후에 직접 고쳐 써도 그대로 저장된다
export function selectRouteRecommendation(i) {
  const route = pmTransitRoutes[i];
  if (!route) return;
  pmTransitPick = i;
  const move = document.getElementById("pm-move");
  if (move) {
    move.value = transitMoveText(route);
    try { move.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
  }
  applyRouteFareToCost(route);
  renderRouteRecommendations();
}