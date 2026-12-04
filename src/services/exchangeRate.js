// @module src/services/exchangeRate.js
// 해외 환율 조회와 환산
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { FX_BY_COUNTRY, FX_FALLBACK, FX_META, FX_SPREAD } from "../config/constants.js";
import { getLocalKey } from "../state/store.js";
import { fmtStamp } from "../utils/format.js";


export let fxFetching = false;

export function fxCurrency() {
  if (state.meta?.tripType !== "overseas") return null;
  const c = String(state.meta?.country || "");
  if (FX_BY_COUNTRY[c]) return FX_BY_COUNTRY[c];
  const hit = Object.keys(FX_BY_COUNTRY).find(k => c && (c.includes(k.replace(" (솅겐)", "")) || k.includes(c)));
  return hit ? FX_BY_COUNTRY[hit] : null;
}

export function fxNumbers() {
  const code = fxCurrency();
  if (!code) return null;
  const fx = state.meta?.fx;
  const mid = (fx && fx.code === code && Number(fx.mid)) ? Number(fx.mid) : (FX_FALLBACK[code] || 1000);
  const meta = FX_META[code] || { sym: code, dec: 2 };
  return {
    code, mid,
    dec: meta.dec,
    sym: meta.sym,
    buy: mid * (1 + FX_SPREAD),
    sell: mid * (1 - FX_SPREAD),
    at: fx && fx.code === code ? fx.at : null,
    stale: !(fx && fx.code === code) || fx.source === "fallback"
  };
}

export async function refreshExchangeRate(force = false) {
  const code = fxCurrency();
  if (!code || fxFetching) return;
  const fx = state.meta?.fx;
  if (!force && fx && fx.code === code && Date.now() - new Date(fx.at).getTime() < 30 * 60 * 1000) return;
  fxFetching = true;
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/KRW");
    if (!r.ok) throw new Error("fx http " + r.status);
    const j = await r.json();
    const perKrw = j?.rates?.[code];
    if (typeof perKrw !== "number" || !perKrw) throw new Error("no rate for " + code);
    state.meta.fx = { code, perKrw, mid: 1 / perKrw, at: new Date().toISOString(), source: "open.er-api.com" };
  } catch (e) {
    console.warn("fx fetch", e);
    if (!state.meta.fx || state.meta.fx.code !== code) {
      state.meta.fx = { code, mid: FX_FALLBACK[code] || 1000, at: new Date().toISOString(), source: "fallback" };
    }
  } finally {
    fxFetching = false;
    renderExchangeRate();
    try { localStorage.setItem(getLocalKey(), JSON.stringify(state)); } catch {}
  }
}

export function renderExchangeRate() {
  const boxes = document.querySelectorAll("[data-fx-idx]");
  if (!boxes.length) return;
  const fx = fxNumbers();
  if (!fx) {
    boxes.forEach(b => { b.style.display = "none"; b.innerHTML = ""; });
    return;
  }
  const fmtKrw = (v) => v >= 100 ? Math.round(v).toLocaleString("ko-KR") : v >= 10 ? v.toFixed(2) : v.toFixed(4);
  const perUnit = fx.mid >= 1;
  const unitLabel = perUnit ? `1 ${fx.code}` : "₩1,000";
  const buyVal = perUnit ? `₩${fmtKrw(fx.buy)}` : `${fx.sym}${Math.round(1000 / fx.buy).toLocaleString("ko-KR")}`;
  const sellVal = perUnit ? `₩${fmtKrw(fx.sell)}` : `${fx.sym}${Math.round(1000 / fx.sell).toLocaleString("ko-KR")}`;
  const primary = perUnit
    ? `1 ${fx.code} = ₩${fmtKrw(fx.mid)}`
    : `₩1,000 = ${fx.sym}${Math.round(1000 / fx.buy).toLocaleString("ko-KR")}`;
  const stamp = fx.at ? fmtStamp(fx.at) : "불러오는 중";
  const srcLabel = fx.stale ? "저장된 기준환율 기반" : "실시간 기준환율 기반";
  boxes.forEach(box => {
    box.style.display = "block";
    const ix = box.getAttribute("data-fx-idx") || "0";
    box.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div style="font-size:13.5px;font-weight:800;">💱 실시간 환율 · ${fx.code}</div>
            <button class="btn btn-soft btn-sm" onclick="refreshExchangeRate(true)">🔄 새로고침</button>
          </div>
          <div class="fx-mid">${primary}</div>
          <div class="fx-sub">${srcLabel} · ${stamp} 조회</div>
          <div class="fx-two">
            <div class="fx-box"><div class="lb">살 때 (현찰) · ${unitLabel}</div><div class="vl">${buyVal}</div></div>
            <div class="fx-box"><div class="lb">팔 때 (현찰) · ${unitLabel}</div><div class="vl">${sellVal}</div></div>
          </div>
          <div class="fx-conv">
            <input type="number" inputmode="numeric" placeholder="₩ 원화" oninput="fxConvert(this, 'krw')" />
            <span class="fx-out fx-out-krw-${ix}">→ ${fx.sym}0</span>
          </div>
          <div class="fx-conv">
            <input type="number" inputmode="numeric" placeholder="${fx.code} 현지화폐" oninput="fxConvert(this, 'loc')" />
            <span class="fx-out fx-out-loc-${ix}">→ ₩0</span>
          </div>
          <div class="fx-sub" style="margin-top:7px;">실시간 기준환율(매매기준율)에 은행 현찰 스프레드 ±${(FX_SPREAD * 100).toFixed(2)}%를 반영한 <b>예상가</b>예요. 실제 은행·환전소 고시 환율과 다를 수 있어요.</div>
        `;
  });
  try { maybeRefreshExchangeRate(); } catch (e) {}
}

export function maybeRefreshExchangeRate() {
  const code = fxCurrency();
  if (!code) return;
  const fx = state.meta?.fx;
  if (fx && fx.code === code && Date.now() - new Date(fx.at).getTime() < 30 * 60 * 1000) return;
  refreshExchangeRate(true);
}

export function fxConvert(inp, dir) {
  const box = inp.closest("[data-fx-idx]");
  const fx = fxNumbers();
  if (!box || !fx) return;
  const ix = box.getAttribute("data-fx-idx") || "0";
  const v = Number(inp.value) || 0;
  const outKrw = box.querySelector(`.fx-out-krw-${ix}`);
  const outLoc = box.querySelector(`.fx-out-loc-${ix}`);
  if (dir === "krw") {
    if (outKrw) outKrw.textContent = `→ ${fx.sym}${(v / fx.buy).toLocaleString("ko-KR", { maximumFractionDigits: fx.dec })}`;
  } else if (outLoc) {
    outLoc.textContent = `→ ₩${Math.round(v * fx.sell).toLocaleString("ko-KR")}`;
  }
}