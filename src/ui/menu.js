// @module src/ui/menu.js
// 메뉴 모달 — OCR 결과 편집 · 인라인 수정
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { saveState } from "../state/store.js";
import { escapeAttr, escapeHtmlText, fmt } from "../utils/format.js";
import { isVariablePriceText, menuPriceLabel, parseManualMenuPrice, parseMenuTextToItems, preprocessMenuImageForOcr } from "../services/ocr.js";



// 메뉴판 사진 OCR — 여러 장을 고르면 순서대로 읽어 텍스트·메뉴를 합진다
export async function handleMenuImageFiles(files) {
  const list = Array.from(files || []).filter(Boolean);
  if (!list.length) return;
  const stEl = document.getElementById("menu-ocr-status");
  if (!window.Tesseract) return (stEl.textContent = "OCR 라이브러리 로드 중입니다. 잠시 후 다시 시도해 주세요.");
  const texts = [];
  let parsedCount = 0;
  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    // 여러 장일 때만 '1/3장'을 붙인다 (한 장이면 기존 문구 그대로)
    const tag = list.length > 1 ? `${i + 1}/${list.length}장 ` : "";
    stEl.textContent = `📷 ${tag}사진에서 메뉴 글자를 읽는 중...`;
    try {
      // 원본 대신 다듬은 그림(헤더·사진 칸 크롭 + 그레이스케일·대비·업스케일)으로 읽는다
      const ocrInput = await preprocessMenuImageForOcr(file);
      const res = await window.Tesseract.recognize(ocrInput, "kor+eng", {
        logger: m => {
          if (m.status === "recognizing text") stEl.textContent = `📷 ${tag}메뉴판 분석 중... ${Math.round((m.progress || 0) * 100)}%`;
        }
      });
      const text = String((res && res.data && res.data.text) || "").trim();
      if (!text) continue;
      texts.push(text);
      const parsed = parseMenuTextToItems(text);
      parsed.forEach(p => { if (!draftMenus.some(m => m.name === p.name)) draftMenus.push(p); });
      parsedCount += parsed.length;
    } catch (e) {
      // 한 장이 실패해도 나머지 사진은 계속 읽는다
    }
  }
  if (!texts.length) return (stEl.textContent = "사진에서 글자를 읽지 못했어요. 더 선명한 사진으로 다시 시도해 주세요.");
  document.getElementById("menu-bulk-text").value = texts.join("\n");
  renderMenuDraft();
  if (parsedCount) {
    stEl.textContent = `✓ 사진 ${list.length}장에서 ${parsedCount}개 메뉴를 인식해 추가했습니다!`;
  } else {
    stEl.textContent = "글자는 읽었지만 가격 패턴을 못 찾았어요. 위 입력창에서 다듬고 '텍스트로 일괄 추가'를 눌러주세요.";
  }
}

// 한 장만 넘어오는 예전 경로(붙여넣기 등)도 같은 함수로 처리한다
export async function handleMenuImageFile(file) { return handleMenuImageFiles([file]); }

document.getElementById("menu-modal")?.addEventListener("paste", (ev) => {
  const items = ev.clipboardData?.items || [];
  const images = [];
  for (const it of items) {
    if (it.type.startsWith("image/")) images.push(it.getAsFile());
  }
  if (images.length) {
    ev.preventDefault();
    handleMenuImageFiles(images);
  }
});

export let editingMenuDayIdx = -1;
export let editingMenuItemId = null;
export let editingMenuRowIdx = -1;          // 지금 인라인 수정 중인 메뉴 행 (-1 = 없음)
export let draftMenus = [];

export function openMenuModal(itemId) {
  const dIdx = state.days.findIndex(d => d.day === currentDay);
  if (dIdx < 0) return;
  const item = state.days[dIdx].items.find(x => x.id === itemId);
  if (!item || !item.menus) return;
  editingMenuDayIdx = dIdx;
  editingMenuItemId = itemId;
  draftMenus = item.menus.map(m => ({ ...m }));
  editingMenuRowIdx = -1;
  // 다른 식당·카페에서 쓰던 입력·OCR 상태가 남지 않게 매번 비운다
  const reset = (id, prop, val) => {
    const el = document.getElementById(id);
    if (el) el[prop] = val;
  };
  reset("menu-bulk-text", "value", "");
  reset("menu-ocr-status", "textContent", "");
  reset("menu-custom-name", "value", "");
  reset("menu-custom-price", "value", "");
  reset("menu-ocr-file", "value", "");
  document.getElementById("menu-modal-title").textContent = `🍽️ ${item.place} 메뉴`;
  renderMenuDraft();
  document.getElementById("menu-modal").classList.add("open");
}

export function closeMenuModal() { document.getElementById("menu-modal").classList.remove("open"); }

// 목록 행의 구조: 윗줄 [메뉴명 · ✏️ · ✕] / 아랫줄 [가격 · − 수량 +]
// ✏️(또는 이름·가격을 탭)를 누르면 그 행만 입력칸으로 바뀌어 바로 고칠 수 있다
export function renderMenuDraft() {
  const listEl = document.getElementById("menu-modal-list");
  const hintEl = document.getElementById("menu-edit-hint");
  const keepScroll = listEl.scrollTop;          // 다시 그려도 목록이 맨 위로 튀지 않게
  if (hintEl) hintEl.style.display = draftMenus.length ? "" : "none";
  if (editingMenuRowIdx >= draftMenus.length || editingMenuRowIdx < 0) editingMenuRowIdx = -1;
  if (!draftMenus.length) {
    listEl.innerHTML = `<div class="menu-empty">아직 메뉴가 없어요. 아래에서 메뉴판을 통째로 불러오거나 직접 추가해 주세요.</div>`;
  } else {
    listEl.innerHTML = draftMenus.map((m, i) => menuRowHtml(m, i)).join("");
  }
  listEl.scrollTop = keepScroll;
  updateMenuTotal();
}

export function menuRowHtml(m, i) {
  const editing = i === editingMenuRowIdx;
  const nameCell = editing
    ? `<input class="input menu-name-input" data-menu-name="${i}" value="${escapeAttr(m.name || "")}" maxlength="60" placeholder="메뉴명" oninput="setMenuRowName(${i}, this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();commitMenuRow(${i});}" />`
    : `<div class="menu-name-wrap" onclick="editMenuRow(${i}, 'name')"><div class="menu-name-text">${escapeHtmlText(m.name)}</div></div>`;
  const priceCell = editing
    ? `<input class="input menu-price-input" data-menu-price="${i}" type="text" inputmode="decimal" value="${escapeAttr(menuPriceInputText(m))}" placeholder="가격 (변동은 -)" oninput="setMenuRowPrice(${i}, this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();commitMenuRow(${i});}" />`
    : `<div class="menu-price-wrap" onclick="editMenuRow(${i}, 'price')"><span class="menu-price-text${Number(m.price) > 0 && !m.variablePrice ? " fixed" : ""}">${menuPriceLabel(m)}</span></div>`;
  const editBtn = editing
    ? `<button class="menu-ic-btn done" type="button" title="수정 완료" aria-label="수정 완료" onclick="commitMenuRow(${i})">✓</button>`
    : `<button class="menu-ic-btn" type="button" title="메뉴명·가격 수정" aria-label="메뉴명·가격 수정" onclick="editMenuRow(${i})">✏️</button>`;
  return `
        <div class="menu-row${editing ? " editing" : ""}" data-menu-row="${i}">
          <div class="menu-row-top">
            ${nameCell}
            ${editBtn}
            <button class="menu-ic-btn del" type="button" title="목록에서 빼기" aria-label="목록에서 빼기" onclick="removeMenuRow(${i})">✕</button>
          </div>
          <div class="menu-row-bottom">
            ${priceCell}
            <div class="menu-qty">
              <button class="menu-qty-btn" type="button" aria-label="수량 줄이기" onclick="chgMenuQty(${i}, -1)">−</button>
              <strong class="menu-qty-num" data-menu-qty="${i}">${Number(m.qty) || 0}</strong>
              <button class="menu-qty-btn" type="button" aria-label="수량 늘리기" onclick="chgMenuQty(${i}, 1)">+</button>
            </div>
          </div>
        </div>`;
}

// 합계는 다시 그리지 않고 숫자만 새로 고친다 (입력 중인 칸이 흔들리지 않게)
export function updateMenuTotal() {
  const sum = draftMenus.reduce((s, m) => s + (Number(m.price) || 0) * (Number(m.qty) || 0), 0);
  const el = document.getElementById("menu-modal-total");
  if (el) el.textContent = fmt(sum);
}

// 수정 입력칸에 넣을 가격 글자 — 가격 변동은 '-'
export function menuPriceInputText(m) {
  const price = Number(m && m.price);
  if (!m || m.variablePrice || m.price === null || m.price === undefined || !isFinite(price) || price <= 0) return "-";
  return String(price);
}

export function editMenuRow(idx, field) {
  if (!draftMenus[idx]) return;
  editingMenuRowIdx = idx;
  renderMenuDraft();
  const sel = field === "price" ? `[data-menu-price="${idx}"]` : `[data-menu-name="${idx}"]`;
  const el = document.querySelector(`#menu-modal-list ${sel}`);
  if (!el || typeof el.focus !== "function") return;
  try { el.focus({ preventScroll: true }); } catch { try { el.focus(); } catch {} }
  try { el.scrollIntoView({ block: "nearest" }); } catch {}
  // 바로 다시 칠 수 있게 전체 선택 (OCR 오인식을 고치는 게 가장 흔한 일)
  if (typeof el.select === "function") { try { el.select(); } catch {} }
}

export function commitMenuRow(idx) {
  const m = draftMenus[idx];
  if (m) {
    const nameEl = document.querySelector(`#menu-modal-list [data-menu-name="${idx}"]`);
    if (nameEl && typeof nameEl.value === "string") {
      const nm = nameEl.value.replace(/\s+/g, " ").trim();
      if (nm) m.name = nm;                      // 이름을 다 지웠으면 직전 이름을 그대로 둔다
    }
    const priceEl = document.querySelector(`#menu-modal-list [data-menu-price="${idx}"]`);
    if (priceEl && typeof priceEl.value === "string") applyMenuRowPrice(idx, priceEl.value);
  }
  editingMenuRowIdx = -1;
  renderMenuDraft();
}

export function setMenuRowName(idx, value) {
  const m = draftMenus[idx];
  if (!m) return;
  // 입력 중에는 다시 그리지 않는다 (커서가 튀지 않게). 다 지운 순간에는 직전 이름을 지킨다
  const v = String(value == null ? "" : value);
  if (v.trim()) m.name = v;
}

// '6,500' · '6,500원' · '6500' → 6500 / '-' · '가격 변동' · 빈칸 → 가격 변동(합계 0원)
export function applyMenuRowPrice(idx, value) {
  const m = draftMenus[idx];
  if (!m) return;
  const s = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  const digits = s.replace(/[^0-9]/g, "");
  if (digits) {
    const num = Number(digits);
    if (num > 0) { m.price = num; delete m.variablePrice; return; }
  }
  if (!s || digits || isVariablePriceText(s)) {
    m.price = null;
    m.variablePrice = true;
    return;
  }
  // 숫자도 '변동' 표시도 아니면 직전 값을 그대로 둔다 (합계가 흔들리지 않게)
}

export function setMenuRowPrice(idx, value) {
  applyMenuRowPrice(idx, value);
  updateMenuTotal();
}

export function removeMenuRow(idx) {
  if (!draftMenus[idx]) return;
  draftMenus.splice(idx, 1);
  editingMenuRowIdx = -1;
  renderMenuDraft();
}

export function chgMenuQty(idx, delta) {
  const m = draftMenus[idx];
  if (!m) return;
  m.qty = Math.max(0, (Number(m.qty) || 0) + delta);
  const qtyEl = document.querySelector(`#menu-modal-list [data-menu-qty="${idx}"]`);
  if (qtyEl) qtyEl.textContent = String(m.qty);
  updateMenuTotal();
}

export function addCustomMenuItem() {
  const n = document.getElementById("menu-custom-name").value.trim();
  const parsed = parseManualMenuPrice(document.getElementById("menu-custom-price").value);
  if (!n) return alert("메뉴명을 입력해 주세요.");
  if (!parsed) return alert("가격을 숫자로 입력하거나, 가격 변동 메뉴는 '-'로 비워 두세요.");
  const item = parsed.variable
    ? { name: n, price: null, variablePrice: true, qty: 1 }
    : { name: n, price: parsed.price, qty: 1 };
  draftMenus.push(item);
  document.getElementById("menu-custom-name").value = "";
  document.getElementById("menu-custom-price").value = "";
  renderMenuDraft();
}

export function saveMenuSelection() {
  const dayObj = state.days[editingMenuDayIdx];
  const item = dayObj?.items.find(x => x.id === editingMenuItemId);
  if (!item) return;
  // 인라인으로 고치던 칸이 남아 있으면 먼저 반영한다
  if (editingMenuRowIdx >= 0 && draftMenus[editingMenuRowIdx]) commitMenuRow(editingMenuRowIdx);
  // 이름·가격을 한 번 더 다듬어 저장한다 — 이름이 빈 행은 저장하지 않는다
  const cleaned = draftMenus.map(m => {
    const price = Number(m.price);
    const variable = m.variablePrice === true || m.price === null || m.price === undefined || !isFinite(price) || price <= 0;
    return {
      name: String(m.name || "").replace(/\s+/g, " ").trim(),
      price: variable ? null : price,
      ...(variable ? { variablePrice: true } : {}),
      qty: Math.max(0, Number(m.qty) || 0)
    };
  }).filter(m => m.name);
  draftMenus = cleaned;
  item.menus = cleaned;
  // '가격 변동'(-) 메뉴는 합계에서 0원으로 더한다 (오류 없이)
  item.costTotal = cleaned.reduce((s, m) => s + (Number(m.price) || 0) * (Number(m.qty) || 0), 0);

  // 해당 일차 식비 경비 항목도 자동 동기화
  const foodSum = dayObj.items.filter(x => Array.isArray(x.menus)).reduce((s, x) => s + (x.costTotal || 0), 0);
  const expId = dayObj.day === 1 ? "e5" : dayObj.day === 2 ? "e6" : "e7";
  const expRow = state.expenses.find(e => e.id === expId);
  if (expRow) expRow.amount = foodSum;

  closeMenuModal();
  saveState();
}