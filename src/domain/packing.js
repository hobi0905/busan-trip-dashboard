// @module src/domain/packing.js
// 짐 챙기기 목록 생성과 개인 저장
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { PACKING_AGES, PACKING_CAMERA_GROUP, PACKING_CAMERA_RE, PACKING_ETC_GROUP, PACKING_GENDERS, PACKING_STYLES, PACKING_VISION, PACKING_VISION_GROUP, PACKING_VISION_RE, PERIOD_ITEM_NAMES } from "../config/constants.js";
import { CITY_GEO, HEATWAVE_APPARENT, apparentFromDry, seasonalEstimate } from "../config/presets.js";
import { getLocalKey, saveState } from "../state/store.js";
import { escapeAttr } from "../utils/format.js";
import { pushToCloud } from "../state/cloudSync.js";


export const PACKING_GROUPS = ["👕 의류·신발", "🧴 세면·뷰티", "📱 전자기기", PACKING_CAMERA_GROUP, PACKING_VISION_GROUP, "💊 건강·상비약", "📄 서류·결제", PACKING_ETC_GROUP];
export let packingDraft = null;
export let packingDraftTrip = "";

export function getPackingUserId() {
  return (myProfile && myProfile.id) ? myProfile.id : "default";
}

export function getPersonalPackingStorageKey() {
  return `trip_packing_${currentSyncId}_${getPackingUserId()}`;
}

export function savePersonalPackingLocal(pObj) {
  try { localStorage.setItem(getPersonalPackingStorageKey(), JSON.stringify(pObj)); } catch {}
}

export function getPacking() {
  const uid = getPackingUserId();
  if (!state.packingByUser || typeof state.packingByUser !== "object") state.packingByUser = {};
  if (!state.packingByUser[uid]) {
    // Migrate legacy shared state.packing for host/single-user only
    const isOwner = !state.meta?.hostId || state.meta.hostId === uid;
    if (isOwner && state.packing && typeof state.packing === "object" && state.packing.setupDone) {
      state.packingByUser[uid] = structuredClone(state.packing);
    } else {
      let loaded = null;
      try {
        const raw = localStorage.getItem(getPersonalPackingStorageKey());
        if (raw) loaded = JSON.parse(raw);
      } catch {}
      state.packingByUser[uid] = loaded || {};
    }
  }
  const pk = state.packingByUser[uid];
  migratePackingGroups(pk);
  ensureTripodInPacking(pk);
  return pk;
}

// 예전 카테고리(📷 촬영·기타 · 🎒 기타)로 저장된 목록을 📷 촬영 / 📦 기타로 정리
export function normalizePackingGroup(name, group) {
  const g = String(group || "");
  const nm = String(name || "");
  // 안경·콘택트렌즈 용품은 언제나 👓 안경·렌즈 칸으로
  if (PACKING_VISION_RE.test(nm) && !PACKING_CAMERA_RE.test(nm)) return PACKING_VISION_GROUP;
  // 예전 두 카테고리는 이름을 보고 📷 촬영 / 📦 기타로 나눈다 (삼각대·셀카봉은 촬영)
  if (g === "🎒 기타" || g === "📷 촬영·기타") {
    return PACKING_CAMERA_RE.test(nm) ? PACKING_CAMERA_GROUP : PACKING_ETC_GROUP;
  }
  return g || PACKING_ETC_GROUP;
}

export function migratePackingGroups(pk) {
  if (!pk || !Array.isArray(pk.items)) return;
  pk.items.forEach(it => {
    if (!it) return;
    it.group = normalizePackingGroup(it.name, it.group);
  });
}

// 이미 만들어 둔 짐 목록에도 '삼각대'를 한 번만 채워 넣는다
export function ensureTripodInPacking(pk) {
  if (!pk || !pk.setupDone || !Array.isArray(pk.items)) return;
  if (pk.items.some(it => it && String(it.name || "").includes("삼각대"))) return;
  pk.items.push({ id: "pk-tripod", name: "삼각대", qty: 1, group: PACKING_CAMERA_GROUP, checked: false });
}

export function packingDraftInit() {
  const p = getPacking();
  const ctx = packingContext();
  if (!packingDraft || packingDraftTrip !== currentSyncId) {
    const defaultDips = (ctx.sea && ctx.maxT >= 20) ? 1 : 0;
    packingDraft = {
      gender: p.gender || "female",
      age: p.age || "20",
      style: p.tripStyle || "couple",
      waterDips: typeof p.waterDips === "number" ? p.waterDips : defaultDips,
      vision: p.vision || "none"
    };
    packingDraftTrip = currentSyncId;
  }
  return packingDraft;
}

export function packingContext() {
  const nights = Math.max(1, (state.days || []).length - 1);
  const days = nights + 1;
  const dateStr = state.days?.[0]?.date || state.meta?.startDate;
  const d0 = dateStr ? new Date(dateStr + "T00:00:00") : new Date();
  const month = isNaN(d0) ? new Date().getMonth() : d0.getMonth();
  const overseas = state.meta?.tripType === "overseas";
  const dest = String(state.meta?.destination || "부산").split(/[(\s]/)[0] || "부산";
  let minT = null, maxT = null, appMaxT = null;
  const ws = (state.weather || []).filter(w => typeof w.minTemp === "number" && typeof w.maxTemp === "number");
  if (ws.length) {
    minT = Math.round(ws.reduce((a, w) => a + w.minTemp, 0) / ws.length);
    maxT = Math.round(ws.reduce((a, w) => a + w.maxTemp, 0) / ws.length);
    const apps = ws.map(w => typeof w.apparentMax === "number" ? w.apparentMax : apparentFromDry(w.maxTemp, w.minTemp));
    appMaxT = Math.round(apps.reduce((a, b) => a + (Number(b) || 0), 0) / apps.length);
  } else {
    const g = Object.keys(CITY_GEO).find(k => dest.includes(k));
    const est = seasonalEstimate(dest, month, g ? CITY_GEO[g].lat : undefined);
    minT = est.min; maxT = est.max;
    appMaxT = apparentFromDry(est.max, est.min);
  }
  const blob = JSON.stringify((state.days || []).map(d => [d.area, d.areaDetail, d.subtitle, (d.items || []).map(i => `${i.place} ${i.memo || ""}`)]));
  const sea = /바다|해변|해수욕|광안리|해운대|본다이|맨리|워터파크|수영|오션|비치|beach/i.test(blob);
  return { nights, days, month, overseas, dest, minT, maxT, apparentMax: appMaxT, sea };
}

export function generatePackingList() {
  const d = packingDraftInit();
  const ctx = packingContext();
  const p = getPacking();
  const prevChecked = {};
  (p.items || []).forEach(it => { if (it && it.name) prevChecked[it.name] = Boolean(it.checked); });
  const sets = ctx.nights + 1;
  const dips = Math.max(0, Math.min(3, Number(d.waterDips) || 0));
  const extra = dips;
  const hasWaterDip = dips > 0;
  const feelsMax = typeof ctx.apparentMax === "number" ? ctx.apparentMax : ctx.maxT;
  const cold = ctx.maxT <= 10, hot = feelsMax >= HEATWAVE_APPARENT;
  const rows = [];
  const add = (group, name, qty = 1) => rows.push({ group, name, qty: Math.max(1, Math.round(qty)) });
  const addUnique = (group, name, qty = 1) => { if (!rows.some(r => r.name === name)) add(group, name, qty); };
  const vision = d.vision || "none";
  const wantGlasses = vision === "glasses" || vision === "both";
  const wantLens = vision === "lens" || vision === "both";

  add("👕 의류·신발", "속옷", sets + extra);
  add("👕 의류·신발", "양말", sets + extra);
  add("👕 의류·신발", "상의", ctx.days);
  add("👕 의류·신발", "하의", Math.max(2, Math.ceil(ctx.days / 2)));
  add("👕 의류·신발", "여벌 옷", hasWaterDip ? Math.max(1, dips) : 1);
  add("👕 의류·신발", "잠옷", 1);
  if (hasWaterDip) {
    add("👕 의류·신발", "수영복", 1);
    add("👕 의류·신발", "비치타월·여분 수건", dips);
    add("👕 의류·신발", "슬리퍼·아쿠아슈즈", 1);
  }
  if (cold) {
    add("👕 의류·신발", "패딩·코트", 1);
    add("👕 의류·신발", "기모 이너", ctx.days);
    add("👕 의류·신발", "목도리", 1);
    add("👕 의류·신발", "장갑", 1);
    add("👕 의류·신발", "핫팩", ctx.days * 2);
  } else if (hot) {
    add("👕 의류·신발", "모자", 1);
    add("👕 의류·신발", "선글라스", 1);
  } else {
    add("👕 의류·신발", "얇은 겉옷", 1);
  }
  add("👕 의류·신발", "편한 운동화", 1);

  add("🧴 세면·뷰티", "세면도구 (칫솔·치약)", 1);
  add("🧴 세면·뷰티", "스킨케어·화장품", 1);
  add("🧴 세면·뷰티", "선크림", 1);
  add("🧴 세면·뷰티", "보습제·립밤", 1);
  if (d.gender === "female") add("🧴 세면·뷰티", "생리대 (예비용)", 3);
  if (ctx.overseas) add("🧴 세면·뷰티", "어댑터·멀티탭", 1);

  add("📱 전자기기", "보조배터리", 1);
  add("📱 전자기기", "충전기·케이블", 2);
  add("📱 전자기기", "이어폰", 1);
  add(PACKING_CAMERA_GROUP, "삼각대", 1);
  if (hasWaterDip || hot) add("📱 전자기기", "방수팩", 1);

  add("💊 건강·상비약", "상비약 (소화제·진통제·밴드)", 1);
  add("💊 건강·상비약", "마스크", Math.max(2, ctx.days));
  if (cold) add("💊 건강·상비약", "감기약·비타민", 1);
  if (hasWaterDip) add("💊 건강·상비약", "멀미약·연고", 1);

  if (ctx.overseas) {
    add("📄 서류·결제", "여권", 1);
    add("📄 서류·결제", "eSIM·유심", 1);
    add("📄 서류·결제", "해외결제 카드·현지 화폐", 1);
    add("📄 서류·결제", "여행자보험 증서", 1);
    add("📄 서류·결제", "숙소·항공 바우처 (오프라인 저장)", 1);
  } else {
    add("📄 서류·결제", "신분증", 1);
    add("📄 서류·결제", "교통카드", 1);
    add("📄 서류·결제", "숙소·교통 예약 내역", 1);
  }

  add(PACKING_ETC_GROUP, "물병·텀블러", 1);
  add(PACKING_ETC_GROUP, "비닐봉지·지퍼백", 3);
  add(PACKING_ETC_GROUP, "우산", 1);
  add(PACKING_ETC_GROUP, "작은 크로스백", 1);

  // 👓 안경·렌즈 조건
  if (wantGlasses) {
    addUnique(PACKING_VISION_GROUP, "안경 클리너", 1);
    addUnique(PACKING_VISION_GROUP, "안경집", 1);
    addUnique(PACKING_VISION_GROUP, "안경(여분)", 1);
  }
  if (wantLens) {
    addUnique(PACKING_VISION_GROUP, "콘택트렌즈(일정 일수+여분)", Math.max(2, ctx.days + 2));
    addUnique(PACKING_VISION_GROUP, "렌즈 세척·보존액", 1);
    addUnique(PACKING_VISION_GROUP, "렌즈 케이스", 1);
    addUnique(PACKING_VISION_GROUP, "인공눈물", 1);
  }

  if (d.gender === "female" && p.periodMode) {
    add("💊 건강·상비약", "생리대 중형", ctx.days * 4);
    add("💊 건강·상비약", "생리대 대형", ctx.days * 2);
    add("💊 건강·상비약", "오버나이트 생리대", ctx.nights);
    add("💊 건강·상비약", "생리통 진통제", 1);
    add("👕 의류·신발", "여분 속옷 (생리 대비)", 2);
  }

  if (d.age === "10") add("📄 서류·결제", "학생증·용돈", 1);
  if (d.age === "20") add("📄 서류·결제", "학생증·신분증", 1);
  if (d.age === "30") add("💊 건강·상비약", "피로회복제", 1);
  if (d.age === "40") {
    add("💊 건강·상비약", "정기 복용약", 1);
    if (!wantGlasses) add(PACKING_VISION_GROUP, "여분 안경", 1);
  }

  const styleExtra = {
    couple: [[PACKING_ETC_GROUP, "커플룩·커플 소품"], [PACKING_CAMERA_GROUP, "셀카봉"], [PACKING_ETC_GROUP, "공용 지출 메모"]],
    honeymoon: [["👕 의류·신발", "신혼 촬영 드레스·정장"], [PACKING_ETC_GROUP, "부케·리본 소품"], [PACKING_ETC_GROUP, "기념 편지"]],
    anniversary: [[PACKING_ETC_GROUP, "기념 선물"], [PACKING_ETC_GROUP, "케이크 초·파티 소품"], ["👕 의류·신발", "기념일 한 벌"]],
    friends: [[PACKING_ETC_GROUP, "보드게임·카드"], [PACKING_ETC_GROUP, "공금 통장·더치페이 앱"], ["💊 건강·상비약", "공용 상비약"]],
    solo: [["📄 서류·결제", "비상 연락처 메모"], [PACKING_ETC_GROUP, "소형 자물쇠"], [PACKING_ETC_GROUP, "일정 캡처 공유"]],
    family: [[PACKING_ETC_GROUP, "아이 간식·물티슈"], ["💊 건강·상비약", "유아 상비약"], ["👕 의류·신발", "아이 여벌 옷"]]
  };
  (styleExtra[d.style] || []).forEach(([g, n]) => add(g, n, 1));
  if (ctx.overseas) add(PACKING_ETC_GROUP, "돌아오는 날 캐리어 여유 공간", 1);

  p.gender = d.gender;
  p.age = d.age;
  p.tripStyle = d.style;
  p.vision = vision;
  p.waterDips = dips;
  p.setupDone = true;
  p.generatedAt = new Date().toISOString();
  p.summary = { nights: ctx.nights, days: ctx.days, sea: hasWaterDip, waterDips: dips, overseas: ctx.overseas, minT: ctx.minT, maxT: ctx.maxT };
  p.items = rows.map((r) => ({
    id: "pk-" + Date.now().toString(36) + "-" + (++packingDraftSeq),
    name: r.name,
    qty: r.qty,
    group: r.group,
    checked: Boolean(prevChecked[r.name]),
    period: PERIOD_ITEM_NAMES.includes(r.name)
  }));
  saveState();
}

export function pickPackingChip(kind, value) {
  const d = packingDraftInit();
  if (kind === "gender") d.gender = value;
  if (kind === "age") d.age = value;
  if (kind === "style") d.style = value;
  if (kind === "waterDips") d.waterDips = Number(value) || 0;
  if (kind === "vision") d.vision = value;
  renderPacking();
}

export function confirmPackingSetup() {
  generatePackingList();
}

export function reopenPackingSetup() {
  getPacking().setupDone = false;
  saveState();
}

export function cancelPackingSetup() {
  const p = getPacking();
  if ((p.items || []).length) p.setupDone = true;
  renderPacking();
}

export function togglePeriodMode() {
  const p = getPacking();
  p.periodMode = !p.periodMode;
  if (!Array.isArray(p.items)) p.items = [];
  if (p.periodMode) {
    const ctx = packingContext();
    const addIfMissing = (name, qty, group) => {
      if (!p.items.some(i => i.name === name)) {
        p.items.push({ id: "pk-" + Date.now().toString(36) + "-" + (++packingDraftSeq), name, qty, group, checked: false, period: true });
      }
    };
    addIfMissing("생리대 중형", ctx.days * 4, "💊 건강·상비약");
    addIfMissing("생리대 대형", ctx.days * 2, "💊 건강·상비약");
    addIfMissing("오버나이트 생리대", ctx.nights, "💊 건강·상비약");
    addIfMissing("생리통 진통제", 1, "💊 건강·상비약");
    addIfMissing("여분 속옷 (생리 대비)", 2, "👕 의류·신발");
  } else {
    p.items = p.items.filter(i => !i.period);
  }
  saveState();
}

export function packingItem(id) {
  const p = getPacking();
  return (p.items || []).find(i => i.id === id);
}
export function togglePackingItem(id) {
  const it = packingItem(id);
  if (!it) return;
  it.checked = !it.checked;
  saveState();
}
export function setPackingName(id, name) {
  const it = packingItem(id);
  if (!it) return;
  const next = String(name || "").trim();
  if (!next) { renderPacking(); return; }
  it.name = next.slice(0, 40);
  saveState();
}
export function setPackingQty(id, qty) {
  const it = packingItem(id);
  if (!it) return;
  it.qty = Math.max(1, Math.min(99, Math.round(Number(qty) || 1)));
  saveState();
}
export function chgPackingQty(id, delta) {
  const it = packingItem(id);
  if (!it) return;
  it.qty = Math.max(1, Math.min(99, (Number(it.qty) || 1) + delta));
  saveState();
}
export function delPackingItem(id) {
  const p = getPacking();
  p.items = (p.items || []).filter(i => i.id !== id);
  saveState();
}
export function addPackingItem() {
  const input = document.getElementById("pk-new-name");
  const sel = document.getElementById("pk-new-group");
  const name = (input?.value || "").trim();
  if (!name) return alert("추가할 짐 이름을 입력해 주세요.");
  const p = getPacking();
  if (!Array.isArray(p.items)) p.items = [];
  p.items.push({
    id: "pk-" + Date.now().toString(36) + "-" + (++packingDraftSeq),
    name: name.slice(0, 40),
    qty: 1,
    group: sel?.value || PACKING_ETC_GROUP,
    checked: false
  });
  if (input) input.value = "";
  saveState();
}
export function resetPackingChecks() {
  const p = getPacking();
  (p.items || []).forEach(i => { i.checked = false; });
  saveState();
}
export async function savePackingNow() {
  const p = getPacking();
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  p.savedAt = `${hh}:${mm}`;
  try { savePersonalPackingLocal(p); } catch {}
  try { localStorage.setItem(getLocalKey(), JSON.stringify(state)); } catch {}
  if (typeof sbClient !== "undefined" && sbClient) {
    try { await pushToCloud(true); } catch {}
  }
  renderPacking();
  const btn = document.getElementById("pk-save-btn");
  if (btn) {
    const orig = btn.textContent;
    btn.textContent = "✅ 저장됨!";
    setTimeout(() => { if (btn) btn.textContent = orig; }, 1600);
  }
}

export function renderPacking() {
  const host = document.getElementById("packing-body");
  if (!host) return;
  const p = getPacking();
  const ctx = packingContext();
  const draft = packingDraftInit();
  const myNick = (myProfile && myProfile.nickname) ? `${myProfile.nickname}님의 ` : "내 ";

  if (!p.setupDone) {
    const chip = (kind, key, label, active) =>
      `<button class="pk-chip ${active ? "active" : ""}" onclick="pickPackingChip('${kind}','${key}')">${label}</button>`;
    const hasItems = (p.items || []).length > 0;
    host.innerHTML = `
          <div class="card">
            <div style="font-size:15px;font-weight:800;">🧳 ${myNick}짐 챙기기 설정</div>
            <div style="font-size:12px;color:var(--muted);margin:4px 0 12px;line-height:1.5;">동반인 각자의 조건에 맞춰 <b>${ctx.nights}박 ${ctx.days}일</b> 개인 짐 목록을 따로 만들어 드려요.</div>
            <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:4px;">성별</div>
            <div class="pk-setup-chips" style="margin-bottom:10px;">${PACKING_GENDERS.map(g => chip("gender", g.key, g.label, draft.gender === g.key)).join("")}</div>
            <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:4px;">연령대</div>
            <div class="pk-setup-chips" style="grid-template-columns:repeat(4,1fr);margin-bottom:10px;">${PACKING_AGES.map(a => chip("age", a.key, a.label, draft.age === a.key)).join("")}</div>
            <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:4px;">여행 성격</div>
            <div class="pk-setup-chips" style="margin-bottom:10px;">${PACKING_STYLES.map(s => chip("style", s.key, s.label, draft.style === s.key)).join("")}</div>
            <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:4px;">🏖️ 바다·물놀이 입수 예정</div>
            <div class="pk-setup-chips" style="grid-template-columns:repeat(4,1fr);margin-bottom:6px;">
              ${[{ k: 0, l: "안 들어감" }, { k: 1, l: "1회" }, { k: 2, l: "2회" }, { k: 3, l: "3회+" }].map(w => chip("waterDips", w.k, w.l, Number(draft.waterDips) === w.k)).join("")}
            </div>
            <div style="font-size:11px;color:var(--muted);margin-bottom:12px;">${ctx.maxT < 18 ? "쌀쌀/겨울 일정이라 기본 ‘안 들어감’으로 맞춰 뒀어요. 들어갈 예정이면 횟수를 골라 주세요!" : "입수 횟수만큼 속옷·양말·수건·수영복이 자동 추가돼요."}</div>
            <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:4px;">👓 렌즈 / 안경</div>
            <div class="pk-setup-chips" style="margin-bottom:6px;">${PACKING_VISION.map(v => chip("vision", v.key, v.label, (draft.vision || "none") === v.key)).join("")}</div>
            <div style="font-size:11px;color:var(--muted);margin-bottom:12px;">${(draft.vision || "none") === "none" ? "안경이나 콘택트렌즈를 쓰면 ‘👓 안경·렌즈’ 칸에 따로 담아드려요." : (draft.vision === "glasses" ? "‘👓 안경·렌즈’ 칸에 안경 클리너·안경집·여분 안경을 넣어 드려요." : draft.vision === "lens" ? "‘👓 안경·렌즈’ 칸에 콘택트렌즈·보존액·렌즈 케이스·인공눈물을 넣어 드려요." : "‘👓 안경·렌즈’ 칸에 안경과 콘택트렌즈 용품을 모두 넣어 드려요.")}</div>
            <button class="btn btn-primary" style="width:100%;" onclick="confirmPackingSetup()">✨ 짐 목록 자동 만들기</button>
            ${hasItems ? `<button class="btn btn-soft btn-sm" style="width:100%;margin-top:8px;" onclick="cancelPackingSetup()">그대로 두기 (기존 목록 유지)</button>` : ""}
          </div>`;
    return;
  }

  const items = p.items || [];
  const done = items.filter(i => i.checked).length;
  const pct = items.length ? Math.round(done / items.length * 100) : 0;
  const feelsCtxMax = typeof ctx.apparentMax === "number" ? ctx.apparentMax : ctx.maxT;
  const seasonLabel = ctx.maxT <= 10
    ? `❄️ 겨울·한파 (최고 ${ctx.maxT}°C)`
    : feelsCtxMax >= HEATWAVE_APPARENT
      ? `☀️ 폭염 (체감 최고 ${feelsCtxMax}°C)`
      : `${ctx.maxT >= 17 ? "🌤️ 선선" : "🍂 쌀쌀"} (최고 ${ctx.maxT}°C)`;
  const styleLabel = (PACKING_STYLES.find(s => s.key === p.tripStyle) || {}).label || "";
  const genderLabel = (PACKING_GENDERS.find(g => g.key === p.gender) || {}).label || "";
  const ageLabel = (PACKING_AGES.find(a => a.key === p.age) || {}).label || "";
  const visionLabel = p.vision && p.vision !== "none" ? (PACKING_VISION.find(v => v.key === p.vision) || {}).label || "" : "";
  const groups = [];
  const gmap = {};
  items.forEach(it => {
    const g = normalizePackingGroup(it.name, it.group);
    it.group = g;
    if (!gmap[g]) { gmap[g] = []; groups.push(g); }
    gmap[g].push(it);
  });
  // 카테고리 순서를 📷 촬영 → 📦 기타 순으로 고정
  const gOrder = (g) => { const i = PACKING_GROUPS.indexOf(g); return i < 0 ? PACKING_GROUPS.length : i; };
  groups.sort((a, b) => gOrder(a) - gOrder(b));

  host.innerHTML = `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              <div style="font-size:15px;font-weight:800;">🧳 ${myNick}짐 챙기기</div>
              <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${ctx.nights}박 ${ctx.days}일 · ${styleLabel} · ${genderLabel} ${ageLabel}${visionLabel ? ` · ${visionLabel}` : ""}</div>
            </div>
            <div style="font-size:13px;font-weight:800;color:var(--ocean-dark);white-space:nowrap;">${done}/${items.length}</div>
          </div>
          <div class="pk-progress"><span style="width:${pct}%"></span></div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;">
            <span class="tag blue">${seasonLabel}</span>
            ${(Number(p.waterDips) || 0) > 0 ? `<span class="tag blue">🏖️ 입수 ${p.waterDips >= 3 ? "3회+" : p.waterDips + "회"} (+${p.waterDips}세트)</span>` : `<span class="tag">🏖️ 물놀이 없음</span>`}
            <span class="tag">${ctx.overseas ? "✈️ 해외" : "🇰🇷 국내"}</span>
            ${visionLabel ? `<span class="tag">${visionLabel}</span>` : ""}
            <span class="tag">속옷·양말 ${ctx.nights + 1 + Math.min(3, Number(p.waterDips) || 0)}세트</span>
          </div>
          <div class="pk-toolbar">
            <button class="btn btn-primary btn-sm" id="pk-save-btn" onclick="savePackingNow()">💾 짐 목록 저장</button>
            <button class="btn btn-soft btn-sm" onclick="reopenPackingSetup()">⚙️ 조건 다시 고르기</button>
            <button class="btn btn-soft btn-sm" onclick="resetPackingChecks()">↺ 체크 초기화</button>
          </div>
          <div style="font-size:11px;color:var(--muted);margin-top:6px;">${p.savedAt ? `💾 마지막 저장: ${escapeAttr(p.savedAt)} (수량·체크 변경 시에도 자동 저장돼요)` : "수량·체크를 바꾸면 자동 저장되고, 💾 버튼으로 바로 저장할 수도 있어요."}</div>
          ${p.gender === "female" ? `
          <div style="margin-top:10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm ${p.periodMode ? "btn-primary" : "btn-soft"}" onclick="togglePeriodMode()">🩸 생리예정 ${p.periodMode ? "ON" : "OFF"}</button>
            <span style="font-size:11px;color:var(--muted);flex:1;min-width:120px;">${p.periodMode ? "생리대·진통제·여분 속옷까지 자동 반영됐어요" : "켜면 생리용품이 일정 일수에 맞춰 자동 추가돼요"}</span>
          </div>` : ""}
        </div>
        ${groups.map(g => `
          <div class="card">
            <div class="chk-group-head"><span>${g}</span><span class="cnt">${gmap[g].filter(i => i.checked).length}/${gmap[g].length}</span></div>
            ${gmap[g].map(it => `
              <div class="pk-item ${it.checked ? "done" : ""}">
                <input type="checkbox" ${it.checked ? "checked" : ""} onchange="togglePackingItem('${it.id}')" style="width:17px;height:17px;flex-shrink:0;" />
                <input class="pk-name" value="${escapeAttr(it.name)}" onchange="setPackingName('${it.id}', this.value)" />
                <div class="pk-qty">
                  <button onclick="chgPackingQty('${it.id}', -1)">−</button>
                  <input type="number" min="1" max="99" value="${Number(it.qty) || 1}" onchange="setPackingQty('${it.id}', this.value)" />
                  <button onclick="chgPackingQty('${it.id}', 1)">+</button>
                </div>
                <button class="pk-del" onclick="delPackingItem('${it.id}')" aria-label="삭제">×</button>
              </div>
            `).join("")}
          </div>
        `).join("")}
        <div class="card">
          <div style="font-size:12.5px;font-weight:800;margin-bottom:6px;">＋ 항목 추가</div>
          <div class="row" style="margin-bottom:0;">
            <input id="pk-new-name" class="input" placeholder="예: 우비, 보조배터리" maxlength="40" onkeydown="if(event.key==='Enter'){event.preventDefault();addPackingItem();}" />
            <select id="pk-new-group" class="input" style="width:118px;">
              ${PACKING_GROUPS.map(g => `<option>${g}</option>`).join("")}
            </select>
          </div>
          <button class="btn btn-soft btn-sm" style="width:100%;margin-top:8px;" onclick="addPackingItem()">＋ 목록에 추가</button>
        </div>`;
}