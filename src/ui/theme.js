// @module src/ui/theme.js
// 테마 색상 — 2026-12 리뉴얼: 기본은 '크림톤 트래블 저널'(리넨 크림 + 테라코타)
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { saveState } from "../state/store.js";
import { getViewMode, syncViewModeButtons } from "./viewMode.js";



/* =====================================================================
   🎨 테마 프리셋 — 배경(종이) 색까지 함께 바뀐다
   · 기본(크림 테라코타): #faf5ec 종이 + #c85a32 테라코타
   · 나머지 프리셋은 기존 색감(오션·로즈·민트·라벤더·선셋·차콜)을 종이 톤으로 옮긴 것
   ===================================================================== */
export const DEFAULT_THEME = "#c85a32";
export const THEME_PRESETS = {
  "#c85a32": { name: "크림 테라코타", bg: "#faf5ec", surface: "#fffdf9", s2: "#f2e9db", washA: "#fbe8cf", washB: "rgba(200,90,50,0.16)" },
  "#0284c7": { name: "오션 블루", bg: "#eef4fb", surface: "#ffffff", s2: "#e3eef8", washA: "#dceeff", washB: "rgba(2,132,199,0.16)" },
  "#ec4899": { name: "로즈 핑크", bg: "#fdf0f5", surface: "#fffdfd", s2: "#fbe1eb", washA: "#ffe2ef", washB: "rgba(236,72,153,0.14)" },
  "#10b981": { name: "민트 그린", bg: "#eefaf4", surface: "#fdfffe", s2: "#dff3ea", washA: "#d6f5e7", washB: "rgba(16,185,129,0.14)" },
  "#8b5cf6": { name: "라벤더", bg: "#f5f1fe", surface: "#fffdff", s2: "#ece4fc", washA: "#e9e0fd", washB: "rgba(139,92,246,0.14)" },
  "#f97316": { name: "선셋 피치", bg: "#fff3e9", surface: "#fffdfb", s2: "#ffe9d8", washA: "#ffe3ca", washB: "rgba(249,115,22,0.15)" },
  "#334155": { name: "모노 차콜", bg: "#f1f3f6", surface: "#ffffff", s2: "#e6eaf0", washA: "#e3e8ef", washB: "rgba(51,65,85,0.14)" }
};

/* Theme Color, Trips Modal, Guided New Trip & Route AI */
// 지도 동선·핀 색 — 지금 테마의 포인트 색을 그대로 쓴다
export function accentColor() {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--ocean").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v;
  } catch (e) {}
  return DEFAULT_THEME;
}
export function hexToRgba(hex, alpha) {
  const h = String(hex || "").replace("#", "");
  if (h.length !== 6) return `rgba(200, 90, 50, ${alpha})`;
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
export function mixHex(hex, targetHex, ratio) {
  const h1 = hex.replace("#", ""), h2 = targetHex.replace("#", "");
  if (h1.length !== 6) return hex;
  const r1 = parseInt(h1.slice(0,2), 16), g1 = parseInt(h1.slice(2,4), 16), b1 = parseInt(h1.slice(4,6), 16);
  const r2 = parseInt(h2.slice(0,2), 16), g2 = parseInt(h2.slice(2,4), 16), b2 = parseInt(h2.slice(4,6), 16);
  const r = Math.round(r1 * (1 - ratio) + r2 * ratio);
  const g = Math.round(g1 * (1 - ratio) + g2 * ratio);
  const b = Math.round(b1 * (1 - ratio) + b2 * ratio);
  return "#" + [r, g, b].map(x => x.toString(16).padStart(2, "0")).join("");
}
// 테마 칩 표시 — ⚙️ 설정 모달에서 지금 고른 색에만 링을 두른다 (상단 미니 팔레트는 없음)
export function syncPaletteDots(base) {
  const now = String(base || DEFAULT_THEME).toLowerCase();
  document.querySelectorAll(".theme-chip[data-pc]").forEach((dot) => {
    const pc = String(dot.getAttribute("data-pc") || "").toLowerCase();
    dot.classList.toggle("on", pc === now);
    dot.setAttribute("aria-pressed", pc === now ? "true" : "false");
  });
}
// 예전에 저장된 색이 팔레트에 없는 '무채색'(#000000 등)이면 색을 고른 것으로 보지 않고 기본 크림으로 되돌린다
export function normalizeThemeColor(hex) {
  const base = /^#[0-9a-fA-F]{6}$/.test(hex || "") ? hex : DEFAULT_THEME;
  if (THEME_PRESETS[String(base).toLowerCase()]) return base;
  const h = base.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  return (max - min) <= 10 ? DEFAULT_THEME : base;
}
export function applyThemeColor(hex) {
  const base = /^#[0-9a-fA-F]{6}$/.test(hex || "") ? hex : DEFAULT_THEME;
  const root = document.documentElement.style;
  root.setProperty("--ocean", base);
  root.setProperty("--ocean-dark", mixHex(base, "#000000", 0.2));
  root.setProperty("--ocean-light", mixHex(base, "#ffffff", 0.84));
  root.setProperty("--ocean-soft", mixHex(base, "#ffffff", 0.92));
  root.setProperty("--ocean-border", mixHex(base, "#ffffff", 0.72));
  // 🖼️ 배경(종이)도 같은 색감으로 — 기본은 크림, 다른 색은 그 색의 아주 옅은 톤
  const preset = THEME_PRESETS[String(base).toLowerCase()];
  if (preset) {
    root.setProperty("--bg", preset.bg);
    root.setProperty("--surface", preset.surface);
    root.setProperty("--surface-2", preset.s2 || mixHex(base, "#ffffff", 0.9));
    root.setProperty("--surface-3", mixHex(base, "#ffffff", 0.94));
    root.setProperty("--paper-wash-a", preset.washA);
    root.setProperty("--paper-wash-b", preset.washB);
  } else {
    // 직접 고른 색은 '포인트 색'만 바꾼다 — 종이(크림) 톤은 그대로 두어 저널 느낌을 지킨다
    root.removeProperty("--bg");
    root.removeProperty("--surface");
    root.removeProperty("--surface-2");
    root.removeProperty("--surface-3");
    root.removeProperty("--paper-wash-a");
    root.removeProperty("--paper-wash-b");
  }
  document.body && document.body.setAttribute("data-theme", String(base).toLowerCase());
  syncPaletteDots(base);
  const picker = document.getElementById("theme-custom-picker");
  if (picker) picker.value = base;
}
export function openThemeModal() {
  const picker = document.getElementById("theme-custom-picker");
  if (picker) picker.value = state.meta?.themeColor || DEFAULT_THEME;
  try { syncViewModeButtons(getViewMode()); } catch (e) { console.warn(e); }
  document.getElementById("theme-modal").classList.add("open");
}
export function closeThemeModal() { document.getElementById("theme-modal").classList.remove("open"); }
export function selectThemeColor(hex, persist = true) {
  if (!state.meta) state.meta = {};
  state.meta.themeColor = hex;
  applyThemeColor(hex);
  if (persist) saveState();
}
