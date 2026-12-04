// @module src/utils/date.js
// 날짜·시간 공통 유틸
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.



export function fmtMD(dateStr) {
  const d = new Date(String(dateStr) + "T00:00:00");
  if (isNaN(d)) return String(dateStr || "");
  const wd = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()} (${wd})`;
}

export function addMinsToTime(hhmm, addMins) {
  const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return "";
  const total = (Number(m[1]) * 60 + Number(m[2]) + addMins) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function parseMinDiff(dep, arr) {
  const m1 = dep.match(/^(\d{1,2}):(\d{2})$/), m2 = arr.match(/^(\d{1,2}):(\d{2})$/);
  if (!m1 || !m2) return 30;
  const t1 = Number(m1[1]) * 60 + Number(m1[2]), t2 = Number(m2[1]) * 60 + Number(m2[2]);
  return t2 >= t1 ? (t2 - t1) : (1440 - t1 + t2);
}

export function ymdLocal(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 'YYYY-MM-DD' + 일수 → 'YYYY-MM-DD'
export function dateShift(dateStr, days) {
  const d = new Date(String(dateStr || "") + "T00:00:00");
  if (isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + Number(days || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function timeToMin(hhmm) {
  const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
export function minToTime(mins) {
  if (mins == null || isNaN(mins)) return "";
  const t = Math.max(0, Math.min(1439, Math.round(mins)));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
// stay 문구('체류 45분', '1시간 30분') → 분
export function stayMinutes(stay) {
  const s = String(stay || "");
  const h = s.match(/(\d+)\s*시간/);
  const m = s.match(/(\d+)\s*분/);
  return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
}

export function toLocalIso(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function isoDateLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function tripDateList() {
  const ds = (state.days || []).map(d => d.date).filter(Boolean).sort();
  if (ds.length) return ds;
  const s = state.meta?.startDate, e = state.meta?.endDate;
  if (!s) return [];
  const out = [];
  const cur = new Date(s + "T00:00:00");
  const end = e ? new Date(e + "T00:00:00") : cur;
  for (let i = 0; i < 40 && cur <= end; i++) {
    out.push(isoDateLocal(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

export function mdInRange(md, from, to) {
  if (from <= to) return md >= from && md <= to;
  return md >= from || md <= to;
}

export function daysBetween(a, b) {
  const d1 = new Date(a + "T00:00:00"), d2 = new Date(b + "T00:00:00");
  return Math.round((d2 - d1) / 86400000);
}