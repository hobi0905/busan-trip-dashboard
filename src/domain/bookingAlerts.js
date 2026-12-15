// @module src/domain/bookingAlerts.js
// 예매 오픈 알림 규칙 · 자동 알림 · ICS 내려받기
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { OFFSET_OPTIONS } from "../config/constants.js";
import { dateShift, fmtMD } from "../utils/date.js";
import { canEdit, saveState } from "../state/store.js";
import { fmt } from "../utils/format.js";
import { renderChecklist } from "../ui/checklist.js";
import { placeCoreKey } from "../ui/hotelSchedule.js";
import { bookingBadgeFor } from "./routeOptimizer.js";



/* =====================================================================
   ⏰ 예매 오픈일 알림 자동 생성
      · KTX·기차 → 이용일 30일 전 07:00 (코레일톡 오픈)
      · 스카이캡슐·해변열차 → 이용일 14일 전 10:00
      · 항공편 → 이용일 60일 전 09:00 (이미 지났으면 출발 7일 전/내일로 보정)
      · 그 외 예약 필요(예약 권장 맛집·투어·전망대·공연·숙소 등) → 이용일 14일 전 10:00
      이미 지난 날짜면 내일 같은 시각 → 이용일 3일 전(항공 7일 전) → 1시간 뒤 순으로 당간다.
   ===================================================================== */
export const AUTO_ALERT_RULES = [
  { key: "blueline", re: /스카이캡슐|해변열차|블루라인파크/i, leadDays: 14, hour: 10, minute: 0, fallbackDays: 3, channel: "블루라인파크", verb: "예매 오픈", offsets: ["1d", "1h", "30m", "10m"] },
  { key: "rail", re: /KTX|SRT|ITX|새마을|무궁화|코레일|기차|열차/i, leadDays: 30, hour: 7, minute: 0, fallbackDays: 3, channel: "코레일톡", verb: "예매 오픈", offsets: ["1d", "1h", "10m"] },
  { key: "bus", re: /고속버스|시외버스|시외\s*버스|버스터미널|버스\s*터미널|코버스|kobus/i, leadDays: 20, hour: 9, minute: 0, fallbackDays: 3, channel: "고속버스 예매", verb: "예매 오픈", offsets: ["1d", "1h", "10m"] },
  { key: "flight", re: /항공|비행|공항|flight|airline|AIR\b/i, leadDays: 60, hour: 9, minute: 0, fallbackDays: 7, channel: "항공사·OTA", verb: "예매 오픈", offsets: ["1d", "1h", "10m"] },
  { key: "stay", re: /호텔|숙소|리조트|펜션|게스트하우스|에어비앤비|모텔/i, leadDays: 14, hour: 10, minute: 0, fallbackDays: 3, channel: "예약 사이트", verb: "예약 오픈", offsets: ["1d", "1h", "10m"] },
  { key: "book", re: /투어|공연|전망대|클래스|체험|액티비티|뮤지컬|콘서트|케이블카|곤돌라|크루즈|유람선|아쿠아리움|워터파크|오마카세|파인다이닝|미쉐린|코스요리|뷔페/i, leadDays: 14, hour: 10, minute: 0, fallbackDays: 3, channel: "예약 앱", verb: "예약 오픈", offsets: ["1d", "1h", "10m"] }
];

export function autoAlertRuleFor(text) {
  const q = String(text || "");
  if (!q) return null;
  for (const rule of AUTO_ALERT_RULES) if (rule.re.test(q)) return rule;
  // 키워드로 안 걸려도 '예약 권장' 배지가 붙는 곳이면 일반 예약 규칙
  if (bookingBadgeFor(q) || /예약\s*(권장|필수)|예매\s*필수|웨이팅|줄\s*서기|대기가?\s*(길|많)/.test(q)) {
    return AUTO_ALERT_RULES.find(r => r.key === "book");
  }
  return null;
}

export function alertDisplayTime(dt) {
  const d = new Date(dt);
  if (isNaN(d.getTime())) return "";
  const wd = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}(${wd}) ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function alertMomentAt(dateStr, hour, minute) {
  const d = new Date(`${dateStr}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`);
  return isNaN(d.getTime()) ? null : d;
}

// 오픈일 계산 (이용일 - leadDays) · 이미 지났으면 다가오는 유효 시점으로 보정
export function alertOpenMoment(useDate, rule) {
  const now = new Date();
  const lead = alertMomentAt(dateShift(useDate, -rule.leadDays), rule.hour, rule.minute);
  if (lead && lead.getTime() > now.getTime() + 60 * 1000) return lead;
  const travelStart = alertMomentAt(useDate, 0, 0);
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  let cand = alertMomentAt(dateShift(todayKey, 1), rule.hour, rule.minute);
  if (!cand || (travelStart && cand.getTime() >= travelStart.getTime())) {
    cand = alertMomentAt(dateShift(useDate, -rule.fallbackDays), rule.hour, rule.minute);
  }
  if (!cand || cand.getTime() <= now.getTime()) cand = alertMomentAt(dateShift(useDate, -1), Math.max(9, rule.hour), 0);
  if (!cand || cand.getTime() <= now.getTime()) cand = new Date(now.getTime() + 60 * 60 * 1000);
  return cand;
}

export function alertTitleTokens(s) {
  return String(s || "").replace(/[()[\]{}·,\-~→]/g, " ")
    .split(/\s+/)
    .filter(t => t.length >= 2 && !/^(예매|예약|오픈|알림|출발|도착|결제|전날|입금)$/.test(t));
}

// 자동 알림 하나 만들기 (중복이면 갱신만) — date: 이용일, time: 이용 시각, topic: 대상 이름
export function upsertAutoAlert({ ruleKey, date, time, topic, desc, titlePrefix, titleOverride, datetimeAt }) {
  if (!date) return null;
  const rule = AUTO_ALERT_RULES.find(r => r.key === ruleKey) || AUTO_ALERT_RULES.find(r => r.key === "book");
  if (!rule) return null;
  const open = datetimeAt || alertOpenMoment(date, rule);
  const datetime = `${open.getFullYear()}-${String(open.getMonth() + 1).padStart(2, "0")}-${String(open.getDate()).padStart(2, "0")}T${String(open.getHours()).padStart(2, "0")}:${String(open.getMinutes()).padStart(2, "0")}`;
  const shortTopic = String(topic || "").replace(/\s*(체크인|체크아웃|예약|예매)\s*$/g, "").trim().slice(0, 26);
  const title = String(titleOverride || `${titlePrefix || fmtMD(date).replace(/\s*\(.*\)\s*/, "")} ${shortTopic} ${rule.verb}`).replace(/\s+/g, " ").trim();
  const spec = {
    autoKey: `${rule.key}|${placeCoreKey(topic)}|${date}`,
    title,
    datetime,
    displayTime: alertDisplayTime(datetime),
    desc: String(desc || "").slice(0, 120),
    offsets: rule.offsets.slice(),
    auto: true,
    rule: rule.key
  };
  state.bookingAlerts = Array.isArray(state.bookingAlerts) ? state.bookingAlerts : [];
  if (Array.isArray(state.alertSkip) && state.alertSkip.includes(spec.autoKey)) return null;
  const same = state.bookingAlerts.find(a => a && a.autoKey && a.autoKey === spec.autoKey);
  if (same) {
    if (!same.userEdited) { // 사용자가 직접 고진 알림은 덮어쓰지 않는다
      same.title = spec.title; same.desc = spec.desc;
    }
    same.datetime = spec.datetime; same.displayTime = spec.displayTime;
    same.auto = true;
    return same;
  }
  const tokens = alertTitleTokens(shortTopic);
  const datePrefix = fmtMD(date).replace(/\s*\(.*\)\s*/, "");
  const aTokens = (a) => alertTitleTokens(a && a.title);
  const strong = tokens.filter(t => t.length >= 4);
  const dup = state.bookingAlerts.find(a => {
    if (!a) return false;
    const at = aTokens(a);
    const overlap = tokens.some(t => at.includes(t));
    if (!overlap) return false;
    // ① 제목이 같은 이용일로 시작하면 같은 건이다 (예: '1/31 출발 KTX 예매 오픈')
    if (String(a.title || "").trim().startsWith(datePrefix)) return true;
    // ② 날짜 없이 적힌 수동 알림은 긴 이름이 겹치면 같은 건으로 본다 (예: '블루라인파크 스카이캡슐')
    if (strong.some(t => at.some(u => u.includes(t) || t.includes(u)))) return true;
    // ③ 아니면 오픈 시각이 하루 안쪽으로 붙을 때만
    const diff = Math.abs(new Date(a.datetime).getTime() - open.getTime());
    return diff <= 86400000;
  });
  if (dup) return null; // 사용자가 이미 넣어 둔 알림이면 건드리지 않는다
  const rec = { id: "auto-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ...spec };
  state.bookingAlerts.push(rec);
  return rec;
}

// 일정 항목(장소·이동·추천 담기·자동 루트) 하나가 등록될 때
export function autoAlertForItem(dayObj, item) {
  if (!item || !dayObj || !dayObj.date) return null;
  // 예매 불필요 수단(지하철·시내버스·도보·자차)으로 추가한 이동은 알림을 만들지 않는다
  if (item.bookingFree || isBookingFreeTransit(item.transitType)) return null;
  const text = [item.place, item.memo, (item.badges || []).join(" ")].filter(Boolean).join(" ");
  const rule = autoAlertRuleFor(text);
  if (!rule) return null;
  const place = (String(item.place || "").replace(/\s*\([^)]*\)\s*$/, "").trim() || String(item.place || "")).slice(0, 26);
  const bits = [rule.channel, item.time ? `${item.time} ${item.place}` : item.place, item.memo].filter(Boolean);
  return upsertAutoAlert({
    ruleKey: rule.key, date: dayObj.date, time: item.time, topic: place, desc: bits.join(" · ")
  });
}

// 예약 내역(숙소·교통편)이 저장될 때
export function autoAlertForBooking(b) {
  if (!b) return null;
  if (b.type === "hotel") {
    if (!b.inDate || !b.name) return null;
    // 숙소는 누구에게나 맞는 범용 문구로만: 🏨 {숙소명} 결제하기
    const shortName = String(b.name).replace(/\s+(체크인|체크아웃|호텔|숙소|리조트|펜션)\s*$/g, "").trim().slice(0, 20) || "숙소";
    const title = `🏨 ${shortName} 결제하기`;
    const payBits = [
      b.dueDate ? `${fmtMD(b.dueDate)} 결제 예정` : "",
      (Number(b.dueAmount) || Number(b.price)) ? fmt(Number(b.dueAmount) || Number(b.price)) : "",
      b.room || "",
      b.inTime ? `${fmtMD(b.inDate)} ${b.inTime} 체크인` : `${fmtMD(b.inDate)} 체크인`
    ].filter(Boolean);
    return upsertAutoAlert({
      ruleKey: "stay", date: b.inDate, time: b.inTime, topic: shortName,
      titleOverride: title,
      desc: payBits.join(" · ")
    });
  }
  if (b.type === "transit") {
    if (!b.depDate) return null;
    // 지하철·시내버스·도보처럼 예매가 필요 없는 수단은 알림을 만들지 않는다
    if (isBookingFreeTransit(b.mode)) return null;
    const text = [b.mode, b.name, b.from, b.to].filter(Boolean).join(" ");
    const rule = autoAlertRuleFor(text);
    if (!rule) return null;
    return upsertAutoAlert({
      ruleKey: rule.key, date: b.depDate, time: b.depTime, topic: [b.mode, b.name].filter(Boolean).join(" "),
      desc: [rule.channel, b.depTime ? `${b.depTime} ${b.from || ""}→${b.to || ""}` : `${b.from || ""}→${b.to || ""}`, b.seat].filter(Boolean).join(" · ")
    });
  }
  return null;
}

// 예매가 필요 없는 이동수단 (지하철·전철 · 시내/광역버스 · 도보 · 자차·택시)
//  → '예매 필수' 배지도, 예매 오픈일 알림도 만들지 않는다 (KTX·고속/시외버스·항공만 자동 생성)
export function isBookingFreeTransit(mode) {
  const q = String(mode || "").trim();
  if (!q) return false;
  if (/고속\s*버스|시외\s*버스|시외·고속|시외\/고속|버스터미널|코버스|kobus|KTX|SRT|ITX|새마을|무궁화|기차|열차|항공|비행|공항|페리|크루즈|유람선/i.test(q)) return false;
  // 🚌🚇 대중교통(지하철·전철+시내/광역버스 통합)은 예매 불필요 — 기존 저장 데이터도 하위 호환
  return /대중교통|지하철|전철|호선|시내\s*버스|시내·광역버스|광역버스|마을버스|급행버스|도보|자차|렌터카|택시|기타/.test(q);
}

// 가는 날 / 오는 날 교통수단 → 예매 오픈일 알림 (자차·기타는 만들지 않음)
export function addTransportBookingAlert(dateStr, mode, label) {
  if (!dateStr) return null;
  // 지하철·전철 · 시내/광역버스 · 도보 · 자차로 오가면 예매 오픈일 알림을 만들지 않는다
  if (isBookingFreeTransit(mode)) return null;
  const map = {
    "기차": { key: "rail", icon: "🚆" },
    "버스": { key: "bus", icon: "🚌" },
    "비행기": { key: "flight", icon: "✈️" }
  };
  const hit = map[mode];
  if (!hit) return null;
  return upsertAutoAlert({
    ruleKey: hit.key,
    date: dateStr,
    topic: `${label} ${mode}`,
    titleOverride: `${hit.icon} ${label} ${mode} 예매 오픈`,
    desc: `${fmtMD(dateStr)} ${label} · ${mode} 예매 오픈 알림`
  });
}

// 생성 결과를 한 줄로 알려 주기 (저장 alert 문구용)
export function autoAlertNote(rec) {
  return rec ? `\n⏰ 예매 오픈 알림도 넣어 뒀어요 — ${rec.displayTime} '${rec.title}'` : "";
}

export function autoAlertSummary(recs) {
  const list = (recs || []).filter(Boolean);
  if (!list.length) return "";
  return `\n⏰ 예매 오픈 알림 ${list.length}건도 '정보•체크'에 넣었어요 — ${list.map(r => `${fmtMD(r.datetime.slice(0, 10))} ${r.title}`).join(", ")}`;
}

// 예매 오픈일 알림 직접 수정 (제목·날짜·시간·메모)
export function startEditAlert(id) {
  if (!canEdit()) return alert("읽기 전용 권한이라 알림을 수정할 수 없어요.");
  editingAlertId = id;
  renderChecklist();
}
export function cancelAlertEdit() {
  editingAlertId = null;
  renderChecklist();
}
export function saveAlertEdit(id) {
  const a = (state.bookingAlerts || []).find(x => x.id === id);
  if (!a) return;
  const title = (document.getElementById("ae-title")?.value || "").trim();
  const date = document.getElementById("ae-date")?.value || "";
  const time = document.getElementById("ae-time")?.value || "10:00";
  const desc = (document.getElementById("ae-desc")?.value || "").trim();
  if (!title) return alert("알림 제목을 입력해 주세요.");
  if (!date) return alert("알림 날짜를 선택해 주세요.");
  a.title = title;
  a.datetime = `${date}T${time}`;
  a.displayTime = alertDisplayTime(a.datetime);
  a.desc = desc;
  a.userEdited = true;
  editingAlertId = null;
  saveState();
  renderChecklist();
}

export function toggleAlertOffset(id, key) {
  const a = state.bookingAlerts.find(x => x.id === id);
  if (!a) return;
  a.offsets = a.offsets || [];
  if (a.offsets.includes(key)) a.offsets = a.offsets.filter(k => k !== key);
  else a.offsets.push(key);
  saveState();
}

// 자동으로 만든 알림은 필요 없으면 빼기 (같은 항목을 다시 저장해도 되살아나지 않게 기록)
export function deleteAlert(id) {
  if (!canEdit()) return alert("읽기 전용 권한이라 알림을 삭제할 수 없어요.");
  const a = (state.bookingAlerts || []).find(x => x.id === id);
  if (!a) return;
  if (a.autoKey) {
    state.alertSkip = Array.isArray(state.alertSkip) ? state.alertSkip : [];
    if (!state.alertSkip.includes(a.autoKey)) state.alertSkip.push(a.autoKey);
  }
  state.bookingAlerts = state.bookingAlerts.filter(x => x.id !== id);
  saveState();
}

export function downloadAlertIcs(id) {
  const a = state.bookingAlerts.find(x => x.id === id);
  if (!a) return;
  const dt = a.datetime.replace(/[-:]/g, "") + "00";
  const alarms = (a.offsets || ["10m"]).map(k => {
    const opt = OFFSET_OPTIONS.find(o => o.key === k);
    const mins = opt ? opt.min : 10;
    return `BEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:${a.title} (${opt ? opt.label : ""})\nTRIGGER:-PT${mins}M\nEND:VALARM`;
  }).join("\n");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BusanTripDashboard//KR",
    "BEGIN:VEVENT",
    `UID:${a.id}-${Date.now()}@busantrip`,
    `DTSTART;TZID=Asia/Seoul:${dt}`,
    `DTEND;TZID=Asia/Seoul:${dt}`,
    `SUMMARY:${a.title}`,
    `DESCRIPTION:${a.desc}`,
    alarms,
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\n");
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${a.id}-alert.ics`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function requestWebNotif() {
  if (!("Notification" in window)) return alert("이 브라우저는 알림을 지원하지 않습니다.");
  const perm = await Notification.requestPermission();
  if (perm === "granted") {
    new Notification("완벽한 여행을 위한 · 알림 설정 완료", { body: "설정한 예매 오픈 알림이 준비되었습니다." });
  } else {
    alert("브라우저 알림 권한이 차단되었습니다. 아이폰은 '캘린더 저장(.ics)'을 추천합니다!");
  }
}