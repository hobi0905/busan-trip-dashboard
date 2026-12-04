// @module src/ui/phrasebook.js
// 회화 탭
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { PHRASEBOOKS, PHRASE_LANGS_BY_COUNTRY } from "../config/presets.js";



export let phraseLang = "";

export function phraseLangsForTrip() {
  const countryName = String(state.meta?.country || "").trim();
  const isAbroad = state.meta?.tripType === "overseas" || (countryName && !/^(대한민국|한국|KR|KOREA)$/i.test(countryName));
  if (!isAbroad) return [];
  const cc = String(state.meta?.countryCode || "").toUpperCase();
  const byCode = {
    AU: ["EN"], US: ["EN"], GB: ["EN"], CA: ["EN"], NZ: ["EN"], SG: ["EN"],
    JP: ["JP"], TH: ["TH"], VN: ["VN"], TW: ["TW"], CN: ["CN"], HK: ["CN"],
    PH: ["PH"], ID: ["ID"], MY: ["MY"], FR: ["FR"], IT: ["IT"], ES: ["ES"], DE: ["DE"]
  };
  if (byCode[cc]) return byCode[cc];
  const name = String(state.meta?.country || "");
  if (!name) return ["EN"];
  const hit = Object.keys(PHRASE_LANGS_BY_COUNTRY).find(k => {
    const base = k.replace(" (솅겐)", "");
    return name.includes(base) || base.includes(name);
  });
  return hit ? PHRASE_LANGS_BY_COUNTRY[hit] : ["EN"];
}

export function setPhraseLang(code) {
  phraseLang = code;
  renderPhrasebook();
}

export function renderPhrasebook() {
  const box = document.getElementById("chk-phrasebook-box");
  if (!box) return;
  const langs = phraseLangsForTrip();
  if (!langs.length) { box.innerHTML = ""; return; }
  if (!langs.includes(phraseLang)) phraseLang = langs[0];
  const data = PHRASEBOOKS[phraseLang] || PHRASEBOOKS.EN;
  const chips = langs.length > 1
    ? `<div class="phr-lang-row">${langs.map(code => {
        const d = PHRASEBOOKS[code];
        return `<button type="button" class="phr-lang-chip ${code === phraseLang ? "active" : ""}" onclick="setPhraseLang('${code}')">${d ? d.flag + " " + d.label : code}</button>`;
      }).join("")}</div>`
    : "";
  const groups = [];
  (data.phrases || []).forEach(ph => {
    let g = groups.find(x => x.cat === ph[0]);
    if (!g) { g = { cat: ph[0], items: [] }; groups.push(g); }
    g.items.push(ph);
  });
  const body = groups.map(g => `
        <div style="margin-bottom:9px;">
          <div class="phr-group-cat">${g.cat}</div>
          ${g.items.map(ph => `
            <div class="phr-row">
              <div class="phr-body">
                <div class="phr-local">${ph[1]}</div>
                <div class="phr-pron">${ph[2]}</div>
                <div class="phr-ko">${ph[3]}</div>
              </div>
            </div>`).join("")}
        </div>`).join("");
  box.innerHTML = `
        <div class="card" style="border-color:#bae6fd;">
          <div style="display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:800;color:var(--ocean-dark);">
            <span style="font-size:17px;">🗣️</span> 나라별 기본회화 & 현지 필수 표현
          </div>
          <div style="font-size:11.5px;color:var(--muted);margin-top:3px;line-height:1.5;">입국·필수 체크는 위 카드에서, 현지에서 바로 쓸 말은 여기서 확인하세요. 현지어를 눌러 복사해도 돼요.</div>
          <div style="margin-top:8px;">${chips}${body}</div>
          <div style="font-size:11px;color:#475569;background:var(--ocean-soft);border-radius:8px;padding:7px 9px;line-height:1.5;margin-top:6px;">💡 ${data.flag || ""} ${data.note || ""}</div>
          <div style="font-size:10.5px;color:var(--muted);margin-top:5px;">발음은 한국어 표기라 실제 발음과 조금 달라요. 어려우면 화면을 그대로 보여 주는 게 가장 정확해요.</div>
        </div>`;
  box.querySelectorAll(".phr-local").forEach(el => {
    el.style.cursor = "pointer";
    el.title = "눌러서 복사";
    el.addEventListener("click", () => {
      const txt = el.textContent || "";
      navigator.clipboard?.writeText(txt).then(() => {
        el.style.background = "#dcfce7";
        setTimeout(() => { el.style.background = ""; }, 700);
      }).catch(() => {});
    });
  });
}