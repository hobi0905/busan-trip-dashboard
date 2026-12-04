// @module src/ui/checklist.js
// 체크리스트 탭 — 준비물 · 예매 알림
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { OFFSET_OPTIONS } from "../config/constants.js";
import { renderPhrasebook } from "./phrasebook.js";
import { canEdit, saveState } from "../state/store.js";
import { escapeAttr } from "../utils/format.js";
import { cancelAlertEdit, deleteAlert, downloadAlertIcs, saveAlertEdit, startEditAlert, toggleAlertOffset } from "../domain/bookingAlerts.js";
import { renderOverseasEmphasis } from "./bookingApps.js";
import { syncDiningChecklist, updateHoursLabels } from "../domain/openingHours.js";
import { renderExchangeRate } from "../services/exchangeRate.js";



export function buildOverseasChecklist(preset) {
  const list = [];
  let n = 0;
  const push = (group, text, urgent, note) => {
    list.push({ id: "oc" + (++n) + "-" + Math.random().toString(36).slice(2, 6), text, done: false, group, urgent: Boolean(urgent), note: note || "" });
  };
  (preset?.groups || []).forEach(g => (g.items || []).forEach(it => push(g.group, it.text, it.urgent, it.note)));
  (preset?.genericExtra || []).forEach(t => push("🎒 기본 준비물", t, false));
  return list;
}

export function getChecklistGroups() {
  const items = state.checklist || [];
  const order = [];
  const map = {};
  items.forEach(c => {
    const g = c.group || "🎒 출발 전 준비물";
    if (!map[g]) { map[g] = []; order.push(g); }
    map[g].push(c);
  });
  const priority = ["🚨 필수 출국·비자", "🧥 날씨·환복", "📱 통신·결제"];
  order.sort((a, b) => {
    const ia = priority.indexOf(a), ib = priority.indexOf(b);
    return (ia === -1 ? 90 : ia) - (ib === -1 ? 90 : ib);
  });
  return order.map(g => ({ group: g, items: map[g] }));
}

export function renderChecklist() {
  try { syncDiningChecklist(); } catch (e) { console.warn(e); }
  updateHoursLabels();
  document.getElementById("alerts-list").innerHTML = (state.bookingAlerts || []).map(a => {
    const chips = OFFSET_OPTIONS.map(o => {
      const on = (a.offsets || []).includes(o.key);
      return `<span class="chip ${on ? "selected" : ""}" onclick="toggleAlertOffset('${a.id}','${o.key}')">${on ? "✓ " : ""}${o.label}</span>`;
    }).join("");
    if (editingAlertId === a.id) {
      const dt = String(a.datetime || "").split("T");
      return `
          <div style="padding:10px 0;border-bottom:1px solid var(--border);">
            <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:4px;">✏️ 알림 수정</div>
            <div class="row" style="margin-bottom:6px;"><input id="ae-title" class="input" maxlength="40" value="${escapeAttr(a.title || "")}" placeholder="알림 제목" /></div>
            <div class="row" style="gap:6px;margin-bottom:6px;">
              <input id="ae-date" type="date" class="input" style="flex:1;" value="${escapeAttr(dt[0] || "")}" />
              <input id="ae-time" type="time" class="input" style="flex:1;" value="${escapeAttr((dt[1] || "10:00").slice(0, 5))}" />
            </div>
            <div class="row" style="margin-bottom:6px;"><input id="ae-desc" class="input" maxlength="120" value="${escapeAttr(a.desc || "")}" placeholder="상세 메모" /></div>
            <div class="row" style="margin-bottom:0;">
              <button class="btn btn-primary btn-sm" style="flex:1;" onclick="saveAlertEdit('${a.id}')">저장</button>
              <button class="btn btn-soft btn-sm" style="flex:1;" onclick="cancelAlertEdit()">취소</button>
            </div>
          </div>`;
    }
    return `
          <div style="padding:10px 0;border-bottom:1px solid var(--border);">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <div style="font-weight:800;font-size:13.5px;">${a.title}${a.auto ? ` <span style="font-size:9.5px;font-weight:800;color:var(--ocean-dark);background:var(--ocean-soft);border:1px solid var(--ocean-border);border-radius:999px;padding:1px 6px;vertical-align:middle;">🤖 자동</span>` : ""}${a.userEdited ? ` <span style="font-size:9.5px;font-weight:800;color:#7c2d12;background:#fff7ed;border:1px solid #fdba74;border-radius:999px;padding:1px 6px;vertical-align:middle;">✏️ 수정함</span>` : ""}</div>
                <div style="font-size:11.5px;color:var(--ocean-dark);font-weight:700;">${a.displayTime}</div>
                <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${a.desc}</div>
              </div>
              <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end;">
                ${canEdit() ? `<button class="btn btn-soft btn-sm" onclick="startEditAlert('${a.id}')">✏️ 수정</button>` : ""}
                <button class="btn btn-soft btn-sm" onclick="downloadAlertIcs('${a.id}')">📅 캘린더 저장</button>
                ${a.auto && canEdit() ? `<button class="btn btn-sm" style="background:#f1f5f9;color:var(--muted);" onclick="deleteAlert('${a.id}')">✕ 빼기</button>` : ""}
              </div>
            </div>
            <div class="chip-group">${chips}</div>
          </div>
        `;
  }).join("");

  const groups = getChecklistGroups();
  const host = document.getElementById("checklist-items");
  if (!groups.length) {
    host.innerHTML = `<div class="expense-item" style="color:var(--muted);font-size:12.5px;">체크리스트가 비어 있어요. 아래에서 추가해 주세요.</div>`;
  } else {
    host.innerHTML = groups.map(g => {
      const done = g.items.filter(i => i.done).length;
      const urgent = g.group.startsWith("🚨");
      // 기본 그룹('🎒 출발 전 준비물')은 카드 제목과 겹쳐서 머리글만 숨긴다 (항목은 그대로)
      const hideHead = /^\s*🎒\s*출발 전 준비물\s*$/.test(String(g.group || ""));
      return `<div class="chk-group">
            ${hideHead ? "" : `<div class="chk-group-head ${urgent ? "urgent" : ""}">
              <span>${g.group}</span>
              <span class="cnt">${done}/${g.items.length} 완료</span>
            </div>`}
            ${g.items.map(c => editingCheckId === c.id ? `
              <div class="expense-item chk-editing">
                <input id="chk-edit-input" class="input" value="${escapeAttr(c.text)}" style="flex:1;min-width:0;font-size:13px;"
                  onkeydown="if(event.key==='Enter'){event.preventDefault();saveCheckEdit('${c.id}');}else if(event.key==='Escape'){cancelCheckEdit();}" />
                <button class="btn btn-primary btn-sm" onclick="saveCheckEdit('${c.id}')">저장</button>
                <button class="btn btn-soft btn-sm" onclick="cancelCheckEdit()">취소</button>
              </div>
            ` : `
              <div class="expense-item ${c.urgent && !c.done ? "chk-item-urgent" : ""}">
                <label style="display:flex;align-items:center;gap:8px;flex:1;cursor:pointer;font-size:13px;${c.done ? "text-decoration:line-through;color:var(--muted);" : ""}">
                  <input type="checkbox" ${c.done ? "checked" : ""} onchange="toggleCheck('${c.id}')" />
                  <span>${escapeAttr(c.text)}${c.urgent && !c.done ? '<span class="chk-tag">필수</span>' : ""}</span>
                </label>
                ${canEdit() ? `<button class="btn btn-soft btn-sm" title="내용 수정" onclick="startCheckEdit('${c.id}')">✏️</button>
                <button class="btn btn-danger btn-sm" onclick="delCheck('${c.id}')">삭제</button>` : ""}
              </div>
            `).join("")}
          </div>`;
    }).join("");
  }
  renderOverseasEmphasis();
  renderPhrasebook();
  renderExchangeRate();
}

export function toggleCheck(id) {
  const c = state.checklist.find(x => x.id === id);
  if (c) c.done = !c.done;
  saveState();
}
export function addChecklist() {
  if (!canEdit()) return alert("읽기 전용 권한이라 체크리스트를 수정할 수 없어요.");
  const t = document.getElementById("chk-new").value.trim();
  if (!t) return;
  state.checklist.push({ id: "c" + Date.now(), text: t, done: false });
  document.getElementById("chk-new").value = "";
  saveState();
}
export function delCheck(id) {
  if (!canEdit()) return alert("읽기 전용 권한이라 체크리스트를 수정할 수 없어요.");
  const c = (state.checklist || []).find(x => x.id === id);
  if (!c) return;
  if (!confirm(`'${c.text}' 항목을 삭제할까요?`)) return;
  state.checklist = state.checklist.filter(x => x.id !== id);
  if (editingCheckId === id) editingCheckId = null;
  saveState();
}
export let editingCheckId = null;
export function startCheckEdit(id) {
  if (!canEdit()) return alert("읽기 전용 권한이라 체크리스트를 수정할 수 없어요.");
  const c = (state.checklist || []).find(x => x.id === id);
  if (!c) return;
  editingCheckId = id;
  renderChecklist();
  setTimeout(() => {
    const el = document.getElementById("chk-edit-input");
    if (el) { el.focus(); el.select(); }
  }, 30);
}
export function cancelCheckEdit() {
  editingCheckId = null;
  renderChecklist();
}
export function saveCheckEdit(id) {
  const el = document.getElementById("chk-edit-input");
  const v = (el?.value || "").trim();
  if (!v) return alert("항목 내용을 입력해 주세요.");
  const c = (state.checklist || []).find(x => x.id === id);
  if (!c) return;
  c.text = v;
  c.editedAt = new Date().toISOString();
  editingCheckId = null;
  saveState();
  alert("✏️ 체크리스트 항목을 저장했어요.");
}