// @module src/ui/expenses.js
// 경비 탭 — 합계 · 사람별 경비 · 수정 모달
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { ymdLocal } from "../utils/date.js";
import { canEdit, getSyncedExpenses, saveState } from "../state/store.js";
import { escapeAttr, escapeHtmlText, fmt } from "../utils/format.js";
import { addCompanion, applyInvitedCompanion, ensureCompanions, expenseAllocation, expensePeopleSummary, fillInvitedCompanions, invitedMemberNames, participantNames, removeCompanion, renameCompanion } from "../domain/expenseSplitter.js";
import { renderBookings } from "./hotelCards.js";
import { iconSvg } from "./icons.js";



export function renderExpensePeople() {
  const host = document.getElementById("exp-people-card");
  if (!host) return;
  const s = expensePeopleSummary();
  // ✉️ 초대된 동반인(👥 동반인 관리의 멤버) — 이름을 골라 바로 명단에 넣을 수 있게 한다
  const invited = invitedMemberNames();
  const inviteLeft = invited.filter(nm => !s.people.includes(nm));
  const rows = s.people.map((nm, i) => {
    const isMe = i === 0;
    const paid = Math.round(s.paid[nm] || 0);
    return `
          <div class="exp-person-row" data-person="${escapeAttr(nm)}">
            <div class="exp-person-top">
              ${isMe
            ? `<span class="exp-person-name me">${iconSvg("user", "exp-ico")}나</span>`
            : `<input class="input exp-person-input" data-companion-idx="${i}" value="${escapeAttr(nm)}" list="exp-companion-names" placeholder="이름 (초대된 동반인 선택)" aria-label="동반인 이름" onchange="renameCompanion(${i}, this.value)" />
                   <button class="menu-ic-btn del" title="동반인 삭제" aria-label="동반인 삭제" onclick="removeCompanion(${i})">✕</button>`}
            </div>
            <div class="exp-person-nums">
              <span>결제 <b>${fmt(paid)}</b></span>
              <span>몫 <b>${fmt(s.share)}</b></span>
            </div>
          </div>`;
  }).join("");
  host.innerHTML = `
        <h3 class="sec-title" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
          <span>${iconSvg("users", "exp-ico")}사람별 경비</span>
          <span style="font-size:11.5px;font-weight:700;color:var(--muted);">총 ${fmt(s.total)} ÷ ${s.n}명</span>
        </h3>
        ${invited.length ? `<div class="exp-invite-row">
          <span class="exp-invite-label">${iconSvg("users", "exp-ico")}초대된 동반인</span>
          ${inviteLeft.map(nm => `<button class="btn btn-soft btn-sm exp-invite-chip" data-invite-name="${escapeAttr(nm)}" title="이 이름으로 동반인 명단에 넣기" onclick="applyInvitedCompanion(this.dataset.inviteName)">＋ ${escapeHtmlText(nm)}</button>`).join("")}
          ${inviteLeft.length > 1 ? `<button class="btn btn-soft btn-sm exp-invite-chip" data-invite-all="1" onclick="fillInvitedCompanions()">모두 불러오기</button>` : ""}
          ${inviteLeft.length ? "" : `<span class="exp-invite-none">모두 명단에 있어요</span>`}
        </div>` : ""}
        ${rows}
        <datalist id="exp-companion-names">${invited.map(nm => `<option value="${escapeAttr(nm)}"></option>`).join("")}</datalist>
        <button class="btn btn-soft btn-sm" style="margin-top:10px;" onclick="addCompanion()">＋ 동반인 추가</button>
      `;
}

/* ✏️ 정산 항목 수정 모달 */
export let expenseEditId = null;

export function openExpenseEditModal(id) {
  const e = getSyncedExpenses().find(x => x.id === id);
  if (!e) return;
  expenseEditId = id;
  const people = participantNames();
  const alloc = expenseAllocation(e, people);
  const amount = Number(e.amount) || 0;
  const title = document.getElementById("exp-edit-title");
  if (title) title.textContent = `✏️ ${e.name}`;
  const sum = document.getElementById("exp-edit-summary");
  if (sum) sum.innerHTML = `${escapeHtmlText(e.category || "기타")} · <b style="color:var(--text);">${fmt(amount)}</b> · ${people.length}명 · 1인 ${fmt(amount / Math.max(1, people.length))}${e.transit ? " · 🎫 대중교통" : ""}`;
  const inc = document.getElementById("exp-edit-include");
  if (inc) inc.checked = !!e.included;
  const incHint = document.getElementById("exp-edit-include-hint");
  if (incHint) incHint.textContent = e.included ? "총 경비에 들어가요" : "총 경비에서 빠져 있어요";
  const box = document.getElementById("exp-edit-payers");
  if (box) box.innerHTML = people.map((nm, i) => `
        <div class="exp-payer-row" data-payer-idx="${i}">
          <span class="exp-payer-name" title="${escapeAttr(nm)}">${escapeHtmlText(nm)}</span>
          <input type="number" class="input exp-payer-input" data-payer-idx="${i}" min="0" step="1000" inputmode="numeric"
            value="${Math.round(alloc.amounts[nm] || 0)}" aria-label="${escapeAttr(nm)} 결제 금액" oninput="onExpensePayerInput(this)" />
          <button class="btn btn-soft btn-sm" onclick="fillExpensePayerFull(${i})">전액</button>
        </div>`).join("");
  updateExpenseEditSum();
  const modal = document.getElementById("exp-edit-modal");
  if (modal) modal.classList.add("open");
}

export function closeExpenseEditModal() {
  const modal = document.getElementById("exp-edit-modal");
  if (modal) modal.classList.remove("open");
  expenseEditId = null;
}

export function expenseEditInputs() {
  return [...document.querySelectorAll("#exp-edit-payers .exp-payer-input")];
}

// 💳 한 사람 결제액을 고치면 나머지 금액은 다른 사람 칸에 자동으로 — 총액이 정해진 항목만
export function distributeExpenseRemainder(source) {
  const inputs = expenseEditInputs();
  if (inputs.length < 2 || !source) return;
  const idx = inputs.indexOf(source);
  if (idx < 0) return;
  const e = getSyncedExpenses().find(x => x.id === expenseEditId);
  const amount = e ? (Number(e.amount) || 0) : 0;
  if (!(amount > 0)) return;                       // 총액이 없으면 1/N 값을 건드리지 않는다
  const mine = Math.max(0, Math.round(Number(source.value) || 0));
  const rest = Math.max(0, Math.round(amount - mine));   // 총액을 넘겨도 나머지는 0
  const others = inputs.filter((_, i) => i !== idx);
  const base = Math.floor(rest / others.length);
  const extra = rest - base * others.length;             // 1원 단위는 앞사람부터
  others.forEach((inp, i) => { inp.value = String(base + (i < extra ? 1 : 0)); });
}

export function onExpensePayerInput(source) {
  distributeExpenseRemainder(source);
  updateExpenseEditSum();
}

export function updateExpenseEditSum() {
  const inputs = expenseEditInputs();
  const paid = inputs.reduce((s, i) => s + Math.max(0, Number(i.value) || 0), 0);
  const e = getSyncedExpenses().find(x => x.id === expenseEditId);
  const amount = e ? (Number(e.amount) || 0) : 0;
  const val = document.getElementById("exp-edit-sum-val");
  if (val) val.textContent = fmt(paid);
  const hint = document.getElementById("exp-edit-sum-hint");
  if (hint) {
    if (paid > amount + 0.5) hint.textContent = `총액 ${fmt(amount)}보다 많아요`;
    else if (paid > 0 && amount - paid >= 1) hint.textContent = `남은 ${fmt(amount - paid)}은 나 결제로`;
    else hint.textContent = `항목 금액 ${fmt(amount)}`;
  }
}

export function fillExpensePayerFull(idx) {
  const e = getSyncedExpenses().find(x => x.id === expenseEditId);
  const amount = e ? (Number(e.amount) || 0) : 0;
  expenseEditInputs().forEach((inp, i) => { inp.value = i === idx ? String(Math.round(amount)) : "0"; });
  updateExpenseEditSum();
}

export function toggleExpenseIncludeFromModal(checked) {
  if (!expenseEditId) return;
  if (!state.expenseIncludeMap) state.expenseIncludeMap = {};
  state.expenseIncludeMap[expenseEditId] = !!checked;
  saveState();
  const incHint = document.getElementById("exp-edit-include-hint");
  if (incHint) incHint.textContent = checked ? "총 경비에 들어가요" : "총 경비에서 빠져 있어요";
}

export function saveExpenseEdit() {
  const e = getSyncedExpenses().find(x => x.id === expenseEditId);
  if (!e) return closeExpenseEditModal();
  const people = participantNames();
  const amount = Number(e.amount) || 0;
  const map = {};
  let sum = 0;
  expenseEditInputs().forEach((inp, i) => {
    const nm = people[i];
    if (!nm) return;
    const v = Math.max(0, Math.round(Number(inp.value) || 0));
    map[nm] = v;
    sum += v;
  });
  if (sum > amount + 0.5) {
    return alert(`결제 금액 합계(${fmt(sum)})가 항목 금액(${fmt(amount)})보다 많아요. 금액을 다시 확인해 주세요.`);
  }
  if (!state.expensePayers) state.expensePayers = {};
  if (sum <= 0) {
    delete state.expensePayers[e.id];   // 아무도 지정하지 않으면 1/N로 똑같이
  } else {
    if (amount - sum >= 1) map[people[0]] = (map[people[0]] || 0) + (amount - sum);   // 비워 둔 금액은 '나' 결제로
    state.expensePayers[e.id] = map;
  }
  closeExpenseEditModal();
  saveState();
}

document.addEventListener("keydown", (ev) => {
  const el = document.getElementById("exp-edit-modal");
  if (!el || !el.classList.contains("open")) return;
  if (ev.key === "Escape") closeExpenseEditModal();
});

export function renderExpenses() {
  document.getElementById("travelers-input").value = state.meta.travelers;
  const synced = getSyncedExpenses();
  const cats = [
    { name: "교통", color: "#c85a32" },
    { name: "숙소", color: "#5c7b39" },
    { name: "식비", color: "#c08a2e" },
    { name: "관광", color: "#6e86a8" },
    { name: "기타", color: "#b9a691" }
  ];
  const totals = cats.map(c => ({
    ...c,
    val: synced.filter(e => e.category === c.name && e.included).reduce((s, e) => s + (Number(e.amount) || 0), 0)
  }));
  const grand = totals.reduce((s, c) => s + c.val, 0) || 1;

  const svg = document.getElementById("donut-svg");
  const r = 54, cx = 75, cy = 75, circ = 2 * Math.PI * r;
  let offset = 0;
  let circles = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#f1f5f9" stroke-width="22"/>`;
  totals.forEach(c => {
    if (!c.val) return;
    const len = (c.val / grand) * circ;
    circles += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c.color}" stroke-width="22"
          stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"/>`;
    offset += len;
  });
  circles += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="11" fill="#64748b" font-weight="700">총합</text>
        <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="13" fill="#0f172a" font-weight="800">${fmt(grand)}</text>`;
  svg.innerHTML = circles;

  document.getElementById("donut-legend").innerHTML = totals.map(c => `
        <div class="legend-row">
          <span><span class="dot" style="background:${c.color}"></span>${c.name}</span>
          <strong>${fmt(c.val)} (${Math.round((c.val / grand) * 100)}%)</strong>
        </div>
      `).join("");

  const n = Math.max(1, Number(state.meta.travelers) || 2);
  const people = participantNames();
  const heldBack = synced.filter(e => !e.included).reduce((s, e) => s + (Number(e.amount) || 0), 0);
  // 🎫 대중교통 요금은 교통카드 충전분으로 탈 수 있어 기본은 경비에서 빼 둔다 (경비 탭에서 바로 바꿀 수 있다)
  const noteEl = document.getElementById("exp-transit-note");
  if (noteEl) {
    const hasTransit = synced.some(e => e.transit);
    noteEl.innerHTML = hasTransit
      ? `🎫 <b>대중교통 요금</b>은 기본으로 경비에서 빼 두었어요${heldBack > 0 ? ` (지금 빠진 금액 ${fmt(heldBack)})` : ""}. 항목의 <b>✏️</b>에서 경비 포함을 바로 바꿀 수 있어요.`
      : "";
    noteEl.style.display = hasTransit ? "block" : "none";
  }
  renderExpensePeople();
  document.getElementById("expense-list").innerHTML = synced.map(e => {
    const stCls = e.status === "완료" ? "st-done" : e.status === "예정" ? "st-plan" : "st-site";
    const stLabel = e.status === "완료" ? "예약 완료" : e.status === "예정" ? "결제 예정" : "현장 결제";
    const off = !e.included;
    const alloc = expenseAllocation(e, people);
    const payerText = alloc.custom
      ? people.filter(nm => (alloc.amounts[nm] || 0) > 0).map(nm => `${escapeHtmlText(nm)} ${fmt(alloc.amounts[nm])}`).join(" · ")
      : "";
    return `
          <div class="expense-item"${off ? ' style="opacity:.68;"' : ""} data-expense-id="${escapeAttr(e.id)}">
            <div style="flex:1;min-width:0;">
              <div style="font-size:13.5px;font-weight:700;">[${e.category}] ${e.name} ${e.fromTimeline ? '<span class="tag blue" style="font-size:10px;padding:1px 5px;">일정 연동</span>' : ""}${e.fromBooking ? '<span class="tag blue" style="font-size:10px;padding:1px 5px;">예약 연동</span>' : ""}${off ? '<span class="tag" style="font-size:10px;padding:1px 5px;">🎫 경비 제외</span>' : ""}</div>
              <div style="font-size:12px;color:var(--muted);">${fmt(e.amount)} · 1인 ${fmt(e.amount / n)}${payerText ? ` · ${payerText}` : ""}</div>
            </div>
            <button class="menu-ic-btn exp-edit-btn" data-exp-edit="${escapeAttr(e.id)}" title="정산 수정" aria-label="정산 수정" onclick="openExpenseEditModal('${e.id}')">✏️</button>
            <button class="status-btn ${stCls}" onclick="cycleStatus('${e.id}')">${stLabel}</button>
            ${(e.fromTimeline || e.fromBooking) ? "" : `<button class="btn btn-danger btn-sm" onclick="delExpense('${e.id}')">삭제</button>`}
          </div>
        `;
  }).join("");
  // 🏨🚆 예약 내역은 경비 탭에 있다 — 금액·결제 상태를 같이 그려 둔다
  try { renderBookings(); } catch (e) { console.warn(e); }
}

// 🎫 경비 탭에서 대중교통 항목을 총액에 넣었다 뺄 수 있게 한다
export function toggleExpenseInclude(id) {
  const cur = getSyncedExpenses().find(e => e.id === id);
  if (!cur) return;
  if (!state.expenseIncludeMap) state.expenseIncludeMap = {};
  state.expenseIncludeMap[id] = !cur.included;
  saveState();
}

document.getElementById("travelers-input").addEventListener("change", (ev) => {
  state.meta.travelers = Math.max(1, Number(ev.target.value) || 2);
  ensureCompanions();   // 👤 동반인 명단도 인원수에 맞게 늘리고 줄인다
  saveState();
});

export function addExpense() {
  const cat = document.getElementById("exp-cat").value;
  const name = document.getElementById("exp-name").value.trim();
  const amt = Number(document.getElementById("exp-amt").value);
  const status = document.getElementById("exp-status").value;
  if (!name || !amt) return alert("항목명과 금액을 입력해 주세요.");
  state.expenses.push({ id: "e" + Date.now(), category: cat, name, amount: amt, status, manual: true });
  document.getElementById("exp-name").value = "";
  document.getElementById("exp-amt").value = "";
  saveState();
}
export function cycleStatus(id) {
  const order = ["예정", "완료", "현장"];
  if (id.startsWith("tl_")) {
    if (!state.expenseStatusMap) state.expenseStatusMap = {};
    const cur = getSyncedExpenses().find(e => e.id === id)?.status || "현장";
    state.expenseStatusMap[id] = order[(order.indexOf(cur) + 1) % order.length];
    saveState();
    return;
  }
  // 🏨🚆 예약 내역에서 온 지출은 결제 상태 자체를 바꾼다 (예약/경비 양쪽에 반영)
  if (id.startsWith("bk_")) {
    const b = (state.bookings || []).find(x => x.id === id.slice(3));
    if (!b) return;
    if (!canEdit()) return alert("읽기 전용 권한이라 바꿀 수 없어요.");
    if (b.payStatus === "paid") {
      b.payStatus = "planned";
      if (!b.dueAmount) b.dueAmount = Number(b.price) || 0;
      b.paidDate = "";
    } else {
      b.payStatus = "paid";
      b.paidDate = b.paidDate || ymdLocal(new Date());
      b.dueDate = "";
    }
    if (state.expenseStatusMap) delete state.expenseStatusMap[id];
    saveState();
    return;
  }
  const item = state.expenses.find(e => e.id === id);
  if (!item) return;
  item.status = order[(order.indexOf(item.status) + 1) % order.length];
  saveState();
}
export function delExpense(id) {
  state.expenses = state.expenses.filter(e => e.id !== id);
  saveState();
}