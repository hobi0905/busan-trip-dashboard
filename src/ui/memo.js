// @module src/ui/memo.js
// 
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { canEdit, saveState } from "../state/store.js";



/* =====================================================================
   📝 메모 — 시간(time) 없이 내용만 적는 카드
   · 추가하면 그날 items 맨 앞(unshift)에 생기고, 사용자가 ↑↓ · 드래그로 위치를 정한다
   · 지도 핀 · 이동 시간 · 경비 합계에는 잡히지 않는다 (kind: "memo") 
   ===================================================================== */
export let editingMemoId = null;

export function isMemoItem(it) { return Boolean(it && it.kind === "memo"); }

// 카드에 크게 보일 제목 (직접 적은 제목만 — 내용만 적은 메모는 제목 없이 내용만)
export function memoTitleOf(it) {
  if (!it) return "";
  return String(it.memoTitle || "").trim();
}

// 편집 모드 한 줄 요약
export function memoRowLabel(it) {
  if (!it) return "메모";
  const t = String(it.memoTitle || "").trim();
  const body = String(it.memo || "").replace(/\s+/g, " ").trim();
  const line = [t, body].filter(Boolean).join(" · ") || String(it.place || "").trim();
  return line ? line.slice(0, 120) : "메모";
}

export function makeMemoItem(title, body) {
  const cleanBody = String(body || "").replace(/[ \t]+\n/g, "\n").trim();
  const cleanTitle = String(title || "").trim().slice(0, 60);
  const firstLine = (cleanBody.split("\n").map(s => s.trim()).find(Boolean) || "").slice(0, 40);
  return {
    id: "memo-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    kind: "memo",
    time: "",
    place: cleanTitle || firstLine,
    memoTitle: cleanTitle,
    memo: cleanBody,
    stay: "",
    stayMin: 0,
    moveMode: "",
    moveMin: 0,
    moveCost: 0,
    costTotal: 0,
    lat: null,
    lng: null,
    badges: ["📝 메모"]
  };
}

export function openMemoModal(itemId) {
  if (!canEdit()) return alert("읽기 전용 권한이라 메모를 고칠 수 없어요.");
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj) return;
  const it = itemId ? (dayObj.items || []).find(x => String(x.id) === String(itemId)) : null;
  editingMemoId = it ? it.id : null;
  const titleEl = document.getElementById("memo-modal-title");
  if (titleEl) titleEl.textContent = it ? "📝 메모 수정" : "📝 메모 추가";
  const inputTitle = document.getElementById("memo-title");
  const inputBody = document.getElementById("memo-body");
  if (inputTitle) inputTitle.value = it ? String(it.memoTitle || "") : "";
  if (inputBody) inputBody.value = it ? String(it.memo || "") : "";
  const modal = document.getElementById("memo-modal");
  if (modal) modal.classList.add("open");
  setTimeout(() => { try { (it ? inputBody : inputTitle)?.focus(); } catch (e) {} }, 80);
}

export function closeMemoModal() {
  const modal = document.getElementById("memo-modal");
  if (modal) modal.classList.remove("open");
  editingMemoId = null;
}

export function saveMemoItem() {
  if (!canEdit()) return alert("읽기 전용 권한이라 메모를 저장할 수 없어요.");
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj) return;
  const inputTitle = document.getElementById("memo-title");
  const inputBody = document.getElementById("memo-body");
  const title = inputTitle ? inputTitle.value.trim() : "";
  const body = inputBody ? inputBody.value.trim() : "";
  if (!title && !body) return alert("메모 내용을 적어 주세요.");
  if (!Array.isArray(dayObj.items)) dayObj.items = [];
  if (editingMemoId) {
    const it = dayObj.items.find(x => String(x.id) === String(editingMemoId));
    if (!it) { closeMemoModal(); return; }
    it.kind = "memo";
    it.memoTitle = title;
    it.memo = body;
    it.place = title || (body.split("\n").map(s => s.trim()).find(Boolean) || "").slice(0, 40);
    it.time = "";
    if (!Array.isArray(it.badges) || !it.badges.length) it.badges = ["📝 메모"];
    // 위치(배열 순서)는 그대로 둔다 — 수정만으로 카드가 튀지 않게
  } else {
    dayObj.items.unshift(makeMemoItem(title, body));   // 그날 맨 위
  }
  closeMemoModal();
  saveState();   // 저장 + 지도·경비·요약까지 다시 그리기
}

// 메모를 하루 안에서 위·아래로 옮긴다 (배열 순서 = 화면 순서)
export function moveMemo(itemId, delta) {
  if (!canEdit()) return alert("읽기 전용 권한이라 메모 위치를 바꿀 수 없어요.");
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj) return;
  const i = (dayObj.items || []).findIndex(x => String(x.id) === String(itemId));
  const j = i + (Number(delta) || 0);
  if (i < 0 || j < 0 || j >= dayObj.items.length) return;
  const [moved] = dayObj.items.splice(i, 1);
  dayObj.items.splice(j, 0, moved);
  saveState();
}