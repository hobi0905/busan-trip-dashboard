// @module src/ui/pinMerge.js
// 같은 장소 지도 핀 병합
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { escapeAttr, escapeHtmlText } from "../utils/format.js";
import { pinPopupHtml, pinPopupSub } from "./home.js";



// 합쳐진 핀에 보여 줄 대표 번호 (일정 번호가 있으면 그것, 숙소 핀만 있으면 🏨)
export function mapGroupNum(g) {
  const n = g.nums.find(v => typeof v === "number" || /^\d+$/.test(String(v)));
  if (n != null) return n;
  if (g.nums.length) return g.nums[0];
  return g.indexes.length ? g.indexes[0] + 1 : "📍";
}

// 합쳐진 핀의 대표 장소명 — '출발·복귀·체크인' 꼬리표만 떼고 숙소는 🏨 를 붙인다
export function mapGroupPlace(g) {
  const rep = g.entries.find(e => typeof e.num === "number") || g.entries[0] || {};
  let s = String((rep.it && rep.it.place) || "").trim();
  s = s.replace(/\s*(출발|복귀|체크인|체크아웃|도착)\s*$/, "").trim();
  if (!s) s = String((g.entries[0] && g.entries[0].it && g.entries[0].it.place) || "").trim();
  if (g.hotel && s && !/🏨/.test(s)) s = `🏨 ${s}`;
  return s;
}

// 합쳐진 핀의 둘째 줄 — 몇 번 들르는지(1·4번 방문), 숙소면 출발·복귀까지
export function mapGroupVisitLine(g) {
  const parts = [];
  const kinds = new Set(g.entries.map(e => e.kind).filter(Boolean));
  if (kinds.has("hotelStart") && kinds.has("hotelEnd")) parts.push("숙소 출발·복귀");
  else if (kinds.has("hotelStart")) parts.push("숙소 출발");
  else if (kinds.has("hotelEnd")) parts.push("숙소 복귀");
  else if (kinds.has("hotelPin")) parts.push("숙소");
  const nums = [...new Set(g.nums.filter(v => typeof v === "number").map(Number))];
  if (nums.length > 1) parts.push(`${nums.join("·")}번 방문`);
  if (!parts.length) {
    const rep = g.entries.find(e => typeof e.num === "number") || g.entries[0];
    const move = rep && rep.it ? pinPopupSub(rep.it) : "";
    if (move) parts.push(move);
  }
  return parts.join(" · ");
}

// 마커 말풍선 — 한 곳뿐이면 예전 그대로, 합쳐진 핀이면 대표 정보 + 방문 횟수
export function mapGroupPopupHtml(g) {
  if (g.entries.length === 1) {
    const p = g.entries[0];
    return pinPopupHtml(mapGroupNum(g), p.it && p.it.place, pinPopupSub(p.it));
  }
  const place = mapGroupPlace(g);
  const sub = mapGroupVisitLine(g);
  const num = mapGroupNum(g);
  if (typeof num === "number" || /^\d+$/.test(String(num))) return pinPopupHtml(num, place, sub);
  return `<strong>${escapeAttr(place || "이름 없음")}</strong>${sub ? `<br>${escapeAttr(sub)}` : ""}`;
}

// 점 목록 → 그룹 인덱스 (동선을 그룹 핀 자리로 이어 그릴 때 쓴다)
export function mapGroupAt(groups, count) {
  const at = new Array(count).fill(0);
  groups.forEach((g, gi) => g.indexes.forEach(i => { at[i] = gi; }));
  return at;
}

export function pinHtml(num, active, homePin) {
  return `<div class="pin-num${active ? " active" : ""}${homePin ? " home-pin" : ""}">${escapeHtmlText(num)}</div>`;
}