// @module src/ui/theme.js
// 테마 색상
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { saveState } from "../state/store.js";
import { getViewMode, syncViewModeButtons } from "./viewMode.js";



/* Theme Color, Trips Modal, Guided New Trip & Route AI */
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
export function applyThemeColor(hex) {
  const base = /^#[0-9a-fA-F]{6}$/.test(hex || "") ? hex : "#0284c7";
  const root = document.documentElement.style;
  root.setProperty("--ocean", base);
  root.setProperty("--ocean-dark", mixHex(base, "#000000", 0.2));
  root.setProperty("--ocean-light", mixHex(base, "#ffffff", 0.84));
  root.setProperty("--ocean-soft", mixHex(base, "#ffffff", 0.92));
  root.setProperty("--ocean-border", mixHex(base, "#ffffff", 0.72));
  const picker = document.getElementById("theme-custom-picker");
  if (picker) picker.value = base;
}
export function openThemeModal() {
  const picker = document.getElementById("theme-custom-picker");
  if (picker) picker.value = state.meta?.themeColor || "#0284c7";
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