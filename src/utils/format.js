// @module src/utils/format.js
// 문자열·금액·이스케이프 공통 유틸
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.



export const fmt = (n) => "₩" + Math.round(Number(n) || 0).toLocaleString("ko-KR");

/* 이동수단 이름으로 아이콘 고르기 (일정 카드 이동 줄) */
export function moveIconOf(mode) {
  const t = String(mode || "");
  if (/택시/.test(t)) return "🚕";
  if (/지하철|버스|전철|환승|대중교통/.test(t)) return "🚇";
  if (/KTX|SRT|기차|열차|항공|비행|페리|크루즈/.test(t)) return "🚆";
  if (/자전거|바이크/.test(t)) return "🚲";
  if (/차량|렌터카|자가용/.test(t)) return "🚗";
  return "🚶";
}

export function escapeHtmlText(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* =====================================================================
   공통 유틸 · 여행 기온 · 플랜 B 문구
   ===================================================================== */
export function escapeAttr(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function fmtStamp(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}