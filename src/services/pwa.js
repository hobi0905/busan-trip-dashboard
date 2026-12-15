// @module src/services/pwa.js
// PWA — Service Worker 등록과 새 버전 안내
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

export const PWA_SW_PATH = "./sw.js";
export const PWA_SW_SCOPE = "./";

let swRegistration = null;
let updateBannerShown = false;
let reloadingForUpdate = false;

// Service Worker를 쓸 수 있는 환경인지 (https 또는 localhost, 그리고 브라우저 지원)
export function canUseServiceWorker() {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return false;
    if (typeof window === "undefined" || !window.isSecureContext) return false;
    const proto = String(location.protocol || "");
    return proto === "https:" || proto === "http:";
  } catch (e) {
    return false;
  }
}

/* 🔔 새 버전 안내 — 화면 아래에 작게 뜨고, 누르면 새로고침 */
export function showUpdateBanner(worker) {
  if (updateBannerShown && document.getElementById("pwa-update-bar")) return;
  if (!document.body) return;
  updateBannerShown = true;
  const bar = document.createElement("div");
  bar.id = "pwa-update-bar";
  bar.style.cssText = [
    "position:fixed", "left:50%", "transform:translateX(-50%)", "bottom:calc(72px + env(safe-area-inset-bottom, 0px))",
    "z-index:4200", "display:flex", "align-items:center", "gap:8px",
    "padding:9px 12px", "border-radius:14px", "max-width:calc(100vw - 24px)",
    "background:var(--surface,#fffdf9)", "border:1px solid var(--ocean-border,#ebc9b8)",
    "box-shadow:0 10px 26px -14px rgba(74,48,28,.55)", "font-size:12px", "font-weight:700",
    "color:var(--text,#261e18)", "font-family:inherit"
  ].join(";");
  bar.innerHTML = '<span>✨ 새 버전이 준비됐어요</span>';
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "새로고침";
  btn.style.cssText = [
    "border:0", "border-radius:10px", "padding:6px 10px", "cursor:pointer",
    "background:var(--ocean,#c85a32)", "color:#fff", "font-size:11.5px", "font-weight:800", "font-family:inherit"
  ].join(";");
  btn.addEventListener("click", () => applyUpdate(worker));
  bar.appendChild(btn);
  document.body.appendChild(bar);
}

export function hideUpdateBanner() {
  const bar = document.getElementById("pwa-update-bar");
  if (bar) bar.remove();
  updateBannerShown = false;
}

export function applyUpdate(worker) {
  if (reloadingForUpdate) return;
  const target = worker || (swRegistration && swRegistration.waiting);
  if (!target || typeof target.postMessage !== "function") {
    // 워커가 없으면 그냥 새로고침
    reloadingForUpdate = true;
    location.reload();
    return;
  }
  try {
    target.postMessage({ type: "SKIP_WAITING" });
  } catch (e) {
    location.reload();
  }
}

/* 🚀 등록 — 앱이 다 뜬 뒤(window load)에 조용히 등록한다 */
export function registerServiceWorker() {
  if (!canUseServiceWorker()) return Promise.resolve(null);
  const start = () => {
    navigator.serviceWorker
      .register(PWA_SW_PATH, { scope: PWA_SW_SCOPE, updateViaCache: "none" })
      .then((reg) => {
        swRegistration = reg;
        // 이미 새 워커가 대기 중이면 안내
        if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) showUpdateBanner(worker);
          });
        });
        return reg;
      })
      .then((reg) => {
        // 앱으로 돌아올 때마다 업데이트를 확인해 둔다(설치된 PWA가 오래된 화면에 갇히지 않게)
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState !== "visible" || !reg) return;
          try { reg.update(); } catch (e) {}
        });
        return reg;
      })
      .catch((e) => {
        console.warn("service worker register", e);
        return null;
      });
  };
  if (document.readyState === "complete") return start();
  return new Promise((resolve) => {
    window.addEventListener("load", () => resolve(start()), { once: true });
  });
}

// 새 워커가 페이지를 넘겨받으면 한 번만 새로고침해 최신 화면으로
export function watchServiceWorkerUpdate() {
  if (!canUseServiceWorker()) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloadingForUpdate) return;
    if (!updateBannerShown) return;     // 우리가 누른 업데이트일 때만 새로고침
    reloadingForUpdate = true;
    hideUpdateBanner();
    location.reload();
  });
}

export function getServiceWorkerRegistration() {
  return swRegistration;
}
