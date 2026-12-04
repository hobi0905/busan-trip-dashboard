// @module src/ui/viewMode.js
// 화면 버전(자동/모바일/PC)과 PC 레이아웃
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { travelTimeBadgeText } from "./timeline.js";
import { leafletMap, renderDayMap } from "./dayMap.js";
import { homeMap, renderHomeMap, syncHomeRowsHidden } from "./home.js";
import { autoRefreshWeather } from "./weather.js";
import { activateTab, prepareMyPageTab, weatherPackingView } from "./tabs.js";
import { renderPacking } from "../domain/packing.js";



/* =====================================================================
   🖥️ PC 데스크톱 레이아웃 (960px 이상)
   · 좌측 사이드바의 여행 요약·활성 탭 동기화
   · 📅 일정 탭을 좌(지도·거점·3버튼) / 우(일차·타임라인·예약) 2단으로 재배치
   · 탭 전환·창 크기 변경·분기점 통과 시 Leaflet 지도 크기 보정
   960px 미만에서는 DOM을 건드리지 않으므로 기존 모바일 화면은 그대로 유지된다.
   ===================================================================== */
export function isPcWidth() { return document.body.classList.contains("view-pc"); }

/* =====================================================================
   ⚙️ 화면 버전 (자동 / 모바일 / PC)
   · '자동'      → 화면 폭 960px 기준으로 자동 전환
   · '모바일 버전' → PC에서도 모바일 화면(430px 프레임·하단 7탭·접힘 시트)
   · 'PC 버전'   → 좁은 화면에서도 PC 화면(좌측 사이드바·좌우 분할·2단)
   · 고른 값은 localStorage(tripViewMode)에 남아 새로고침해도 유지된다
   ====================================================== */
export const VIEW_MODE_KEY = "tripViewMode";

export function getViewMode() {
  try {
    const v = localStorage.getItem(VIEW_MODE_KEY);
    if (v === "mobile" || v === "pc") return v;
  } catch (e) {}
  return "auto";
}

export function resolvePcLayout(mode) {
  if (mode === "pc") return true;
  if (mode === "mobile") return false;
  return window.innerWidth >= 960;
}

export function applyViewModeClasses(mode) {
  const m = (mode === "mobile" || mode === "pc") ? mode : "auto";
  const b = document.body;
  if (!b) return false;
  const pc = resolvePcLayout(m);
  b.classList.toggle("view-force-mobile", m === "mobile");
  b.classList.toggle("view-force-pc", m === "pc");
  b.classList.toggle("view-pc", pc);
  b.classList.toggle("view-phone-frame", m === "mobile" && window.innerWidth >= 960);
  return pc;
}

export function syncViewModeButtons(mode) {
  const m = (mode === "mobile" || mode === "pc") ? mode : "auto";
  const seg = document.getElementById("view-mode-seg");
  if (seg) {
    seg.querySelectorAll("[data-view-mode]").forEach(btn => {
      const on = btn.getAttribute("data-view-mode") === m;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  const hint = document.getElementById("view-mode-hint");
  if (hint) {
    hint.textContent = m === "auto"
      ? `화면 폭 960px을 기준으로 자동 전환돼요. (지금은 ${resolvePcLayout("auto") ? "PC 화면" : "모바일 화면"})`
      : m === "mobile"
        ? "PC에서도 모바일 화면(하단 탭·접힘 시트)으로 보여요."
        : "좁은 화면에서도 PC 화면(좌측 사이드바·2단 배치)으로 보여요.";
  }
}

// 화면 버전을 바꾸고, 바뀐 폭에 맞춰 지도·레이아웃을 즉시 다시 맞춘다
export function applyViewMode(mode, opts) {
  const m = (mode === "mobile" || mode === "pc") ? mode : "auto";
  const persist = !(opts && opts.persist === false);
  applyViewModeClasses(m);
  if (persist) { try { localStorage.setItem(VIEW_MODE_KEY, m); } catch (e) {} }
  syncViewModeButtons(m);
  try { buildPcTimeline(); } catch (e) { console.warn(e); }
  try { updatePcMetrics(); } catch (e) { console.warn(e); }
  try { syncPcSidebar(); } catch (e) { console.warn(e); }
  try { syncHomeRowsHidden(); } catch (e) { console.warn(e); }
  // 바뀐 폭에 맞춰 지도 다시 그리기 — 홈 지도는 핀 위치까지 다시 맞춘다
  try { renderHomeMap(); } catch (e) { console.warn(e); }
  try { if (homeMap) homeMap.invalidateSize(); } catch (e) {}
  try { if (leafletMap) { leafletMap.invalidateSize(); renderDayMap(); } } catch (e) {}
  try { scheduleMapResize(); } catch (e) {}
}

export function setViewMode(mode) { applyViewMode(mode); }

export function pcGoTab(tab) {
  if (!tab) return;
  if (tab === "mypage") { try { prepareMyPageTab(); } catch (e) { console.warn(e); } }
  activateTab(tab);
  if (tab === "weather-packing") {
    if (weatherPackingView === "packing") { try { renderPacking(); } catch (e) { console.warn(e); } }
    else { try { autoRefreshWeather(); } catch (e) { console.warn(e); } }
  }
}

export function pcSetText(id, text) {
  const el = document.getElementById(id);
  if (el && text != null && el.textContent !== text) el.textContent = text;
}

export function syncPcSidebar() {
  if (!isPcWidth()) return;
  const m = (state && state.meta) || {};
  pcSetText("pcs-trip-title", m.title || "내 여행");
  const sd = String(m.startDate || "").replace(/-/g, ".");
  const ed = String(m.endDate || "").replace(/-/g, ".");
  pcSetText("pcs-trip-sub", sd && ed ? `${sd} ~ ${ed}` : "");
  pcSetText("pcs-dday", document.getElementById("hdr-dday")?.textContent || "");
  const days = (state && state.days) || [];
  const dayObj = days.find(d => d && d.day === currentDay) || days[0] || null;
  pcSetText("pcs-sum-move", travelTimeBadgeText(dayObj));
}

export function updatePcMetrics() {
  if (!isPcWidth()) { document.documentElement.style.removeProperty("--pc-hdr-h"); return; }
  const h = document.querySelector(".sticky-header");
  let hh = 0;
  if (h) {
    const cs = window.getComputedStyle(h);
    // 홈 탭에서는 헤더가 숨겨지므로(display:none) 높이 0으로 둔다
    if (cs.display !== "none" && cs.visibility !== "hidden") hh = Math.round(h.getBoundingClientRect().height);
  }
  document.documentElement.style.setProperty("--pc-hdr-h", `${hh}px`);
}

export let tlOrigNodes = null;

export function buildPcTimeline() {
  const panel = document.getElementById("tab-timeline");
  if (!panel) return;
  const leftSel = [".day-tabs", ".tl-map-card", ".map-action-row", ".map-help-row", "#map-hours-stamp", ".tl-edit-mode-row", "#add-btns-row", ".tl-places-row"];
  const rightSel = ["#timeline-list", "#lodging-rec-box", ".tl-foot-edit-row", ".tl-foot-row"];
  let left = panel.querySelector(".tl-pc-left");
  let right = panel.querySelector(".tl-pc-right");
  const built = Boolean(left && right);
  const wantPc = isPcWidth();

  if (wantPc && !built) {
    if (!tlOrigNodes) tlOrigNodes = Array.from(panel.children);
    left = document.createElement("div");
    left.className = "tl-pc-left";
    right = document.createElement("div");
    right.className = "tl-pc-right";
    panel.appendChild(left);
    panel.appendChild(right);
    leftSel.forEach(sel => {
      const el = panel.querySelector(sel);
      if (el && el !== left && el !== right) left.appendChild(el);
    });
    rightSel.forEach(sel => {
      const el = panel.querySelector(sel);
      if (el && el !== left && el !== right) right.appendChild(el);
    });
    scheduleMapResize();
  } else if (!wantPc && built) {
    left.remove();
    right.remove();
    (tlOrigNodes || []).forEach(n => { if (n && n.parentNode !== panel) panel.appendChild(n); });
    scheduleMapResize();
  }
}

export let pcMapTimer = null;
export function scheduleMapResize() {
  clearTimeout(pcMapTimer);
  pcMapTimer = setTimeout(() => {
    try { if (homeMap) homeMap.invalidateSize(); } catch (e) {}
    try { if (leafletMap) { leafletMap.invalidateSize(); renderDayMap(); } } catch (e) {}
  }, 90);
}

export let pcResizeTimer = null;
export function pcHandleViewportChange() {
  clearTimeout(pcResizeTimer);
  pcResizeTimer = setTimeout(() => {
    // '자동'은 폭에 따라 바뀌고, '모바일/PC 버전'은 폭이 바뀌어도 그대로 강제한다
    try { applyViewModeClasses(getViewMode()); syncViewModeButtons(getViewMode()); } catch (e) { console.warn(e); }
    try { buildPcTimeline(); } catch (e) { console.warn(e); }
    try { updatePcMetrics(); } catch (e) {}
    try { syncPcSidebar(); } catch (e) {}
    try { syncHomeRowsHidden(); } catch (e) {}
    scheduleMapResize();
  }, 150);
}