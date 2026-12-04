// @module src/domain/expenseSplitter.js
// 경비·예약 금액 계산과 사람별 분배
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { EXP_ME } from "../config/constants.js";
import { getSyncedExpenses, saveState } from "../state/store.js";
import { expenseEditId, expenseEditInputs, renderExpenses, updateExpenseEditSum } from "../ui/expenses.js";



/* =====================================================================
   🏨 숙소 · 🚆 교통편 예약 → 경비·일정 연동 공통 규칙
   ===================================================================== */
export function bookingAmount(b) {
  if (!b) return 0;
  const price = Number(b.price) || 0;
  const due = Number(b.dueAmount) || 0;
  return b.payStatus === "paid" ? (price || due) : (due || price);
}

export function bookingCategoryOf(b) {
  return b && b.type === "hotel" ? "숙소" : "교통";
}

export function bookingExpenseList() {
  return (Array.isArray(state.bookings) ? state.bookings : []).map(b => {
    const amount = bookingAmount(b);
    return {
      id: "bk_" + b.id,
      bookingId: b.id,
      bookingType: b.type,
      category: bookingCategoryOf(b),
      name: `${b.type === "hotel" ? "🏨" : "🚆"} ${b.name || "예약"}`,
      amount,
      status: b.payStatus === "paid" ? "완료" : "예정",
      fromBooking: true
    };
  }).filter(e => e.amount > 0);
}

// 일정 항목과 예약 내역이 같은 지출을 가리키는지 (금액 일치 + 카테고리, 또는 이름 일부 + 금액 근접)
export function expenseMatchesBooking(it, cat, amount, bookings) {
  if (!amount || !Array.isArray(bookings) || !bookings.length) return false;
  const place = String(it.place || "");
  return bookings.some(b => {
    if (!b || bookingCategoryOf(b) !== cat) return false;
    const bAmt = bookingAmount(b);
    if (!bAmt) return false;
    if (Math.abs(bAmt - amount) <= 1) return true;
    const tokens = String(b.name || "")
      .replace(/[()[\]{}·,\-]/g, " ")
      .split(/\s+/)
      .filter(t => t.length >= 2 && !/^(ktx|srt|호텔|숙소|리조트|예약|디럭스|오션뷰|스탠다드|체크인)$/i.test(t));
    return tokens.some(t => place.includes(t)) && Math.abs(bAmt - amount) <= Math.max(1000, bAmt * 0.05);
  });
}

export function nextCompanionName(list) {
  let i = 1;
  while (list.includes(`동반인 ${i}`)) i++;
  return `동반인 ${i}`;
}

// 여행 인원(state.meta.travelers)에 맞춘 참가자 명단 — 항상 '나'가 첫 번째
export function participantNames() {
  const n = Math.max(1, Math.min(20, Number(state.meta && state.meta.travelers) || 2));
  let list = (Array.isArray(state.companions) ? state.companions : [])
    .map(x => String(x == null ? "" : x).trim()).filter(Boolean);
  if (!list.length) list = [EXP_ME];
  if (list[0] !== EXP_ME) list = [EXP_ME, ...list.filter(x => x !== EXP_ME)];
  const out = list.slice(0, n);
  while (out.length < n) out.push(nextCompanionName(out));
  // 같은 이름이 둘이면 누가 낸 돈인지 알 수 없으니 뒤에 번호를 붙여 구분한다
  const uniq = [];
  out.forEach(nm => { let k = nm, i = 2; while (uniq.includes(k)) k = `${nm} ${i++}`; uniq.push(k); });
  return uniq;
}

// 명단을 state에도 확정해 둔다 (인원수 변경·동반인 추가처럼 사용자가 직접 고친 경우)
export function ensureCompanions() {
  const list = participantNames();
  state.companions = list;
  return list;
}

// 항목 하나를 사람별 결제 금액으로 나눈다 — 지정이 없으면 1/N
export function expenseAllocation(e, people) {
  const names = people || participantNames();
  const amount = Number(e && e.amount) || 0;
  const out = {};
  names.forEach(nm => { out[nm] = 0; });
  const map = (state.expensePayers || {})[e && e.id];
  if (map && typeof map === "object") {
    let sum = 0;
    names.forEach(nm => { const v = Math.max(0, Number(map[nm]) || 0); out[nm] = v; sum += v; });
    // 명단에서 빠진 사람 몫·비워 둔 금액은 '나'가 결제한 것으로 본다
    const rest = amount - sum;
    if (Math.abs(rest) >= 1 && names.length) out[names[0]] = Math.max(0, out[names[0]] + rest);
    return { amounts: out, custom: true };
  }
  const n = Math.max(1, names.length);
  const base = Math.floor(amount / n);
  const rem = Math.round(amount - base * n);
  names.forEach((nm, i) => { out[nm] = base + (i < rem ? 1 : 0); });
  return { amounts: out, custom: false };
}

// 사람별 결제액·부담 몫 (몫은 포함된 경비 총액의 1/N)
export function expensePeopleSummary() {
  const people = participantNames();
  const included = getSyncedExpenses().filter(e => e.included);
  const total = included.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const paid = {};
  people.forEach(nm => { paid[nm] = 0; });
  included.forEach(e => {
    const amounts = expenseAllocation(e, people).amounts;
    people.forEach(nm => { paid[nm] += amounts[nm] || 0; });
  });
  const n = Math.max(1, people.length);
  const share = total / n;
  return { people, included, total, n, share, paid };
}

export function addCompanion() {
  const list = participantNames();
  if (list.length >= 20) return alert("동반인은 20명까지 추가할 수 있어요.");
  state.meta.travelers = list.length + 1;
  state.companions = [...list, nextCompanionName(list)];
  saveState();
}

export function removeCompanion(idx) {
  const list = participantNames();
  const name = list[idx];
  if (!name || name === EXP_ME) return;
  const next = list.filter((_, i) => i !== idx);
  state.companions = next;
  state.meta.travelers = Math.max(1, next.length);
  // 없는 사람 앞으로 남은 결제 금액은 지운다 (합계는 다시 '나' 기준으로 맞춰진다)
  Object.keys(state.expensePayers || {}).forEach(eid => {
    const m = state.expensePayers[eid];
    if (m && typeof m === "object") delete m[name];
  });
  saveState();
}

export function renameCompanion(idx, value) {
  const list = participantNames();
  const oldName = list[idx];
  const raw = String(value == null ? "" : value).trim();
  if (!oldName || oldName === EXP_ME) { renderExpenses(); return; }
  if (!raw) { renderExpenses(); return; }   // 빈 이름은 그대로 둔다
  let newName = raw === EXP_ME ? `${EXP_ME} 2` : raw;
  let dup = 2;
  while (list.includes(newName) && newName !== oldName) newName = `${raw} ${dup++}`;
  if (newName === oldName) { renderExpenses(); return; }
  list[idx] = newName;
  state.companions = list;
  // 이 사람 이름으로 저장해 둔 결제 금액도 새 이름으로 옮긴다
  Object.keys(state.expensePayers || {}).forEach(eid => {
    const m = state.expensePayers[eid];
    if (m && typeof m === "object" && Object.prototype.hasOwnProperty.call(m, oldName)) {
      m[newName] = m[oldName];
      delete m[oldName];
    }
  });
  saveState();
}

// ✉️ 초대된 동반인(👥 동반인 관리의 멤버) 이름 — 결제자 명단 후보
export function invitedMemberNames() {
  const me = (myProfile && String(myProfile.nickname || "").trim()) || "";
  const out = [];
  (Array.isArray(state.members) ? state.members : []).forEach(m => {
    if (!m || typeof m !== "object") return;
    const nm = String(m.nickname == null ? "" : m.nickname).trim();
    if (!nm || nm === EXP_ME) return;        // '나' 칸이 이미 있다
    if (me && nm === me) return;
    if (out.includes(nm)) return;
    out.push(nm);
  });
  return out;
}

// 이름 하나를 명단에 넣는다 — 비어 있는 '동반인 N' 자리가 있으면 그 자리를 채운다
export function placeCompanionName(list, nm) {
  const cur = list.slice();
  if (!nm || cur.includes(nm)) return cur;
  const slot = cur.findIndex((x, i) => i > 0 && /^동반인 \d+$/.test(String(x)));
  if (slot > 0) { cur[slot] = nm; return cur; }
  if (cur.length >= 20) return cur;
  cur.push(nm);
  return cur;
}

export function commitCompanionList(list) {
  const base = Math.max(1, Number(state.meta.travelers) || 2);
  state.companions = list;
  state.meta.travelers = Math.max(base, list.length);
  saveState();
}

// ✉️ 초대된 동반인 칩 → 그 이름으로 결제자 명단을 채운다
export function applyInvitedCompanion(name) {
  const nm = String(name == null ? "" : name).trim();
  if (!nm || nm === EXP_ME) return;
  const list = participantNames();
  if (list.includes(nm)) return;
  const next = placeCompanionName(list, nm);
  if (!next.includes(nm)) return;                // 20명을 넘어 더 넣을 수 없다
  commitCompanionList(next);
}

// ✉️ 초대된 동반인을 한 번에 모두 명단으로
export function fillInvitedCompanions() {
  const invited = invitedMemberNames();
  if (!invited.length) return;
  let list = participantNames();
  invited.forEach(nm => { list = placeCompanionName(list, nm); });
  commitCompanionList(list);
}

export function splitExpenseEvenly() {
  const inputs = expenseEditInputs();
  const e = getSyncedExpenses().find(x => x.id === expenseEditId);
  const amount = e ? (Number(e.amount) || 0) : 0;
  const n = Math.max(1, inputs.length);
  const base = Math.floor(amount / n);
  const rem = Math.round(amount - base * n);
  inputs.forEach((inp, i) => { inp.value = String(base + (i < rem ? 1 : 0)); });
  updateExpenseEditSum();
}