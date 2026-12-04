// @module src/ui/tabs.js
// 하단 탭 전환
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { updateDayFloatBar } from "./timeline.js";
import { leafletMap, renderDayMap } from "./dayMap.js";
import { renderHome, renderHomeMap, toggleHomeSheet } from "./home.js";
import { autoRefreshWeather } from "./weather.js";
import { profileModalMode, renderMyPageBox, renderSavedProfilesBox, setProfileMode, toggleProfileForm } from "./profile.js";
import { renderPacking } from "../domain/packing.js";
import { updatePcMetrics } from "./viewMode.js";



/* =====================================================================
   탭 전환 시 스크롤 맨 위 초기화
   하단 탭(일정·추천·경비·날씨·짐·정보·체크·마이)이나 상단 ☁️ 동기화 탭으로
   넘어갈 때마다 창 스크롤과 스크롤 가능한 컨테이너를 모두 맨 위로 되돌린다.
   ===================================================================== */
export function resetScrollToTop() {
  const apply = () => {
    try { window.scrollTo({ top: 0, left: 0, behavior: "auto" }); } catch (e) { try { window.scrollTo(0, 0); } catch (e2) {} }
    try { document.documentElement.scrollTop = 0; } catch (e) {}
    try { document.body.scrollTop = 0; } catch (e) {}
    const se = document.scrollingElement || document.documentElement;
    if (se) se.scrollTop = 0;
    // 페이지 골격·탭 패널·모달 시트 등 스크롤 컨테이너
    document.querySelectorAll(".main, .container, .app, .tab-panel, .modal-sheet, [data-scroll-container]").forEach(el => {
      if (el && el.scrollTop) el.scrollTop = 0;
    });
    // 그 안에서 실제로 스크롤된 목록·영역도 함께 초기화
    document.querySelectorAll(".tab-panel *, .modal-sheet *").forEach(el => {
      if (el.scrollTop > 0) el.scrollTop = 0;
    });
  };
  apply();
  // 탭 렌더링으로 높이가 바뀐 뒤 한 번 더 보정
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(apply);
  setTimeout(apply, 120);
}

export function openSyncTab() {
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".pcs-nav-btn").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
  document.getElementById("tab-sync")?.classList.add("active");
  resetScrollToTop();
  updateDayFloatBar();
}

/* =====================================================================
   하단 탭 6개: 일정 · 추천 · 경비 · 날씨·짐 · 정보·체크 · 마이
   ===================================================================== */
export let weatherPackingView = "weather";
export let mypageFormPrepared = false;

export function activateTab(tabId) {
  const target = document.getElementById("tab-" + tabId);
  if (!target) return;
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
  document.querySelectorAll(".pcs-nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === "tab-" + tabId));
  const isHome = tabId === "home";
  document.body.classList.toggle("home-mode", isHome);
  if (!isHome) { try { toggleHomeSheet(false); } catch (e) {} }
  resetScrollToTop();
  updateDayFloatBar();
  try { updatePcMetrics(); } catch (e) {}
  if (isHome) {
    try { renderHome(); } catch (e) { console.warn(e); }
    setTimeout(() => { try { renderHomeMap(); } catch (e) {} }, 80);
  }
  if (tabId === "timeline") {
    setTimeout(() => { try { if (leafletMap) leafletMap.invalidateSize(); renderDayMap(); } catch (e) {} }, 60);
    setTimeout(() => { try { renderDayMap(); } catch (e) {} }, 320);
  }
}

// 🌤️ 날씨·옷차림 / 🧳 짐 챙기기 — 통합 탭 안쪽 화면 전환
export function setWeatherPackingView(view, opts) {
  const next = view === "packing" ? "packing" : "weather";
  weatherPackingView = next;
  document.getElementById("wp-pane-weather")?.classList.toggle("active", next === "weather");
  document.getElementById("wp-pane-packing")?.classList.toggle("active", next === "packing");
  const wBtn = document.getElementById("wp-seg-weather");
  const pBtn = document.getElementById("wp-seg-packing");
  if (wBtn) { wBtn.classList.toggle("active", next === "weather"); wBtn.setAttribute("aria-selected", String(next === "weather")); }
  if (pBtn) { pBtn.classList.toggle("active", next === "packing"); pBtn.setAttribute("aria-selected", String(next === "packing")); }
  if (next === "packing") { try { renderPacking(); } catch (e) { console.warn(e); } }
  else { try { autoRefreshWeather(); } catch (e) { console.warn(e); } }
  if (!opts || opts.scroll !== false) resetScrollToTop();
}

// 마이페이지 시트는 한 벌만 두고, 탭 화면(#mypage-host)과 모달(#profile-modal) 사이를 옮겨 쓴다
export function mountProfileSheet(where) {
  const sheet = document.getElementById("profile-sheet");
  if (!sheet) return;
  if (where === "tab") {
    const host = document.getElementById("mypage-host");
    if (host && sheet.parentElement !== host) host.appendChild(sheet);
    sheet.classList.add("in-tab");
  } else {
    const modal = document.getElementById("profile-modal");
    if (modal && sheet.parentElement !== modal) modal.appendChild(sheet);
    sheet.classList.remove("in-tab");
  }
}

export function prepareMyPageTab() {
  mountProfileSheet("tab");
  const closeBtn = document.getElementById("prof-close-btn");
  if (closeBtn) closeBtn.style.display = "none";
  try { renderMyPageBox(); } catch (e) { console.warn(e); }
  try { renderSavedProfilesBox(); } catch (e) { console.warn(e); }
  try { setProfileMode(profileModalMode); } catch (e) { console.warn(e); }
  const formEl = document.getElementById("prof-form-box");
  const formVisible = Boolean(formEl) && formEl.style.display !== "none";
  if (!myProfile.nickname) {
    mypageFormPrepared = false;
    if (!formVisible) toggleProfileForm(true, "create");
  } else if (!mypageFormPrepared) {
    mypageFormPrepared = true;
    // 이미 프로필이 있으면 소개·취향이 먼저 보이도록 계정 관리 폼은 접어 둔다
    if (formVisible) toggleProfileForm(false);
  }
}

export function openMyPageTab() {
  prepareMyPageTab();
  activateTab("mypage");
  resetScrollToTop();
}

// 예전 코드 호환: switchTab('packing') → 통합 탭의 '🧳 짐 챙기기' 화면
export function switchTab(name) {
  const target = String(name || "");
  if (target === "packing" || target === "weather") {
    activateTab("weather-packing");
    setWeatherPackingView(target);
    return;
  }
  if (target === "weather-packing" || target === "weatherPacking") {
    activateTab("weather-packing");
    setWeatherPackingView(weatherPackingView);
    return;
  }
  if (target === "mypage") { openMyPageTab(); return; }
  if (document.getElementById("tab-" + target)) activateTab(target);
}

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    if (tab === "mypage") prepareMyPageTab();
    activateTab(tab);
    if (tab === "weather-packing") {
      if (weatherPackingView === "packing") { try { renderPacking(); } catch (e) { console.warn(e); } }
      else { try { autoRefreshWeather(); } catch (e) { console.warn(e); } }
    }
  });
});