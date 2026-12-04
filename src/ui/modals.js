// @module src/ui/modals.js
// 공용 모달(안내·확인)과 토스트
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.



/* =====================================================================
   📋 일정 복사 — 같은 곳을 하루에 두 번 들를 때 (예: 아침에 들고 저녁에 또)
   · 원본 바로 아래에 새 id 로 똑같이 복제하고, 편집 모드를 연 채로 그 자리를 보여 준다
   · 순서(1·2·3…)는 배열 순서라 복사본은 자연스럽게 원본 다음 번호가 된다
   ===================================================================== */
export function showAppToast(message) {
  let el = document.getElementById("app-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "app-toast";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(showAppToast._t);
  showAppToast._t = setTimeout(() => { el.classList.remove("show"); }, 3400);
}

/* 지도 아래 3버튼 설명 */
export function openActionHelp() {
  document.getElementById("action-help-modal").classList.add("open");
}
export function closeActionHelp() {
  document.getElementById("action-help-modal").classList.remove("open");
}

/* =====================================================================
   삭제·나가기·탈퇴 전 마지막 경고 확인 모달
   ===================================================================== */
export let dangerConfirmResolver = null;

export function askDangerConfirm(opts = {}) {
  return new Promise((resolve) => {
    const wasOpen = dangerConfirmResolver;
    if (wasOpen) wasOpen(false); // 이전 대기는 취소 처리
    dangerConfirmResolver = resolve;
    document.getElementById("danger-confirm-title").textContent = opts.title || "정말 진행할까요?";
    document.getElementById("danger-confirm-desc").innerHTML = opts.desc || "";
    const keep = document.getElementById("danger-confirm-keep");
    keep.innerHTML = opts.detail || "";
    keep.style.display = opts.detail ? "block" : "none";
    const ok = document.getElementById("danger-confirm-ok");
    ok.textContent = opts.confirmLabel || "확인";
    ok.disabled = true; // 여는 데 쓴 손가락이 바로 눌리지 않도록 잠깐 잠근다
    document.getElementById("danger-confirm-modal").classList.add("open");
    setTimeout(() => { if (dangerConfirmResolver === resolve) ok.disabled = false; }, 700);
  });
}

export function closeDangerConfirm(ok) {
  const modal = document.getElementById("danger-confirm-modal");
  if (modal) modal.classList.remove("open");
  const r = dangerConfirmResolver;
  dangerConfirmResolver = null;
  if (r) r(Boolean(ok));
}