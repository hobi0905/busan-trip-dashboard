// @module src/ui/hotelCards.js
// 숙소·교통 예약 카드와 예약 모달
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { fmtMD, minToTime, parseMinDiff, stayMinutes, timeToMin } from "../utils/date.js";
import { canEdit, isHost, saveState } from "../state/store.js";
import { escapeAttr, fmt } from "../utils/format.js";
import { autoAlertForBooking, autoAlertNote } from "../domain/bookingAlerts.js";
import { mapSearchUrl } from "../services/mapLinks.js";
import { cleanPlaceName, looksLikeCoordText, placeAddressText, reverseAddressOf, stationLine, syncPlacesFromBookings } from "../services/places.js";
import { renderSavedPlaceChips } from "./placeAutocomplete.js";
import { isMemoItem } from "./memo.js";
import { bookingAutoOn, bookingSchedulePlanText, coordsOfItem, hotelCoordsForBooking, hotelRouteSync, hotelStayDates, onBookingScheduleToggle, persistHotelCoords, renderBookingScheduleCoordNote, resolveBookingHotelCoords } from "./hotelSchedule.js";



/* =====================================================================
   🏨 숙소 · 🚆 교통편 예약 내역 (state.bookings — 클라우드/로컬·동반인 동기화)
   ===================================================================== */
export function ensureBookings() {
  if (!Array.isArray(state.bookings)) state.bookings = [];
}

export function bookingProfiles() {
  const out = [];
  const hostId = state.meta?.hostId || "host";
  const hostNick = isHost() ? (myProfile.nickname || "나") : (state.meta?.hostNickname || "호스트");
  const hostAv = isHost() ? (myProfile.avatar || "") : (state.meta?.hostAvatar || "");
  out.push({ id: hostId, nickname: hostNick, avatar: hostAv, role: "host" });
  (state.members || []).forEach(m => {
    if (!m || !m.id) return;
    if (out.some(x => x.id === m.id)) return;
    out.push({ id: m.id, nickname: m.nickname || "동반인", avatar: m.avatar || "", role: m.role || "member" });
  });
  if (myProfile.id && !out.some(x => x.id === myProfile.id)) {
    out.push({ id: myProfile.id, nickname: myProfile.nickname || "나", avatar: myProfile.avatar || "", role: "me" });
  }
  return out;
}

export function bookingBookerHtml(b) {
  const bk = b.booker || {};
  const nm = bk.nickname || "예약자 미지정";
  const av = bk.avatar
    ? `<img src="${escapeAttr(bk.avatar)}" style="width:16px;height:16px;border-radius:50%;object-fit:cover;" />`
    : `<span style="width:16px;height:16px;border-radius:50%;background:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:9px;font-weight:800;">${escapeAttr(String(nm).slice(0, 1))}</span>`;
  return `<span class="bk-booker" title="예약자">${av}${escapeAttr(nm)}</span>`;
}

export function bookingPayBits(b) {
  const price = Number(b.price) || 0;
  if (b.payStatus === "paid") {
    return {
      cls: "paid", short: "✅ 결제 완료",
      detail: `${b.paidDate ? `${fmtMD(b.paidDate)} 결제` : "결제일 미기록"}${price ? ` · ${fmt(price)}` : ""}`
    };
  }
  const due = Number(b.dueAmount) || price;
  return {
    cls: "planned", short: "⏳ 결제 예정",
    detail: `${b.dueDate ? `${fmtMD(b.dueDate)}에 ` : "날짜 미정 · "}${due ? fmt(due) : "금액 미입력"} 결제 예정`
  };
}

export function bookingHotelHtml(b) {
  const pay = bookingPayBits(b);
  const inTxt = b.inDate ? `${fmtMD(b.inDate)}${b.inTime ? ` ${b.inTime}` : ""}` : "체크인 미입력";
  const outTxt = b.outDate ? `${fmtMD(b.outDate)}${b.outTime ? ` ${b.outTime}` : ""}` : "체크아웃 미입력";
  const nights = (b.inDate && b.outDate)
    ? Math.max(0, Math.round((new Date(b.outDate + "T00:00:00") - new Date(b.inDate + "T00:00:00")) / 86400000))
    : null;
  return `
        <div class="bk-card ${pay.cls}">
          <div class="bk-head">
            <div style="min-width:0;">
              <div class="bk-name">🏨 ${escapeAttr(b.name || "숙소 이름 미입력")}</div>
              <div class="bk-line">🛏 체크인 ${inTxt} → 체크아웃 ${outTxt}${nights ? ` · ${nights}박` : ""}</div>
              ${b.room ? `<div class="bk-line">🛌 ${escapeAttr(b.room)}</div>` : ""}
              ${b.schedule?.station?.name ? `<div class="bk-line">${escapeAttr(stationLine(b.schedule.station))}</div>` : ""}
            </div>
            <span class="bk-pay ${pay.cls}">${pay.short}</span>
          </div>
          <div class="bk-line" style="margin-top:5px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
            <span>💳 ${pay.detail}</span>
            ${bookingBookerHtml(b)}
            ${b.url ? `<a class="btn btn-soft btn-sm" style="text-decoration:none;padding:2px 8px;font-size:10.5px;" href="${escapeAttr(b.url)}" target="_blank" rel="noopener">예약 링크</a>` : ""}
          </div>
          ${b.memo ? `<div class="bk-line" style="margin-top:3px;">📝 ${escapeAttr(b.memo)}</div>` : ""}
          ${bookingAutoOn(b)
        ? `<div class="bk-line" style="margin-top:3px;color:var(--ocean-dark);font-weight:700;">📅 일정 자동 반영 · ${escapeAttr(bookingSchedulePlanText(b))}</div>`
        : `<div class="bk-line" style="margin-top:3px;color:var(--muted);">📅 일정 미등록 · 예약 내역에만 표시</div>`}
          ${canEdit() ? `<div style="display:flex;gap:6px;margin-top:7px;">
            <button class="btn btn-soft btn-sm" style="flex:1;" onclick="openBookingModal('${b.id}')">✏️ 수정</button>
            <button class="btn btn-danger btn-sm" onclick="deleteBooking('${b.id}')">삭제</button>
          </div>` : ""}
        </div>`;
}

export function bookingTransitHtml(b) {
  const pay = bookingPayBits(b);
  const depDateTxt = b.depDate ? fmtMD(b.depDate) : "";
  const arrDateTxt = b.arrDate ? fmtMD(b.arrDate) : "";
  const dep = [depDateTxt, b.depTime].filter(Boolean).join(" ");
  const arr = [arrDateTxt, b.arrTime].filter(Boolean).join(" ");
  let when = dep || "출발 미입력";
  if (arr && arr !== dep) when = `${when} → ${arr}`;
  const title = (b.name && b.mode && String(b.name).startsWith(b.mode))
    ? b.name
    : ([b.mode, b.name].filter(Boolean).join(" · ") || "교통편 이름 미입력");
  return `
        <div class="bk-card ${pay.cls}">
          <div class="bk-head">
            <div style="min-width:0;">
              <div class="bk-name">🚆 ${escapeAttr(title)}</div>
              <div class="bk-line">📍 ${escapeAttr(b.from || "출발지 미입력")} → ${escapeAttr(b.to || "도착지 미입력")}</div>
              <div class="bk-line">🕒 ${when}</div>
              ${b.seat ? `<div class="bk-line">💺 ${escapeAttr(b.seat)}</div>` : ""}
            </div>
            <span class="bk-pay ${pay.cls}">${pay.short}</span>
          </div>
          <div class="bk-line" style="margin-top:5px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
            <span>💳 ${pay.detail}</span>
            ${bookingBookerHtml(b)}
          </div>
          ${b.memo ? `<div class="bk-line" style="margin-top:3px;">📝 ${escapeAttr(b.memo)}</div>` : ""}
          ${canEdit() ? `<div style="display:flex;gap:6px;margin-top:7px;">
            <button class="btn btn-soft btn-sm" style="flex:1;" onclick="openBookingModal('${b.id}')">✏️ 수정</button>
            <button class="btn btn-danger btn-sm" onclick="deleteBooking('${b.id}')">삭제</button>
          </div>` : ""}
        </div>`;
}

export function renderBookings() {
  const box = document.getElementById("bookings-section");
  if (!box) return;
  ensureBookings();
  const hotels = state.bookings.filter(b => b.type === "hotel")
    .sort((a, b) => String(a.inDate || "").localeCompare(String(b.inDate || "")));
  const transits = state.bookings.filter(b => b.type === "transit")
    .sort((a, b) => String(`${a.depDate || ""} ${a.depTime || ""}`).localeCompare(String(`${b.depDate || ""} ${b.depTime || ""}`)));
  const paidList = state.bookings.filter(b => b.payStatus === "paid");
  const plannedList = state.bookings.filter(b => b.payStatus !== "paid");
  const paidSum = paidList.reduce((sum, b) => sum + (Number(b.price) || 0), 0);
  const plannedSum = plannedList.reduce((sum, b) => sum + (Number(b.dueAmount) || Number(b.price) || 0), 0);
  const nextDue = plannedList.filter(b => b.dueDate).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0];
  const total = state.bookings.length;
  const addBtns = canEdit() ? `
        <div class="row" style="margin:8px 0 0;">
          <button class="btn btn-soft btn-sm" style="flex:1;" onclick="openBookingModal(null,'hotel')">+ 🏨 숙소 추가</button>
          <button class="btn btn-soft btn-sm" style="flex:1;" onclick="openBookingModal(null,'transit')">+ 🚆 교통편 추가</button>
        </div>` : "";

  box.innerHTML = `
        <div class="card" id="bookings-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              <div style="font-size:14px;font-weight:800;">🏨 숙소 · 🚆 교통편 예약 내역</div>
              <div style="font-size:11px;color:var(--muted);margin-top:2px;">예약자·결제 상태까지 적어 두면 동반인과 한눈에 확인할 수 있어요.</div>
            </div>
            ${total ? `<span class="tag blue">${total}건</span>` : ""}
          </div>
          ${total ? `<div class="bk-sum">
            <span>✅ 결제 완료 ${paidList.length}건 · ${fmt(paidSum)}</span>
            <span>⏳ 결제 예정 ${plannedList.length}건 · ${fmt(plannedSum)}</span>
            ${nextDue ? `<span>📅 다음 결제 ${fmtMD(nextDue.dueDate)}</span>` : ""}
          </div>` : ""}

          <div class="bk-sub-title">🏨 호텔(숙소) 예약</div>
          ${hotels.length ? hotels.map(bookingHotelHtml).join("") : `<div class="bk-line" style="color:var(--muted);padding:2px 0 4px;">아직 등록된 숙소 예약이 없어요. 체크인·체크아웃 시간과 결제 상태를 남겨 두면 출발 전 확인이 쉬워요.</div>`}

          <div class="bk-sub-title">🚆 교통편 예약</div>
          ${transits.length ? transits.map(bookingTransitHtml).join("") : `<div class="bk-line" style="color:var(--muted);padding:2px 0 4px;">KTX·항공·버스 예약을 추가하면 좌석·결제 예정일까지 같이 볼 수 있어요.</div>`}
          ${addBtns}
        </div>`;
}

export let editingBookingId = null;

export function openBookingModal(id, type) {
  ensureBookings();
  if (!canEdit()) return alert("읽기 전용 권한이라 예약 내역을 수정할 수 없어요. 호스트에게 수정 권한을 요청해 주세요.");
  const b = id ? state.bookings.find(x => x.id === id) : null;
  const t = b ? b.type : (type === "transit" ? "transit" : "hotel");
  editingBookingId = b ? b.id : null;
  document.getElementById("bk-type").value = t;
  document.getElementById("booking-modal-title").textContent = `${t === "hotel" ? "🏨 숙소" : "🚆 교통편"} 예약 ${b ? "수정" : "추가"}`;
  const nameLabel = document.getElementById("bk-name-label");
  if (nameLabel) nameLabel.textContent = t === "hotel" ? "숙소 이름" : "예약 이름 (선택 · 비우면 편명 사용)";
  document.getElementById("bk-name").placeholder = t === "hotel"
    ? "예: OO 호텔"
    : "예: 서울역→강릉역 · 2인 연석";
  document.getElementById("bk-hotel-fields").style.display = t === "hotel" ? "block" : "none";
  document.getElementById("bk-transit-fields").style.display = t === "transit" ? "block" : "none";
  const hotelSearchWrap = document.getElementById("bk-hotel-search-wrap");
  if (hotelSearchWrap) hotelSearchWrap.style.display = t === "hotel" ? "block" : "none";
  const hotelSearchBox = document.getElementById("bk-hotel-search-results");
  if (hotelSearchBox) hotelSearchBox.innerHTML = "";
  const hotelSearchInput = document.getElementById("bk-hotel-search-q");
  if (hotelSearchInput) hotelSearchInput.value = b && b.type === "hotel" ? (b.name || "") : "";

  const tripStart = state.meta?.startDate || "";
  const tripEnd = state.meta?.endDate || tripStart;
  const dayDate = (state.days || []).find(d => d.day === currentDay)?.date || tripStart;
  let defaultDue = "";
  if (tripStart) {
    const dStart = new Date(tripStart + "T00:00:00");
    if (!isNaN(dStart)) {
      const dDue = new Date(dStart.getFullYear(), dStart.getMonth(), dStart.getDate() - 7);
      defaultDue = `${dDue.getFullYear()}-${String(dDue.getMonth() + 1).padStart(2, "0")}-${String(dDue.getDate()).padStart(2, "0")}`;
    }
  }

  document.getElementById("bk-name").value = b ? (b.name || "") : "";
  document.getElementById("bk-price").value = b && b.price ? String(b.price) : "";
  document.getElementById("bk-memo").value = b ? (b.memo || "") : "";
  document.getElementById("bk-pay").value = b ? (b.payStatus || "planned") : "planned";
  document.getElementById("bk-paid-date").value = b ? (b.paidDate || "") : "";
  document.getElementById("bk-due-date").value = b ? (b.dueDate || "") : defaultDue;
  document.getElementById("bk-due-amount").value = b && b.dueAmount ? String(b.dueAmount) : "";

  document.getElementById("bk-in-date").value = b ? (b.inDate || "") : tripStart;
  document.getElementById("bk-in-time").value = b ? (b.inTime || "") : "15:00";
  document.getElementById("bk-out-date").value = b ? (b.outDate || "") : tripEnd;
  document.getElementById("bk-out-time").value = b ? (b.outTime || "") : "11:00";
  document.getElementById("bk-hotel-room").value = b ? (b.room || "") : "";
  document.getElementById("bk-hotel-url").value = b ? (b.url || "") : "";

  // 📅 일정 자동 배치 옵션 — 저장된 값이 없으면 기본 ON
  const sch = (b && b.type === "hotel" && b.schedule) ? b.schedule : null;
  bkSchedCoords = (sch && typeof sch.lat === "number" && typeof sch.lng === "number")
    ? { lat: sch.lat, lng: sch.lng, source: sch.coordSource || "저장된 위치", address: String((b && b.addr) || sch.addr || "").trim() }
    : null;
  bkSchedStation = (sch && sch.station && sch.station.name) ? sch.station : null;
  bkStationLoading = false;
  const schedOnEl = document.getElementById("bk-sched-on");
  if (schedOnEl) schedOnEl.checked = b ? bookingAutoOn(b) : true;
  const schedPv = document.getElementById("bk-sched-preview");
  if (schedPv) schedPv.innerHTML = (b && bookingAutoOn(b)) ? `<div>📅 <b>${escapeAttr(bookingSchedulePlanText(b))}</b></div>` : "";
  onBookingScheduleToggle();

  document.getElementById("bk-mode").value = b && b.mode ? b.mode : "KTX";
  if (![...document.getElementById("bk-mode").options].some(o => o.value === document.getElementById("bk-mode").value)) {
    document.getElementById("bk-mode").value = "기타";
  }
  document.getElementById("bk-code").value = b ? (b.name || "") : "";
  document.getElementById("bk-from").value = b ? (b.from || "") : "";
  document.getElementById("bk-to").value = b ? (b.to || "") : "";
  document.getElementById("bk-dep-date").value = b ? (b.depDate || "") : dayDate;
  document.getElementById("bk-dep-time").value = b ? (b.depTime || "") : "";
  document.getElementById("bk-arr-date").value = b ? (b.arrDate || "") : (b ? "" : dayDate);
  document.getElementById("bk-arr-time").value = b ? (b.arrTime || "") : "";
  document.getElementById("bk-seat").value = b ? (b.seat || "") : "";

  const profs = bookingProfiles();
  const sel = document.getElementById("bk-booker");
  sel.innerHTML = profs.map(p => `<option value="${escapeAttr(p.id)}">${escapeAttr(p.nickname)}${p.role === "host" ? " (호스트)" : ""}</option>`).join("")
    + `<option value="__custom">✍️ 직접 입력</option>`;
  const curId = b?.booker?.custom ? "__custom" : (b?.booker?.id || profs[0]?.id || "__custom");
  sel.value = [...sel.options].some(o => o.value === curId) ? curId : "__custom";
  document.getElementById("bk-booker-name").value = b?.booker?.custom ? (b.booker.nickname || "") : "";
  onBookingBookerChange();
  onBookingPayChange();
  renderSavedPlaceChips("bk-saved-from");
  renderSavedPlaceChips("bk-saved-to");
  document.getElementById("booking-modal").classList.add("open");
  // 좌표만 알고 주소가 없는 예약 숙소는 도로명 주소를 찾아 화면에 채워 둔다
  if (bkSchedCoords && typeof bkSchedCoords.lat === "number" && !placeAddressText(bkSchedCoords)) {
    const la = bkSchedCoords.lat, ln = bkSchedCoords.lng;
    Promise.resolve().then(async () => {
      try {
        const addr = await reverseAddressOf(la, ln);
        if (!addr || !bkSchedCoords || bkSchedCoords.lat !== la) return;
        bkSchedCoords.address = addr;
        renderBookingScheduleCoordNote();
      } catch (e) {}
    });
  }
}

export function closeBookingModal() {
  document.getElementById("booking-modal").classList.remove("open");
  editingBookingId = null;
}
export function onBookingPayChange() {
  const paid = document.getElementById("bk-pay").value === "paid";
  document.getElementById("bk-paid-row").style.display = paid ? "flex" : "none";
  document.getElementById("bk-planned-row").style.display = paid ? "none" : "grid";
  if (!paid) {
    const price = document.getElementById("bk-price").value;
    const dueAmt = document.getElementById("bk-due-amount");
    if (!dueAmt.value && price) dueAmt.value = price;
  }
}

export function onBookingBookerChange() {
  const sel = document.getElementById("bk-booker");
  document.getElementById("bk-booker-name").style.display = sel.value === "__custom" ? "block" : "none";
}

export async function saveBooking() {
  if (!canEdit()) return alert("읽기 전용 권한이라 예약 내역을 저장할 수 없어요.");
  ensureBookings();
  const t = document.getElementById("bk-type").value === "transit" ? "transit" : "hotel";
  const name = document.getElementById("bk-name").value.trim();
  const price = Math.max(0, Number(document.getElementById("bk-price").value) || 0);
  const memo = document.getElementById("bk-memo").value.trim();
  const payStatus = document.getElementById("bk-pay").value === "paid" ? "paid" : "planned";
  const paidDate = document.getElementById("bk-paid-date").value;
  const dueDate = document.getElementById("bk-due-date").value;
  const dueAmount = Math.max(0, Number(document.getElementById("bk-due-amount").value) || 0);

  if (t === "transit" && !document.getElementById("bk-code").value.trim() && !name) {
    return alert("교통편 이름(편명·열차)을 입력해 주세요.");
  }
  if (t === "hotel" && !name) return alert("숙소 이름을 입력해 주세요.");

  const selVal = document.getElementById("bk-booker").value;
  let booker = null;
  if (selVal === "__custom") {
    const nm = document.getElementById("bk-booker-name").value.trim();
    if (!nm) return alert("예약자 이름을 입력해 주세요.");
    booker = { id: "custom", nickname: nm, avatar: "", custom: true };
  } else {
    const p = bookingProfiles().find(x => x.id === selVal);
    booker = p ? { id: p.id, nickname: p.nickname, avatar: p.avatar || "", custom: false } : null;
  }

  const existing = editingBookingId ? state.bookings.find(x => x.id === editingBookingId) : null;
  const rec = existing || { id: "bk-" + Date.now().toString(36), createdAt: new Date().toISOString() };
  rec.type = t;
  rec.price = price;
  rec.payStatus = payStatus;
  rec.paidDate = payStatus === "paid" ? paidDate : "";
  rec.dueDate = payStatus === "paid" ? "" : dueDate;
  rec.dueAmount = payStatus === "paid" ? 0 : (dueAmount || price);
  rec.booker = booker;
  rec.memo = memo;
  rec.updatedAt = new Date().toISOString();
  if (t === "hotel") {
    rec.name = name;
    rec.inDate = document.getElementById("bk-in-date").value;
    rec.inTime = document.getElementById("bk-in-time").value;
    rec.outDate = document.getElementById("bk-out-date").value;
    rec.outTime = document.getElementById("bk-out-time").value;
    rec.room = document.getElementById("bk-hotel-room").value.trim();
    rec.url = document.getElementById("bk-hotel-url").value.trim();
    delete rec.mode; delete rec.from; delete rec.to; delete rec.depDate; delete rec.depTime;
    delete rec.arrDate; delete rec.arrTime; delete rec.seat;
  } else {
    const code = document.getElementById("bk-code").value.trim();
    rec.mode = document.getElementById("bk-mode").value;
    rec.name = code || "교통편";
    rec.from = document.getElementById("bk-from").value.trim();
    rec.to = document.getElementById("bk-to").value.trim();
    rec.depDate = document.getElementById("bk-dep-date").value;
    rec.depTime = document.getElementById("bk-dep-time").value;
    rec.arrDate = document.getElementById("bk-arr-date").value;
    rec.arrTime = document.getElementById("bk-arr-time").value;
    rec.seat = document.getElementById("bk-seat").value.trim();
    delete rec.inDate; delete rec.inTime; delete rec.outDate; delete rec.outTime;
    delete rec.room; delete rec.url;
  }
  // 📅 숙소만: '일정에 숙소 동선 자동 반영'을 켰을 때만 매일 밤 복귀·아침 출발 카드를 자동 배치
  //    (켜지 않아도 찾은 좌표는 저장해서 지도 핀·숙소 카드에 바로 반영한다)
  if (t === "hotel") {
    const schedOn = Boolean(document.getElementById("bk-sched-on")?.checked);
    const hotelCoord = (bkSchedCoords && typeof bkSchedCoords.lat === "number")
      ? bkSchedCoords
      : (schedOn ? await resolveBookingHotelCoords(name)
        : (existing && typeof existing.lat === "number" ? { lat: existing.lat, lng: existing.lng, source: existing.coordSource || "" } : null));
    if (hotelCoord && typeof hotelCoord.lat === "number") {
      rec.lat = hotelCoord.lat;
      rec.lng = hotelCoord.lng;
      rec.coordSource = hotelCoord.source || "";
      const addrText = String(hotelCoord.address || "").trim();
      if (addrText && !looksLikeCoordText(addrText)) rec.addr = addrText;
      persistHotelCoords(name, hotelCoord);
    }
    if (schedOn) {
      const stay = hotelStayDates(rec);
      rec.schedule = {
        on: true, auto: true,
        lat: (hotelCoord && typeof hotelCoord.lat === "number") ? hotelCoord.lat : null,
        lng: (hotelCoord && typeof hotelCoord.lng === "number") ? hotelCoord.lng : null,
        coordSource: hotelCoord?.source || "",
        station: (bkSchedStation && bkSchedStation.name)
          ? { name: bkSchedStation.name, distM: Math.round(Number(bkSchedStation.distM) || 0), approx: Boolean(bkSchedStation.approx) }
          : (existing?.schedule?.station || null),
        plan: { nights: stay.nights, mornings: stay.mornings },
        calcAt: new Date().toISOString()
      };
    } else {
      rec.schedule = { on: false, auto: true, offAt: new Date().toISOString() };
    }
  }
  if (!existing) state.bookings.push(rec);
  closeBookingModal();
  syncPlacesFromBookings();
  const newAlert = autoAlertForBooking(rec);
  saveState();
  const schedNote = (t === "hotel")
    ? (rec.schedule?.on
      ? `\n📅 ${bookingSchedulePlanText(rec)} 카드로 자동 배치했어요.`
      : "\n📅 일정 자동 반영이 꺼져 있어 예약 내역에만 남겼어요.")
    : "";
  alert(`✅ ${t === "hotel" ? "숙소" : "교통편"} 예약 내역을 저장했어요.${schedNote}${autoAlertNote(newAlert)}`);
}

export function deleteBooking(id) {
  if (!canEdit()) return alert("읽기 전용 권한이라 예약 내역을 삭제할 수 없어요.");
  const b = state.bookings.find(x => x.id === id);
  if (!b) return;
  if (!confirm(`'${b.name || "예약"}' 내역을 삭제할까요?`)) return;
  state.bookings = state.bookings.filter(x => x.id !== id);
  syncPlacesFromBookings();
  saveState();
}

// 예약 내역 → 일정 타임라인 표시용 항목 (원본 일정 데이터는 건드리지 않음)
// · 숙소: '일정에 숙소 동선 자동 반영'이 켜져 있으면 체크인~체크아웃 날짜 기준으로
//   매일 밤 마지막에 '🏨 숙소 복귀', 다음 날 아침 맨 처음에 '🏨 숙소 출발' 카드를 만든다.
// · 교통편은 출발일 타임라인에 그대로 표시.
// · 금액·결제 예정/완료·객실 상세는 일정 카드에 넣지 않는다 — 경비 탭 '🏨 숙소 · 🚆 교통편 예약 내역'에서 확인.
export function bookingTimelineItems(dayObj) {
  const out = [];
  const date = dayObj?.date || "";
  const dayNum = Number(dayObj?.day) || 0;
  if (!date) return out;
  (state.bookings || []).forEach(b => {
    if (!b) return;
    if (b.type === "transit") {
      if (b.depDate && b.depDate === date) {
        const rideMin = (b.depTime && b.arrTime) ? parseMinDiff(b.depTime, b.arrTime) : 0;
        out.push({
          id: "bkvl-" + b.id + "-dep",
          virtual: true, bookingId: b.id,
          time: b.depTime || "00:00",
          place: `${b.from || "출발지"} → ${b.to || "도착지"}`,
          moveMode: (b.name && b.mode && String(b.name).startsWith(b.mode)) ? b.name : [b.mode, b.name].filter(Boolean).join(" "),
          moveMin: rideMin, moveCost: 0, costTotal: 0, showCost: false,
          memo: [(b.depTime && b.arrTime) ? `${b.depTime}~${b.arrTime}` : "", b.seat ? `좌석 ${b.seat}` : "", b.memo].filter(Boolean).join(" · "),
          mapUrl: mapSearchUrl(b.to || b.from || ""),
          badges: ["🔗 예약 연동", b.mode || "교통편"].filter(Boolean)
        });
      }
    } else if (bookingAutoOn(b)) {
      const stay = hotelStayDates(b);
      const isNight = stay.nights.includes(date);
      const isMorning = stay.mornings.includes(date);
      if (!isNight && !isMorning) return;
      const hotel = cleanPlaceName(b.name) || b.name || "숙소";
      const coord = hotelCoordsForBooking(b);
      const items = (dayObj.items || []).filter(it => !isMemoItem(it));   // 배열 순서 = 동선 순서 (첫·마지막 일정 기준)
      const nightsTxt = stay.nightsCount ? `${stay.nightsCount}박` : "";

      if (isMorning) {
        const first = items[0] || null;
        const fc = first ? coordsOfItem(first) : null;
        const est = (coord && fc) ? hotelRouteSync({ ...coord, name: hotel, dayNum, time: first?.time }, { ...fc, name: first.place, dayNum, time: first.time }) : null;
        const isOut = date === b.outDate;
        let depTime = first?.time || (isOut ? (b.outTime || "09:00") : "09:00");
        if (est && first) {
          const t = timeToMin(first.time);
          if (t != null) depTime = minToTime(Math.max(300, t - (est.moveMin || 0)));
        }
        out.push({
          id: "bkvl-" + b.id + "-out-" + date,
          virtual: true, scheduled: true, pin: "first", bookingId: b.id, autoCard: "out",
          hotelName: hotel,
          lat: (coord && Number.isFinite(Number(coord.lat))) ? Number(coord.lat) : null,
          lng: (coord && Number.isFinite(Number(coord.lng))) ? Number(coord.lng) : null,
          time: depTime,
          place: `🏨 ${hotel} 출발`,
          moveMode: est?.moveMode || "",
          moveMin: Number(est?.moveMin) || 0,
          moveCost: Number(est?.moveCost) || 0,
          costTotal: 0, showCost: false,
          memo: [
            isOut ? `체크아웃 ${b.outTime || "11:00"}` : "숙소 출발",
            first ? `${first.time} ${first.place}으로 출발` : "",
            b.memo
          ].filter(Boolean).join(" · "),
          mapUrl: mapSearchUrl(hotel, coord && coord.lat, coord && coord.lng),
          routeUrl: est?.routeUrl || "",
          routeSummary: est ? `숙소 → 첫 장소 ${est.summary}` : (coord ? "첫 장소 위치를 찾지 못해 이동 시간은 계산하지 못했어요." : "📍 호텔 위치가 없어 이동 시간은 못 쟀어요 — 경비 탭 '🏨 숙소 · 🚆 교통편 예약 내역'의 ✏️ 수정에서 ‘🔎 위치 검색’으로 호텔 주소·가까운 역을 찾아 주세요."),
          badges: ["🔗 예약 연동", "숙소 출발"].filter(Boolean)
        });
      }

      if (isNight) {
        const last = items.length ? items[items.length - 1] : null;
        const lc = last ? coordsOfItem(last) : null;
        const est = (coord && lc) ? hotelRouteSync({ ...lc, name: last.place, dayNum, time: last.time }, { ...coord, name: hotel, dayNum, time: last?.time }) : null;
        const base = last ? timeToMin(last.time) : null;
        let retTime = base != null ? minToTime(base + stayMinutes(last.stay) + (est?.moveMin || 0)) : (date === b.inDate ? (b.inTime || "15:00") : "21:30");
        const isCheckIn = date === b.inDate;
        out.push({
          id: "bkvl-" + b.id + "-ret-" + date,
          virtual: true, scheduled: true, pin: "last", bookingId: b.id, autoCard: "ret",
          hotelName: hotel,
          lat: (coord && Number.isFinite(Number(coord.lat))) ? Number(coord.lat) : null,
          lng: (coord && Number.isFinite(Number(coord.lng))) ? Number(coord.lng) : null,
          time: retTime,
          place: `🏨 ${hotel} 복귀`,
          moveMode: est?.moveMode || "",
          moveMin: Number(est?.moveMin) || 0,
          moveCost: Number(est?.moveCost) || 0,
          costTotal: 0, showCost: false,
          memo: [
            isCheckIn ? `체크인 ${b.inTime || "15:00"}${nightsTxt ? ` · ${nightsTxt}` : ""}` : "숙소 복귀",
            last ? `${last.place}에서 복귀` : "",
            b.memo
          ].filter(Boolean).join(" · "),
          mapUrl: mapSearchUrl(hotel, coord && coord.lat, coord && coord.lng),
          routeUrl: est?.routeUrl || "",
          routeSummary: est ? `마지막 장소 → 숙소 ${est.summary}` : (coord ? "마지막 장소 위치를 찾지 못해 이동 시간은 계산하지 못했어요." : "📍 호텔 위치가 없어 이동 시간은 못 쟀어요 — 경비 탭 '🏨 숙소 · 🚆 교통편 예약 내역'의 ✏️ 수정에서 ‘🔎 위치 검색’으로 호텔 주소·가까운 역을 찾아 주세요."),
          badges: ["🔗 예약 연동", "숙소 복귀"].filter(Boolean)
        });
      }
    }
  });
  return out;
}