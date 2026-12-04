// @module src/utils/geo.js
// 좌표·거리 공통 유틸
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.



// 번호 핀이 서로 가려지지 않도록 현재 화면 좌표에서만 조금씩 떼어 놓는다 (최대 약 330m)
export function spreadPinPoints(surface, lls, gap = 17) {
  const host = surface.hostEl();
  if (!host || !host.offsetWidth || !host.offsetHeight) return lls.slice();
  const MAX_DEG = 0.003;
  const placed = [];
  return lls.map((ll) => {
    const base = surface.containerPoint(ll);
    if (!base || !isFinite(base.x) || !isFinite(base.y)) return ll.slice();
    let pt = base;
    for (let k = 1; k <= 14; k++) {
      if (!placed.some(q => Math.hypot(q.x - pt.x, q.y - pt.y) < gap)) break;
      const ang = k * 2.399963;
      const r = 7 * Math.sqrt(k);
      pt = { x: base.x + Math.cos(ang) * r, y: base.y + Math.sin(ang) * r };
    }
    const raw = surface.fromContainerPoint(pt);
    if (!raw || !isFinite(raw[0]) || !isFinite(raw[1])) return ll.slice();
    const dLat = Math.min(MAX_DEG, Math.max(-MAX_DEG, raw[0] - ll[0]));
    const dLng = Math.min(MAX_DEG, Math.max(-MAX_DEG, raw[1] - ll[1]));
    const out = [ll[0] + dLat, ll[1] + dLng];
    placed.push(surface.containerPoint(out));
    return out;
  });
}

export function mapEditDistance(a, b) {
  const s = String(a || ""), t = String(b || "");
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  let prev = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i++) {
    const cur = [i];
    for (let j = 1; j <= t.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[t.length];
}

// 이름이 같은/비슷한 곳인지 — 띄어쓰기 차이, 한 글자 오타, 포함 관계까지 같은 곳으로 본다
export function mapNameAlike(a, b) {
  const s = String(a || "").replace(/\s+/g, "");
  const t = String(b || "").replace(/\s+/g, "");
  if (!s || !t) return false;
  if (s === t) return true;
  if (s.length >= 3 && t.length >= 3 && (s.includes(t) || t.includes(s))) return true;
  if (Math.min(s.length, t.length) >= 3 && Math.abs(s.length - t.length) <= 2 && mapEditDistance(s, t) <= 1) return true;
  return false;
}

// 두 좌표 사이 거리(m) — 지도 핀이 같은 자리인지 볼 때만 쓴다
export function mapMetersBetween(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return Infinity;
  if (![a[0], a[1], b[0], b[1]].every(v => isFinite(v))) return Infinity;
  const toRad = (d) => d * Math.PI / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]) * Math.cos(toRad((a[0] + b[0]) / 2));
  return Math.hypot(dLat, dLng) * 6371000;
}

export function calcDistKm(lat1, lng1, lat2, lng2) {
  const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  return calcDistKm(lat1, lng1, lat2, lng2);
}