// @module src/ui/header.js
// 
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { canEdit, getSyncedExpenses, isHost } from "../state/store.js";
import { fmt } from "../utils/format.js";
import { renderTravelTimeBadge, syncTimelineFootButtons } from "./timeline.js";
import { refreshHomeHeader } from "./home.js";
import { syncPcSidebar, updatePcMetrics } from "./viewMode.js";



export function renderHeader() {
  const m = state.meta;
  if (document.body.classList.contains("unlocked") && !isNewFlow) {
    document.title = `${m.title} · 완벽한 여행을 위한`;
  } else {
    document.title = "완벽한 여행을 위한";
  }
  document.getElementById("hdr-title").textContent = m.title;
  const kickerEl = document.getElementById("hdr-kicker");
  if (kickerEl) {
    const dest = String(m.destination || m.title || "여행").split(/[(\s·>]/)[0] || "여행";
    kickerEl.textContent = `${dest} · TRAVEL JOURNAL`;
  }
  document.getElementById("hdr-sub").textContent = `${m.startDate} ~ ${m.endDate} · 성인 ${m.travelers}명`;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(m.startDate + "T00:00:00");
  const diff = Math.ceil((start - today) / 86400000);
  document.getElementById("hdr-dday").textContent = diff > 0 ? `D-${diff}` : diff === 0 ? "D-Day" : `D+${Math.abs(diff)}`;

  // ⏱️ 총 이동은 여행 전체가 아니라 지금 보고 있는 일차 하루치
  renderTravelTimeBadge();

  const synced = getSyncedExpenses();
  // 🎫 대중교통 요금은 기본으로 빼 두고, 경비 탭에서 켠 항목만 총액에 넣는다
  const totalExp = synced.reduce((s, e) => s + (e.included ? (Number(e.amount) || 0) : 0), 0);
  const n = Math.max(1, Number(m.travelers) || 2);
  // 결제 여부 진행률도 실제로 결제하는 항목만 센다 (교통카드로 타는 요금은 빼고)
  const paying = synced.filter(e => e.included);
  const doneCnt = paying.filter(e => e.status === "완료").length;
  document.getElementById("sum-total").textContent = fmt(totalExp);
  document.getElementById("sum-n").textContent = n;
  document.getElementById("sum-per").textContent = fmt(totalExp / n);
  // ✅ 예약 완료 — 체크 탭 안에서만 보이는 진행률
  const doneEl = document.getElementById("sum-done");
  if (doneEl) doneEl.textContent = `${doneCnt}/${paying.length}건`;
  const fill = document.getElementById("resv-bar-fill");
  if (fill) fill.style.width = `${paying.length ? Math.round((doneCnt / paying.length) * 100) : 0}%`;
  const resvNote = document.getElementById("resv-note");
  if (resvNote) {
    const remain = paying.length - doneCnt;
    resvNote.textContent = !paying.length
      ? "일정·경비에 잡힌 예약이 아직 없어요."
      : remain > 0 ? `아직 ${remain}건이 결제 예정이에요. 현장 결제·예약 완료를 상태 탭으로 바꾸면 바로 반영돼요.`
      : "모든 예약이 결제 완료됐어요! 🎉";
  }

  const pBtn = document.getElementById("hdr-profile-btn");
  if (pBtn) {
    pBtn.title = "마이페이지";
    const av = myProfile.avatar
      ? `<img class="avatar-sm" src="${myProfile.avatar}" />`
      : `<span class="avatar-sm">${(myProfile.nickname || "나").slice(0, 1)}</span>`;
    pBtn.innerHTML = `${av} <span>${myProfile.nickname || "프로필 설정"}</span>`;
  }
  const reqCount = isHost() ? (state.joinRequests || []).length : 0;
  const reqBadge = document.getElementById("hdr-req-badge");
  if (reqBadge) {
    reqBadge.style.display = reqCount > 0 ? "inline-block" : "none";
    reqBadge.textContent = reqCount;
  }
  const emBtn = document.getElementById("edit-mode-btn");
  if (emBtn) emBtn.style.display = canEdit() ? "inline-flex" : "none";
  try { syncTimelineFootButtons(); } catch (e) { console.warn(e); }
  try { refreshHomeHeader(); } catch (e) {}
  try { syncPcSidebar(); } catch (e) {}
  try { updatePcMetrics(); } catch (e) {}
}