// @module src/domain/benefits.js
// 청년·카드 혜택 체크와 적용
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { canEdit, inferItemExpenseCategory, saveState } from "../state/store.js";
import { escapeAttr, fmt } from "../utils/format.js";
import { appSyncStamp } from "../ui/bookingApps.js";
import { flashSyncBox, runSoftButton, tripCountryCodes } from "./tripChecks.js";



/* =====================================================================
   🎁 혜택 체크 (국내·해외 할인/패스/멤버십 DB)
   ===================================================================== */
export const BENEFIT_RULES = [
  { id: "ktx", scope: "KR", test: (it, txt) => /KTX|SRT|코레일|ITX|무궁화|새마을/.test(txt) && (Number(it.costTotal) || 0) >= 10000,
    title: "KTX 청년·힘내라 청춘 / N카드 / 조조할인", low: 0.05, high: 0.3,
    tip: "코레일 앱에서 청년(만 24세 이하)·힘내라 청춘·N카드(2인 동반석)·조조할인(5~20%) 중 가장 유리한 것만 골라 적용. 카드사 할인은 별도.",
    where: "letskorail.com" },
  { id: "blueline", scope: "KR", test: (it, txt) => /해변열차|스카이캡슐|블루라인/.test(txt),
    title: "블루라인파크 온라인 사전예매·패키지", low: 0.05, high: 0.2,
    tip: "공식 홈페이지 사전예매와 해변열차+스카이캡슐 패키지가 현장가보다 저렴한 경우가 많아요. 2인 동반권도 확인.",
    where: "bluelinepark.com" },
  { id: "hotel", scope: "KR", test: (it, txt) => /호텔|숙소|리조트|펜션|체크인/.test(txt) && (Number(it.costTotal) || 0) >= 50000,
    title: "숙소 카드사 프로모션·캐시백", low: 0.03, high: 0.1,
    tip: "아고다·부킹 앱 전용 쿠폰, 결제 카드사 캐시백, 호텔 공식 예약가를 나란히 비교. 취소 불가 요금이 가장 싸요.",
    where: "예약처 앱" },
  { id: "dining", scope: "KR", test: (it, txt) => (Array.isArray(it.menus) || /식당|국밥|피자|떡볶이|카페|커피|베이커리|맛집|시장/.test(txt)) && (Number(it.costTotal) || 0) >= 10000,
    title: "통신사 멤버십·카드사 외식 할인", low: 0.03, high: 0.1,
    tip: "SKT T멤버십·카드사 외식 브랜드 할인, 캐치테이블·테이블링 예약 쿠폰 확인. 현장 결제 전에 앱에서 매장을 찾아보세요.",
    where: "멤버십 앱" },
  { id: "transit", scope: "KR", test: (it, txt) => inferItemExpenseCategory(it) === "교통" && !/KTX|SRT|코레일|ITX|무궁화|새마을/.test(txt) && (Number(it.moveCost) || 0) > 0,
    title: "대중교통 교통카드·정액권", low: 0, high: 0.06,
    tip: "1회권 대신 교통카드(환승 할인). 하루 3회 이상 타면 1일권·K-패스가 유리한지 계산해 보세요.",
    where: "부산 교통카드" },
  { id: "pass", scope: "KR", test: (it, txt) => !Array.isArray(it.menus) && /전망대|박물관|미술관|투어|입장|관광지|해수욕장|타워/.test(txt) && (Number(it.costTotal) || 0) >= 8000,
    title: "관광지 온라인 예매·지역 패스", low: 0.05, high: 0.25,
    tip: "공식 온라인 예매 할인. 2곳 이상 유료 관광지를 가면 Visit Busan Pass·시티투어 패스가 이득인지 계산.",
    where: "visitbusan.net" },
  { id: "au-opal", scope: "AU", test: (it, txt) => /Opal|교통|버스|전철|페리|트레인|Train/.test(txt),
    title: "Opal 카드 주말·일요일 상한", low: 0.1, high: 0.35,
    tip: "주말·일요일은 Opal 일일 상한 요금이 적용돼요. 1회권 대신 카드 태그온, 같은 카드로 계속 타면 상한까지만 나가요.",
    where: "transportnsw.info" },
  { id: "au-opera", scope: "AU", test: (it, txt) => /오페라하우스|Opera|블루마운틴|Blue Mountain|타워|전망대|투어/.test(txt),
    title: "오페라하우스 콤보패스·투어 패스", low: 0.05, high: 0.2,
    tip: "오페라하우스 투어+공연 콤보, 블루마운틴 Explorer 패스로 교통+명소를 한 번에.", where: "공식 예매" },
  { id: "jp-pass", scope: "JP", test: (it, txt) => /신간선|주유|JR|전철|지하철|버스|패스/.test(txt),
    title: "JR 패스·지하철 패스·IC카드", low: 0.05, high: 0.25,
    tip: "이동 구간이 많으면 JR 패스, 도시 내는 24/48/72시간 지하철 패스, 짧은 구간은 Suica·ICOCA가 유리해요.", where: "JR / 지하철" },
  { id: "jp-taxfree", scope: "JP", test: (it, txt) => /돈키호테|면세|쇼핑|약국|드러그/.test(txt),
    title: "면세(Tax Free)·쿠폰", low: 0.08, high: 0.1,
    tip: "5,000엔 이상이면 면세. 여권 지참, 돈키호테는 쿠폰 앱을 같이 보여 주세요.", where: "매장 면세 카운터" },
  { id: "ov-card", scope: "overseas", test: (it, txt) => (Number(it.costTotal) || 0) >= 30000,
    title: "해외결제 카드 수수료·캐시백", low: 0.01, high: 0.05,
    tip: "해외 결제 수수료 면제 카드·트래블로그 같은 환전 카드로 결제하면 1~2% 수수료와 환율 우대를 같이 챙길 수 있어요.", where: "카드사" },
  { id: "membership", scope: "any", test: (it, txt) => /카페|커피|베이커리|디저트/.test(txt),
    title: "카페 멤버십·앱 쿠폰", low: 0.05, high: 0.2,
    tip: "브랜드 앱 적립·첫 방문 쿠폰, 텀블러 할인 확인.", where: "브랜드 앱" }
];

export let benefitFindings = [];
export let benefitSyncInfo = null;

// 최신 state.days · state.bookings · state.meta를 다시 읽어 혜택을 스캔
export function scanTripBenefits() {
    const cc = (tripCountryCodes()[0] || "KR");
    const overseas = state.meta?.tripType === "overseas";
    const out = [];
    (state.days || []).forEach(day => (day.items || []).forEach(it => {
      const txt = `${it.place || ""} ${it.moveMode || ""} ${(it.badges || []).join(" ")} ${it.memo || ""}`;
      BENEFIT_RULES.forEach(rule => {
        if (rule.scope === "KR" && cc !== "KR") return;
        if (rule.scope === "AU" && cc !== "AU") return;
        if (rule.scope === "JP" && cc !== "JP") return;
        if (rule.scope === "overseas" && !overseas) return;
        let hit = false;
        try { hit = rule.test(it, txt); } catch (e) { hit = false; }
        if (!hit) return;
        const base = rule.id === "transit" ? (Number(it.moveCost) || 0) : (Number(it.costTotal) || 0);
        if (!base) return;
        const low = Math.round(base * rule.low), high = Math.round(base * rule.high);
        out.push({
          key: `${rule.id}|${day.day}|${it.id}`,
          ruleId: rule.id, day: day.day, dayLabel: day.label || `${day.day}일차`,
          itemId: it.id, place: it.place || "",
          title: rule.title, tip: rule.tip, where: rule.where,
          low, high,
          saveText: low > 0 ? `${fmt(low)}~${fmt(high)}` : "환승·정액 할인",
          applied: Boolean(it.benefitApplied)
        });
      });
    }));

    // 예약 내역(state.bookings) — 이미 잡아 둔 숙소·교통편 결제 금액 기준
    const bookingList = (state.bookings || []).filter(Boolean);
    bookingList.forEach(b => {
      const price = Number(b.price) || 0;
      if (price < 10000) return;
      const nm = String(b.name || b.mode || "예약").trim();
      const hay = `${b.mode || ""} ${nm}`;
      const ruleId = b.type === "hotel" ? "hotel"
        : (/KTX|SRT|코레일|ITX|무궁화|새마을/.test(hay) ? "ktx" : "");
      if (!ruleId) return;
      const rule = BENEFIT_RULES.find(r => r.id === ruleId);
      if (!rule) return;
      if (rule.scope === "KR" && cc !== "KR") return;
      const low = Math.round(price * rule.low), high = Math.round(price * rule.high);
      if (!low && !high) return;
      // 일정 항목에서 이미 같은 혜택을 찾았으면 예약 내역 카드는 건너뛴다
      const dup = out.some(f => !f.fromBooking && f.ruleId === rule.id && f.place &&
        (f.place.includes(nm) || nm.includes(f.place)));
      if (dup) return;
      out.push({
        key: `${rule.id}|booking|${b.id}`,
        ruleId: rule.id, day: null,
        dayLabel: b.type === "hotel" ? "예약 · 숙소" : "예약 · 교통",
        itemId: null, bookingId: b.id, place: nm,
        title: rule.title, tip: rule.tip, where: rule.where,
        low, high, saveText: `${fmt(low)}~${fmt(high)}`,
        applied: false, fromBooking: true
      });
    });
    out.sort((a, b) => (Number(a.applied) - Number(b.applied)) || (b.high - a.high));
    return { cc, overseas, findings: out, dayCount: (state.days || []).length, bookingCount: bookingList.length };
}

export function applyBenefitScan(res) {
  benefitFindings = res.findings;
  benefitSyncInfo = { at: new Date().toISOString(), days: res.dayCount, bookings: res.bookingCount };
}

export function checkTripBenefits() {
  return runSoftButton("btn-benefit-check", "확인 중...", async () => {
    const res = scanTripBenefits();
    applyBenefitScan(res);
    renderBenefitModal(res.cc, res.overseas);
  });
}

// 모달 안 🔄 일정 동기화 — 지금 일정·예약으로 다시 스캔하고 상태 줄에 시각·건수 표시
export async function syncBenefitCheck() {
  const btn = document.getElementById("benefit-sync-btn");
  if (btn && btn.disabled) return;
  const def = (btn && btn.dataset.defaultLabel) || "🔄 일정 동기화";
  if (btn) { btn.disabled = true; btn.textContent = "⏳ 동기화 중"; }
  try {
    const res = scanTripBenefits();
    applyBenefitScan(res);
    renderBenefitModal(res.cc, res.overseas);
    flashSyncBox("benefit-modal-list");
  } catch (e) {
    console.error("benefit sync", e);
    alert("혜택 동기화 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = def; }
  }
}

/* 🔍 실시간 혜택 조회 — 정적 앱에서 카드사·제휴사 API를 직접 부를 수 없어
   네이버 검색으로 최신 할인·프로모션 페이지를 새 창에 띄운다 */
export function openExternalTab(url) {
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function naverSearchUrl(q) {
  return "https://search.naver.com/search.naver?query=" + encodeURIComponent(q);
}

export function benefitDestLabel() {
  const meta = state.meta || {};
  const raw = String(meta.destination || meta.title || "").split("(")[0].trim();
  if (raw) return raw;
  return meta.tripType === "overseas" ? String(meta.country || "여행지") : "국내 여행지";
}

export function openBenefitLiveTop() {
  const dest = benefitDestLabel();
  const overseas = state.meta?.tripType === "overseas";
  const q = overseas ? `${dest} 여행 할인 쿠폰 프로모션` : `${dest} 할인 혜택 프로모션`;
  openExternalTab(naverSearchUrl(q));
}

export function benefitLiveQuery(f) {
  const dest = benefitDestLabel();
  const near = String(f.place || "").trim() || dest;
  switch (f.ruleId) {
    case "ktx": return "코레일 KTX 할인 혜택 프로모션";
    case "blueline": return "블루라인파크 해변열차 스카이캡슐 할인 예매";
    case "hotel": return /호텔|숙소|리조트|펜션/.test(near) ? `${near} 할인 프로모션` : `${near} 호텔 할인 프로모션`;
    case "dining": return `${near} 할인 혜택 프로모션`;
    case "transit": return `${dest} 대중교통 교통카드 할인`;
    case "pass": return `${near} 관광 패스 할인`;
    case "au-opal": return "Opal card 주말 할인 요금 상한";
    case "au-opera": return `${near} 할인 티켓`;
    case "jp-pass": return "JR 패스 할인 프로모션";
    case "jp-taxfree": return "일본 면세 쿠폰";
    case "ov-card": return "해외결제 카드 캐시백 혜택";
    case "membership": return `${near} 멤버십 앱 쿠폰`;
    default: return `${near} 할인 혜택 프로모션`;
  }
}

export function openBenefitLiveIdx(i) {
  const f = benefitFindings[i];
  if (!f) return openBenefitLiveTop();
  openExternalTab(naverSearchUrl(benefitLiveQuery(f)));
}

export function renderBenefitModal(cc, overseas) {
  const sum = document.getElementById("benefit-modal-summary");
  const list = document.getElementById("benefit-modal-list");
  if (!list) return;
  const totalLow = benefitFindings.filter(f => !f.applied).reduce((s, f) => s + f.low, 0);
  const totalHigh = benefitFindings.filter(f => !f.applied).reduce((s, f) => s + f.high, 0);
  const syncLine = benefitSyncInfo
    ? `<br><span class="vc-sync-line">🔄 일정 동기화 ${appSyncStamp(benefitSyncInfo.at)} · 혜택 ${benefitFindings.length}건 · 일정 ${benefitSyncInfo.days}일·예약 ${benefitSyncInfo.bookings}건 기준</span>`
    : "";
  if (sum) {
    sum.innerHTML = benefitFindings.length
      ? `일정·예약 ${benefitFindings.length}건에서 혜택을 찾았어요 · 예상 절감 ${fmt(totalLow)}~${fmt(totalHigh)}<br>` +
        `<span style="font-size:10.5px;">${overseas ? `해외(${escapeAttr(cc)})` : "국내"} 기준 · 카드·멤버십 조건에 따라 실제 금액은 달라요</span>` + syncLine
      : `할인 대상이 없어요. 일정에 교통·숙소·식비·관광 항목이 있는지 확인해 주세요.` + syncLine;
  }
  list.innerHTML = benefitFindings.length ? benefitFindings.map((f, i) => `
        <div class="vc-item">
          <div class="vc-head"><div class="vc-title">🎁 ${escapeAttr(f.title)}</div></div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;">
            <span class="tag blue">${escapeAttr(f.dayLabel)}</span>
            <span class="tag">${escapeAttr(f.place)}</span>
            <span class="tag" style="font-weight:800;">예상 절감 ${f.saveText}</span>
          </div>
          <div class="vc-tip">💡 ${escapeAttr(f.tip)}</div>
          <div class="vc-actions">
            ${f.fromBooking
          ? `<span class="tag" style="flex:1 1 100%;justify-content:center;display:inline-flex;align-items:center;font-weight:800;">📋 예약 내역 기준</span>`
          : (f.applied
            ? `<button class="btn btn-soft" disabled style="opacity:.7;">✅ 반영됨</button>`
            : `<button class="btn btn-primary" onclick="applyBenefitIdx(${i})">🎁 일정·경비에 혜택 반영</button>`)}
            <button class="btn btn-soft vc-live-btn" onclick="openBenefitLiveIdx(${i})" title="이 항목의 최신 할인·프로모션을 새 창에서 검색해요">🔍 실시간 혜택 조회</button>
          </div>
        </div>
      `).join("") : `<div class="vc-empty">반영할 혜택이 없어요.</div>`;
  document.getElementById("benefit-modal").classList.add("open");
}

export function closeBenefitModal() {
  const el = document.getElementById("benefit-modal");
  if (el) el.classList.remove("open");
}

export function applyBenefitTo(f) {
  if (!f || !f.itemId) return false;
  const day = state.days.find(d => d.day === f.day);
  const it = day && (day.items || []).find(x => x.id === f.itemId);
  if (!it) return false;
  if (it.benefitApplied) return false;
  it.badges = it.badges || [];
  if (!it.badges.includes("🎁 할인 가능")) it.badges.push("🎁 할인 가능");
  const shortTip = (String(f.tip || "").split(". ")[0] || f.tip || "").slice(0, 64);
  const note = `🎁 ${f.title} (예상 절감 ${f.saveText}) — ${shortTip}`;
  it.memo = String(it.memo || "");
  if (!it.memo.includes(f.title)) it.memo = (it.memo ? it.memo + " · " : "") + note;
  it.benefitApplied = { title: f.title, saveText: f.saveText, where: f.where, at: new Date().toISOString() };
  return true;
}

export function applyBenefitIdx(i) {
  if (!canEdit()) return alert("읽기 전용 권한이라 일정을 수정할 수 없어요.");
  const f = benefitFindings[i];
  if (!f) return;
  if (!applyBenefitTo(f)) return alert("이미 반영됐거나 해당 일정 항목을 찾지 못했어요.");
  f.applied = true;
  saveState();
  renderBenefitModal((tripCountryCodes()[0] || "KR"), state.meta?.tripType === "overseas");
}

export function applyAllBenefits() {
  if (!canEdit()) return alert("읽기 전용 권한이라 일정을 수정할 수 없어요.");
  const pending = benefitFindings.filter(f => !f.applied && !f.fromBooking);
  if (!pending.length) return alert("이미 모든 혜택이 반영돼 있어요.");
  let n = 0;
  pending.forEach(f => { if (applyBenefitTo(f)) { f.applied = true; n++; } });
  if (!n) return alert("이미 모든 혜택이 반영돼 있어요.");
  saveState();
  renderBenefitModal((tripCountryCodes()[0] || "KR"), state.meta?.tripType === "overseas");
  alert(`🎁 ${n}개 항목에 혜택 배지와 팁을 일정에 반영했어요.\n경비 탭 금액은 그대로 두고 '할인 가능' 메모만 남겼어요.`);
}