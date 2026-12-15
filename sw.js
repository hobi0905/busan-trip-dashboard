/* =========================================================================
   완벽한 여행을 위한 — Service Worker (PWA 오프라인 · 업데이트)
   -------------------------------------------------------------------------
   · HTML(문서)은 Network-First: 새로 배포한 화면이 캐시에 갇히지 않는다.
   · 같은 사이트의 JS·CSS도 Network-First(짧은 타임아웃) + 캐시 폴백:
     인터넷이 없을 때도 열리고, 새 버전이 있으면 다음 접속에 바로 반영된다.
   · 이미지·폰트·매니페스트는 Cache-First(뒤에서 조용히 갱신).
   · Supabase(인증·DB) · 카카오 API 요청은 절대 캐시하지 않는다(항상 네트워크).
   · 캐시 이름에 버전이 들어 있어, 새 sw.js를 올리면 예전 캐시는 activate에서 지운다.
     → sw.js를 고칠 때는 CACHE_VERSION 을 반드시 함께 올린다.
   ========================================================================= */

const CACHE_VERSION = "v1"; // 배포마다 올린다 (예: v1 → v2)
const CACHE_PREFIX = "perfect-trip-";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;

// 첫 설치 때 미리 담아 두는 앱 껍데기(오프라인 첫 화면용)
const PRECACHE_PATHS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png",
  "./icons/apple-touch-icon-180.png",
  "./icons/favicon.svg",
  "./styles/base.css",
  "./styles/layout.css",
  "./styles/map-and-modals.css",
  "./styles/journal.css"
];

// 캐시하면 안 되는(항상 네트워크로 보내야 하는) API 호스트
const NETWORK_ONLY_HOSTS = [
  "supabase.co",
  "supabase.in",
  "dapi.kakao.com",
  "dapi.kakao.co.kr"
];

const NETWORK_FIRST_TIMEOUT_MS = 3500;

function isNetworkOnly(url) {
  return NETWORK_ONLY_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith("." + host));
}

function scopedUrl(path) {
  return new URL(path, self.registration.scope).href;
}

/* ---------- 설치: 앱 껍데기 미리 담기 ---------- */
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(
        PRECACHE_PATHS.map(async (path) => {
          try {
            // cache: "reload" 로 HTTP 캐시가 아닌 최신 파일을 담는다
            const res = await fetch(scopedUrl(path), { cache: "reload", credentials: "same-origin" });
            if (res && (res.ok || res.type === "opaque")) await cache.put(scopedUrl(path), res);
          } catch (e) {
            /* 하나 실패해도 설치는 계속 — 나중에 런타임 캐시가 채운다 */
          }
        })
      );
    })()
  );
});

/* ---------- 활성화: 예전 버전 캐시 정리 ---------- */
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      // 새 워커가 바로 페이지를 맡는다(다음 내비게이션부터 적용)
      await self.clients.claim();
    })()
  );
});

/* ---------- 페이지에서 보내는 메시지 ---------- */
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") self.skipWaiting();
  if (data.type === "GET_VERSION" && event.source) {
    event.source.postMessage({ type: "CACHE_VERSION", version: CACHE_VERSION });
  }
});

/* ---------- 전략 ---------- */
async function putInCache(request, response) {
  try {
    if (!response || !(response.ok || response.type === "opaque")) return;
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  } catch (e) {
    /* 저장 실패는 무시 */
  }
}

// 네트워크 먼저, 실패(또는 타임아웃)하면 캐시
async function networkFirst(request, { timeoutMs = NETWORK_FIRST_TIMEOUT_MS, fallbackUrl } = {}) {
  const cache = await caches.open(CACHE_NAME);
  const fromNetwork = (async () => {
    const res = await fetch(request);
    if (res && res.ok) putInCache(request, res);
    return res;
  })();
  try {
    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("network-timeout")), timeoutMs)
    );
    return await Promise.race([fromNetwork, timeout]);
  } catch (e) {
    const cached = await cache.match(request, { ignoreSearch: request.mode === "navigate" });
    if (cached) return cached;
    if (fallbackUrl) {
      const fallback = await cache.match(scopedUrl(fallbackUrl));
      if (fallback) return fallback;
    }
    return fromNetwork; // 늦게라도 네트워크 응답을 그대로 전달
  }
}

// 캐시 먼저(즉시), 뒤에서 조용히 최신으로 갱신
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: false });
  if (cached) {
    fetch(request)
      .then((res) => putInCache(request, res))
      .catch(() => {});
    return cached;
  }
  const res = await fetch(request);
  putInCache(request, res);
  return res;
}

/* ---------- 요청 가로채기 ---------- */
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // 인증·지도·장소 API는 캐시하지 않는다 (로그인 세션·실시간 데이터가 꼬이지 않게)
  if (isNetworkOnly(url)) return;

  // 문서(HTML) — 네트워크 우선, 오프라인이면 저장된 첫 화면
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, { timeoutMs: 4000, fallbackUrl: "./index.html" }));
    return;
  }

  const sameOrigin = url.origin === self.location.origin;

  // 같은 사이트의 스크립트·스타일 — 네트워크 우선(새 코드가 바로 반영) + 캐시 폴백
  if (sameOrigin && /\.(?:js|css)$/.test(url.pathname)) {
    event.respondWith(networkFirst(request, { timeoutMs: 2500 }));
    return;
  }

  // 같은 사이트의 이미지·폰트·매니페스트·JSON — 캐시 우선
  if (sameOrigin) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // 바깥 CDN의 스크립트·스타일·폰트(SDK·Pretendard·Noto Serif 등)만 캐시 우선
  if (/\.(?:js|css|woff2?|ttf|otf)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // 그 밖의 바깥 요청(지도 타일·이미지 등)은 브라우저에 그대로 맡긴다
});
