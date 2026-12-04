// @module src/config/presets.js
// 국가·도시 프리셋, 회화 데이터, 예시 여행, 기후 추정
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { buildOverseasWeatherSeed } from "../ui/weather.js";
import { buildOverseasChecklist } from "../ui/checklist.js";


/* =====================================================================
   국내 / 해외 여행 모드 + 국가별 필수 출국 요건
   ===================================================================== */
export const COUNTRY_PRESETS = {
  "호주": {
    flag: "🇦🇺", short: "호주", code: "AU",
    defaultCity: "Sydney", defaultCityLabel: "시드니",
    entry: "ETA(전자여행허가) 앱 사전 신청 필수 — 호주 입국 전 승인 필요",
    passport: "여권 유효기간 6개월 이상",
    comms: "eSIM/유심·로밍 · O형 3핀 멀티어댑터",
    banner: "ETA 승인 · 여권 6개월 · eSIM",
    notes: [
      "ETA는 호주 공식 'Australian ETA' 앱에서만 신청(AUD 20 · 체류 3개월 · 유효 12개월) — 대행 웹사이트 결제는 사기 위험",
      "호주 세관: 음식물·목재·씨앗·동물성 제품은 반입 신고 필수(미신고 과태료 큼)",
      "콘센트는 230V O형 3핀 — 한국 2핀은 어댑터 없이 안 꽂힙니다"
    ],
    groups: [
      { group: "🚨 필수 출국·비자", items: [
        { text: "호주 ETA(전자여행허가) 앱 신청 후 승인 메일 저장", urgent: true },
        { text: "여권 유효기간 6개월 이상 확인 (부족하면 재발급)", urgent: true },
        { text: "e-티켓·숙소 바우처·ETA 승인 화면 오프라인 저장", urgent: true },
        { text: "호주 세관 신고서 작성 — 음식물·목재·씨앗 반입 신고" },
        { text: "여행자보험 가입 (의료비·액티비티 보장)" }
      ] },
      { group: "📱 통신·결제", items: [
        { text: "eSIM 또는 유심 준비 (Telstra·Optus 계열 30GB)" },
        { text: "O형 3핀 멀티어댑터 챙기기 (230V)" },
        { text: "트래블월렛·해외결제 카드 AUD 충전 + 소액 현금" },
        { text: "보조배터리·충전 케이블 (기내 반입)" }
      ] }
    ],
    genericExtra: ["선크림 SPF50·선글라스·모자 (자외선 매우 강함)", "수영복 (해변 일정)", "상비약(소화제·진통제·밴드)"],
    links: [{ label: "호주 ETA 안내(내무부)", url: "https://immi.homeaffairs.gov.au/" }, { label: "호주관광청", url: "https://www.australia.com/ko-kr" }],
    entryAlert: { title: "호주 ETA 신청·승인 확인", daysBefore: 28, desc: "Australian ETA 앱 · 여권 정보 입력 후 승인 메일 보관" }
  },
  "일본": {
    flag: "🇯🇵", short: "일본", code: "JP",
    defaultCity: "Tokyo", defaultCityLabel: "도쿄",
    entry: "Visit Japan Web 사전 등록(입국심사·세관 QR)",
    passport: "여권 유효기간 확인 (체류 기간 이상)",
    comms: "eSIM/포켓와이파이 · 110V 돼지코 어댑터",
    banner: "Visit Japan Web · 여권 · eSIM",
    notes: [
      "Visit Japan Web에 여권·항공편·숙소를 등록하면 입국심사·세관 QR이 한 번에 나옵니다 (출발 전 캡처)",
      "한국인은 관광 목적 무비자 90일 · 육류·과일·채소 반입 금지",
      "콘센트는 110V A형(2핀) — 한국 220V 제품은 변압기 필요할 수 있음"
    ],
    groups: [
      { group: "🚨 필수 출국·비자", items: [
        { text: "Visit Japan Web 등록 후 입국심사·세관 QR 캡처", urgent: true },
        { text: "여권 유효기간·영문 이름 확인", urgent: true },
        { text: "왕복 항공권·숙소 예약 정보 저장", urgent: true },
        { text: "여행자보험 가입" }
      ] },
      { group: "📱 통신·결제", items: [
        { text: "eSIM 또는 포켓와이파이 준비" },
        { text: "110V 돼지코 어댑터 (A형 2핀)" },
        { text: "엔화·트래블월렛 충전 / 모바일 Suica·ICOCA 등록" },
        { text: "보조배터리·충전 케이블" }
      ] }
    ],
    genericExtra: ["편한 운동화 (하루 1.5만 보 대비)", "상비약·마스크"],
    links: [{ label: "Visit Japan Web", url: "https://www.vjw.digital.go.jp/" }, { label: "일본정부관광국", url: "https://www.jnto.go.kr/" }],
    entryAlert: { title: "Visit Japan Web 등록하기", daysBefore: 14, desc: "입국심사·세관 QR을 캡처해 오프라인 저장" }
  },
  "미국": {
    flag: "🇺🇸", short: "미국", code: "US",
    defaultCity: "New York", defaultCityLabel: "뉴욕",
    entry: "ESTA(전자여행허가) — 출발 72시간 전까지 신청 필수",
    passport: "여권 유효기간 확인 (ESTA는 여권 만료일까지 유효)",
    comms: "eSIM/로밍 · 110V 어댑터(A형)",
    banner: "ESTA · 여권 · eSIM",
    notes: [
      "ESTA는 공식 cbp.dhs.gov에서만 신청(US$40 · 유효 2년) — 신청 후 보통 몇 분~72시간 내 승인",
      "입국 시 여권·ESTA·숙소 주소를 준비하고, I-94는 자동 전자 기록됩니다",
      "콘센트는 110V A형 — 한국 220V 기기는 변압기 필요"
    ],
    groups: [
      { group: "🚨 필수 출국·비자", items: [
        { text: "ESTA 신청·승인 확인 (출발 72시간 전까지 필수)", urgent: true },
        { text: "여권 유효기간 확인 · 전자여권 필요", urgent: true },
        { text: "e-티켓·숙소 주소(영문)·ESTA 승인번호 저장", urgent: true },
        { text: "여행자보험 가입 (의료비 단가 높음)" }
      ] },
      { group: "📱 통신·결제", items: [
        { text: "eSIM·로밍 준비 (주별 통신 품질 차이)" },
        { text: "110V 어댑터(A형)" },
        { text: "달러·해외결제 카드, 팁 문화 대비 현금" },
        { text: "캐리어 TSA 잠금장치" }
      ] }
    ],
    genericExtra: ["상비약(처방전 영문)·멀티비타민", "얇은 겉옷 (실내 냉방 강함)"],
    links: [{ label: "ESTA 공식 신청", url: "https://esta.cbp.dhs.gov/" }, { label: "미국 여행 안전 정보", url: "https://travel.state.gov/" }],
    entryAlert: { title: "미국 ESTA 신청 (72시간 전 필수)", daysBefore: 21, desc: "cbp.dhs.gov 공식 사이트 · US$40 · 승인번호 저장" }
  },
  "유럽 (솅겐)": {
    flag: "🇪🇺", short: "유럽", code: "",
    defaultCity: "Paris", defaultCityLabel: "파리",
    entry: "ETIAS/입국요건 확인 (ETIAS는 아직 미시행 · 시행 시 신청)",
    passport: "여권 잔여 유효기간 3~6개월 이상 (국가별 상이)",
    comms: "유심/eSIM · 멀티어댑터(C·F형)",
    banner: "여권 3~6개월 · EES 등록 · eSIM",
    notes: [
      "ETIAS는 2026년 11월 현재 시행 전(신청 불필요) — 시행되면 €20·유효 3년, 공식 사이트에서만 신청",
      "EES(출입국시스템)는 2026년 4월부터 전면 시행 — 첫 입국 때 얼굴·지문 등록으로 줄이 길 수 있음",
      "솅겐 90/180일 규칙 확인 · 소매치기 주의(가방 지퍼·복대)"
    ],
    groups: [
      { group: "🚨 필수 출국·비자", items: [
        { text: "여권 유효기간 3~6개월 이상 확인", urgent: true },
        { text: "ETIAS 시행 여부 확인 (시행 시 출발 전 신청)", urgent: true },
        { text: "숙소·항공 예약증, 솅겐 90/180일 계산", urgent: true },
        { text: "여행자보험 (의료비 3만 유로 이상 권장)" }
      ] },
      { group: "📱 통신·결제", items: [
        { text: "유심/eSIM 준비 (국가 넘어가면 로밍 확인)" },
        { text: "멀티어댑터 (C·F형 230V)" },
        { text: "유로·트래블월렛 충전 (나라별 통화 구분)" },
        { text: "소매치기 방지 가방·복대" }
      ] }
    ],
    genericExtra: ["얇은 겉옷·우산", "상비약·유럽연합 보험증 사본"],
    links: [{ label: "ETIAS·EES 공식 안내", url: "https://travel-europe.europa.eu/etias_en" }, { label: "유럽연합 입국 안내", url: "https://travel-europe.europa.eu/" }],
    entryAlert: { title: "유럽 입국요건·ETIAS 시행 여부 재확인", daysBefore: 30, desc: "여권 잔여 기간, EES 등록, ETIAS 시행 상태 확인" }
  },
  "태국": {
    flag: "🇹🇭", short: "태국", code: "TH",
    defaultCity: "Bangkok", defaultCityLabel: "방콕",
    entry: "TDAC(태국 디지털 입국신고서) — 도착 3일 이내 무료 제출",
    passport: "여권 유효기간 6개월 이상",
    comms: "eSIM/유심 · 220V 2핀(C형) 대개 호환",
    banner: "TDAC · 여권 6개월 · eSIM",
    notes: [
      "TDAC는 공식 tdac.immigration.go.th에서 무료 — 수수료 받는 사칭 사이트 주의",
      "한국인은 1981년 협정으로 무비자 90일 (2026년 개편 후에도 유지)",
      "입국심사에서 TDAC QR과 숙소 주소를 보여줄 수 있게 캡처"
    ],
    groups: [
      { group: "🚨 필수 출국·비자", items: [
        { text: "TDAC 제출·QR 저장 (도착 3일 이내, 입국마다 새로)", urgent: true },
        { text: "여권 유효기간 6개월 이상 확인", urgent: true },
        { text: "왕복 항공권·숙소 주소(영문) 저장", urgent: true },
        { text: "여행자보험 가입" }
      ] },
      { group: "📱 통신·결제", items: [
        { text: "eSIM 또는 현지 유심(AIS·True) 준비" },
        { text: "220V 2핀(C형) — 대부분 한국 플러그 호환" },
        { text: "바트 환전·트래블월렛 (카드 수수료 확인)" },
        { text: "모기 기피제·상비약" }
      ] }
    ],
    genericExtra: ["얇은 긴팔·우비 (스콜 대비)", "선크림·모자"],
    links: [{ label: "태국 TDAC", url: "https://tdac.immigration.go.th/" }, { label: "태국관광청", url: "https://www.tourismthailand.org/" }],
    entryAlert: { title: "태국 TDAC 제출 (도착 3일 전부터)", daysBefore: 2, desc: "tdac.immigration.go.th · 무료 · QR 캡처" }
  },
  "베트남": {
    flag: "🇻🇳", short: "베트남", code: "VN",
    defaultCity: "Hanoi", defaultCityLabel: "하노이",
    entry: "무비자 45일 (여권 6개월 이상) · 45일 초과 시 e-비자 90일",
    passport: "여권 유효기간 6개월 이상 (긴급 여권 불가)",
    comms: "유심/eSIM · 220V 멀티어댑터",
    banner: "무비자 45일 · 여권 6개월 · eSIM",
    notes: [
      "무비자 45일은 2028-03-14까지 유효 · 긴급 여권으로는 무비자 입국 불가",
      "45일 초과·복수 입국은 e-비자(최대 90일) — 공식 evisa.gov.vn",
      "입국심사용 숙소 주소(영문)를 미리 저장"
    ],
    groups: [
      { group: "🚨 필수 출국·비자", items: [
        { text: "무비자 45일 대상 확인 · 여권 6개월 이상", urgent: true },
        { text: "45일 초과 시 e-비자 신청(evisa.gov.vn)", urgent: true },
        { text: "숙소 주소(영문)·왕복 항공권 저장", urgent: true },
        { text: "여행자보험 가입" }
      ] },
      { group: "📱 통신·결제", items: [
        { text: "유심/eSIM (Viettel·Vinaphone)" },
        { text: "220V 멀티어댑터 (A·C 겸용)" },
        { text: "동(VND)·달러 소액, 트래블월렛" },
        { text: "모기 기피제·상비약" }
      ] }
    ],
    genericExtra: ["얇은 긴팔·우비", "선크림·모자"],
    links: [{ label: "베트남 e-비자", url: "https://evisa.gov.vn/" }, { label: "베트남 관광 안내", url: "https://vietnam.travel/" }],
    entryAlert: { title: "베트남 입국요건 점검 (무비자 45일·여권 6개월)", daysBefore: 21, desc: "45일 초과 시 e-비자 신청" }
  },
  "대만": {
    flag: "🇹🇼", short: "대만", code: "TW",
    defaultCity: "Taipei", defaultCityLabel: "타이베이",
    entry: "온라인 입국신고서 TWAC — 입국 7일 이내 무료 제출",
    passport: "여권 유효기간 6개월 이상",
    comms: "eSIM/유심 · 110V A형 어댑터",
    banner: "TWAC · 여권 6개월 · eSIM",
    notes: [
      "TWAC는 공식 twac.immigration.gov.tw에서 무료, 입국 7일 이내 제출 · 확인 메일 보관",
      "한국인 무비자 90일 · 왕복 항공권 필요",
      "콘센트는 110V A형 — 변압기 필요할 수 있음"
    ],
    groups: [
      { group: "🚨 필수 출국·비자", items: [
        { text: "TWAC 제출·확인 메일 보관 (입국 7일 이내)", urgent: true },
        { text: "여권 유효기간 6개월 이상 확인", urgent: true },
        { text: "왕복 항공권·숙소 주소 저장", urgent: true },
        { text: "여행자보험 가입" }
      ] },
      { group: "📱 통신·결제", items: [
        { text: "eSIM/유심 준비" },
        { text: "110V A형 어댑터" },
        { text: "대만달러(TWD)·카드, 이지카드 교통" },
        { text: "우비·접이식 우산 (비 많음)" }
      ] }
    ],
    genericExtra: ["편한 운동화", "상비약"],
    links: [{ label: "대만 TWAC", url: "https://twac.immigration.gov.tw/" }, { label: "대만관광청", url: "https://www.taiwan.net.tw/" }],
    entryAlert: { title: "대만 TWAC 제출 (입국 7일 이내)", daysBefore: 6, desc: "twac.immigration.gov.tw · 무료 · 확인 메일 저장" }
  },
  "싱가포르": {
    flag: "🇸🇬", short: "싱가포르", code: "SG",
    defaultCity: "Singapore", defaultCityLabel: "싱가포르",
    entry: "SG Arrival Card — 입국 3일 이내 무료 제출",
    passport: "여권 유효기간 6개월 이상",
    comms: "eSIM/유심 · 230V G형 3핀 어댑터",
    banner: "SGAC · 여권 6개월 · eSIM",
    notes: [
      "SG Arrival Card는 공식 ICA 사이트에서 무료, 도착 3일 이내 제출",
      "한국인 무비자 90일 · 전자담배 반입 금지",
      "콘센트는 230V G형(3핀) — 어댑터 필요"
    ],
    groups: [
      { group: "🚨 필수 출국·비자", items: [
        { text: "SG Arrival Card 제출·확인 메일 저장 (3일 이내)", urgent: true },
        { text: "여권 유효기간 6개월 이상 확인", urgent: true },
        { text: "숙소·왕복 항공권 저장", urgent: true },
        { text: "여행자보험 가입" }
      ] },
      { group: "📱 통신·결제", items: [
        { text: "eSIM/유심 준비" },
        { text: "G형 3핀 어댑터 (230V)" },
        { text: "SGD·카드 (교통은 컨텍리스 카드 가능)" },
        { text: "얇은 긴팔 (실내 냉방 강함)" }
      ] }
    ],
    genericExtra: ["선크림·우산", "상비약"],
    links: [{ label: "싱가포르 SGAC", url: "https://eservices.ica.gov.sg/sgarrivalcard/" }, { label: "싱가포르 관광청", url: "https://www.visitsingapore.com/" }],
    entryAlert: { title: "싱가포르 SGAC 제출 (도착 3일 이내)", daysBefore: 2, desc: "ICA 공식 사이트 · 무료" }
  },
  "기타": {
    flag: "🌍", short: "기타", code: "",
    defaultCity: "", defaultCityLabel: "",
    entry: "비자·입국허가 요건 확인 (국가별 상이)",
    passport: "여권 유효기간 6개월 이상",
    comms: "eSIM/유심 · 국가별 어댑터",
    banner: "비자 여부 · 여권 6개월 · eSIM",
    notes: [
      "방문 국가의 대사관·공식 이민국 사이트에서 비자·입국신고 요건을 먼저 확인하세요",
      "환승 국가의 경유 비자도 함께 확인",
      "콘센트·전압은 국가별로 다르니 멀티어댑터를 챙기세요"
    ],
    groups: [
      { group: "🚨 필수 출국·비자", items: [
        { text: "비자·입국허가(전자허가) 요건 확인", urgent: true },
        { text: "여권 유효기간 6개월 이상 확인", urgent: true },
        { text: "왕복 항공권·숙소 예약증 저장", urgent: true },
        { text: "여행자보험 가입" }
      ] },
      { group: "📱 통신·결제", items: [
        { text: "eSIM/유심·로밍 준비" },
        { text: "멀티어댑터 (전압·플러그 확인)" },
        { text: "트래블월렛·해외결제 카드 충전" },
        { text: "보조배터리·충전 케이블" }
      ] }
    ],
    genericExtra: ["상비약", "얇은 겉옷"],
    links: [{ label: "외교부 여권 안내", url: "https://www.passport.go.kr/" }, { label: "해외안전여행", url: "https://www.0404.go.kr/" }],
    entryAlert: { title: "비자·입국허가 요건 확인", daysBefore: 30, desc: "대사관·공식 이민국 사이트에서 확인" }
  }
};

export function getCountryPreset(name) {
  if (!name) return null;
  if (COUNTRY_PRESETS[name]) return COUNTRY_PRESETS[name];
  const hit = Object.keys(COUNTRY_PRESETS).find(k => k !== "기타" && (name.includes(k.replace(" (솅겐)", "")) || k.includes(name)));
  return hit ? COUNTRY_PRESETS[hit] : COUNTRY_PRESETS["기타"];
}

/* =====================================================================
   🗣️ 나라별 기본회화 & 현지 필수 표현 (해외여행 정보•체크 탭)
   - 현지어 + 한국어 발음 + 뜻. 발음은 한국어 표기라 화면을 보여 주는 게 가장 정확해요.
   ===================================================================== */
export const PHRASEBOOKS = {
  TH: {
    label: "태국어", flag: "🇹🇭",
    note: "태국은 '컵쿤(고맙습니다)'과 '마이 뻰 라이(괜찮아요)'만 알아도 대부분 통했어요. 마사지는 시작 전에 강도를 말해 두면 훨씬 편해요.",
    phrases: [
      ["인사", "สวัสดี", "싸왓디", "안녕하세요"],
      ["인사", "ขอบคุณ", "컵쿤", "고맙습니다"],
      ["인사", "ไม่เป็นไร", "마이 뻰 라이", "괜찮아요 / 천만에요"],
      ["주문", "ขอนี่", "커 니", "이거 주세요"],
      ["주문", "ขอน้ำ", "커 남", "물 주세요"],
      ["주문", "แนะนำเมนู", "내남 메누", "추천 메뉴 있어요?"],
      ["계산", "เช็คบิล", "첵빈", "계산해 주세요"],
      ["가격", "เท่าไหร่", "타오라이", "얼마예요?"],
      ["마사지", "เบาๆ", "바오바오", "살살 해주세요 (약하게)"],
      ["마사지", "หนักๆ", "낙낙", "조금 세게 해주세요"],
      ["마사지", "นวดกี่นาที", "누앗 끼 나티", "마사지 몇 분이에요?"],
      ["마사지", "หยุดก่อน", "윳 껀", "잠깐 멈춰 주세요"],
      ["길·화장실", "ห้องน้ำอยู่ไหน", "헝남 유 나이", "화장실 어디예요?"],
      ["길·화장실", "ไป...ยังไง", "빠이 ... 양응아이", "...에 어떻게 가요?"],
      ["기타", "อร่อย", "아러이", "맛있어요"],
      ["기타", "ขอโทษ", "커톳", "죄송합니다 / 실례합니다"]
    ]
  },
  VN: {
    label: "베트남어", flag: "🇻🇳",
    note: "베트남은 성조 때문에 발음이 어려워요. 숫자·금액은 화면에 띄워 보여 주면 확실해요. 마사지는 '녜 토이'부터 말해 보세요.",
    phrases: [
      ["인사", "Xin chào", "씬 짜오", "안녕하세요"],
      ["인사", "Cảm ơn", "깜 언", "고맙습니다"],
      ["인사", "Không sao", "콩 사오", "괜찮아요"],
      ["주문", "Cho tôi cái này", "쪼 또이 까이 나이", "이거 주세요"],
      ["주문", "Cho tôi nước", "쪼 또이 느억", "물 주세요"],
      ["주문", "Món nào ngon?", "몬 나오 응온", "뭐가 맛있어요? (추천)"],
      ["계산", "Tính tiền", "띤 띠엔", "계산해 주세요"],
      ["가격", "Bao nhiêu tiền?", "바오 니에우 띠엔", "얼마예요?"],
      ["마사지", "Nhẹ thôi", "녜 토이", "살살 해주세요 (약하게)"],
      ["마사지", "Mạnh hơn chút", "마잉 헌 쭛", "조금 세게 해주세요"],
      ["마사지", "Massage bao lâu?", "마싸지 바오 러우", "마사지 몇 분이에요?"],
      ["길·화장실", "Nhà vệ sinh ở đâu?", "냐 베 신 어 더우", "화장실 어디예요?"],
      ["길·화장실", "... đi thế nào?", "... 디 테 나오", "...에 어떻게 가요?"],
      ["기타", "Ngon quá", "응온 꽈", "맛있어요"],
      ["기타", "Xin lỗi", "씬 로이", "죄송합니다 / 실례합니다"]
    ]
  },
  PH: {
    label: "필리핀어", flag: "🇵🇭",
    note: "필리핀은 영어가 거의 통해서 'Excuse me'와 'Thank you'만으로도 충분해요. 현지어로 한마디 하면 반응이 좋아요.",
    phrases: [
      ["인사", "Kumusta", "쿠무스타", "안녕하세요"],
      ["인사", "Salamat", "살라맛", "고맙습니다"],
      ["인사", "Paumanhin", "파우만힌", "죄송합니다 / 실례합니다"],
      ["주문", "Ito po", "이토 포", "이거 주세요"],
      ["주문", "Tubig po", "투빅 포", "물 주세요"],
      ["주문", "Anong marerekomenda?", "아농 마레레코멘다", "뭐를 추천하나요?"],
      ["계산", "Pahingi ng bill", "파힝이 낭 빌", "계산서 주세요"],
      ["가격", "Magkano?", "막카노", "얼마예요?"],
      ["마사지", "Malambot lang, please", "마람봇 랑", "살살 해주세요 (약하게)"],
      ["마사지", "Medyo malakas, please", "메디요 말라카스", "조금 세게 해주세요"],
      ["길·화장실", "Nasaan ang CR?", "나사안 앙 씨알", "화장실 어디예요?"],
      ["길·화장실", "Paano pumunta sa...?", "파아노 푸문타 사", "...에 어떻게 가요?"],
      ["기타", "Masarap", "마사랍", "맛있어요"],
      ["기타", "Walang problema", "왈랑 프로블레마", "문제없어요 / 괜찮아요"]
    ]
  },
  ID: {
    label: "인도네시아어", flag: "🇮🇩",
    note: "인도네시아·발리는 '트리마 카시(고맙습니다)'와 '민타 빌(계산서)'만 외워도 편해요. 마사지 강도는 '플란-플란(천천히)'으로 말해요.",
    phrases: [
      ["인사", "Selamat siang", "슬라맛 시앙", "안녕하세요 (낮)"],
      ["인사", "Terima kasih", "트리마 카시", "고맙습니다"],
      ["인사", "Permisi", "페르미시", "실례합니다"],
      ["주문", "Ini saja", "이니 사자", "이거 주세요"],
      ["주문", "Minta air", "민타 아이르", "물 주세요"],
      ["주문", "Apa rekomendasinya?", "아빠 레코멘다시냐", "뭐를 추천하나요?"],
      ["계산", "Minta bill", "민타 빌", "계산서 주세요"],
      ["가격", "Berapa harganya?", "브라빠 하르가냐", "얼마예요?"],
      ["마사지", "Pelan-pelan, ya", "플란-플란 야", "살살 해주세요 (약하게)"],
      ["마사지", "Agak keras, ya", "아각 끄라스 야", "조금 세게 해주세요"],
      ["길·화장실", "Di mana toilet?", "디 마나 토일렛", "화장실 어디예요?"],
      ["길·화장실", "Bagaimana ke...?", "바가이마나 끄", "...에 어떻게 가요?"],
      ["기타", "Enak", "에낙", "맛있어요"],
      ["기타", "Tidak apa-apa", "띠닥 아빠 아빠", "괜찮아요"]
    ]
  },
  MY: {
    label: "말레이어", flag: "🇲🇾",
    note: "말레이시아는 영어도 잘 통하지만, '테리마 카시'와 '미나 빌'은 알아 두면 좋아요.",
    phrases: [
      ["인사", "Selamat datang", "슬라맛 다탕", "어서 오세요 / 안녕하세요"],
      ["인사", "Terima kasih", "트리마 카시", "고맙습니다"],
      ["인사", "Maaf", "마아프", "죄송합니다 / 실례합니다"],
      ["주문", "Ini sahaja", "이니 사하자", "이거 주세요"],
      ["주문", "Minta air", "민타 아이르", "물 주세요"],
      ["주문", "Apa yang anda syorkan?", "아빠 양 안다 슈르칸", "뭐를 추천하나요?"],
      ["계산", "Minta bil", "민타 빌", "계산서 주세요"],
      ["가격", "Berapa harganya?", "브라빠 하르가냐", "얼마예요?"],
      ["마사지", "Perlahan-lahan, ya", "페를라한-라한 야", "살살 해주세요 (약하게)"],
      ["마사지", "Sedikit kuat, ya", "스디낏 쿠앗 야", "조금 세게 해주세요"],
      ["길·화장실", "Di mana tandas?", "디 마나 탄다스", "화장실 어디예요?"],
      ["길·화장실", "Bagaimana nak pergi ke...?", "바가이마나 낙 페르기 끄", "...에 어떻게 가요?"],
      ["기타", "Sedap", "스답", "맛있어요"],
      ["기타", "Tiada masalah", "티아다 마살라", "문제없어요"]
    ]
  },
  JP: {
    label: "일본어", flag: "🇯🇵",
    note: "일본은 '스미마센(실례합니다)'이 만능이에요. 점심시간·라스트오더는 가게마다 달라서 들어가며 한 번 더 확인하면 좋아요.",
    phrases: [
      ["인사", "こんにちは", "곤니치와", "안녕하세요"],
      ["인사", "ありがとうございます", "아리가토오 고자이마스", "고맙습니다"],
      ["인사", "すみません", "스미마센", "실례합니다 / 죄송합니다"],
      ["주문", "これをください", "코레오 쿠다사이", "이거 주세요"],
      ["주문", "お水をください", "오미즈오 쿠다사이", "물 주세요"],
      ["주문", "おすすめは何ですか", "오스스메와 난데스카", "추천 메뉴가 뭐예요?"],
      ["계산", "お会計お願いします", "오카이케이 오네가이시마스", "계산해 주세요"],
      ["가격", "いくらですか", "이쿠라데스카", "얼마예요?"],
      ["길·화장실", "トイレはどこですか", "토이레와 도코데스카", "화장실 어디예요?"],
      ["길·화장실", "...へはどう行きますか", "...에와 도오 이키마스카", "...에 어떻게 가요?"],
      ["기타", "おいしいです", "오이시이데스", "맛있어요"],
      ["기타", "大丈夫です", "다이조오부데스", "괜찮아요"],
      ["기타", "英語のメニューはありますか", "에이고노 메뉴와 아리마스카", "영어 메뉴 있어요?"],
      ["기타", "カードは使えますか", "카아도와 츠카에마스카", "카드 되나요?"]
    ]
  },
  TW: {
    label: "중국어(대만)", flag: "🇹🇼",
    note: "대만은 번체자를 써요. '씨에씨에(고맙습니다)'와 '마이단(계산)'은 어디서나 통해요.",
    phrases: [
      ["인사", "你好", "니하오", "안녕하세요"],
      ["인사", "謝謝", "씨에씨에", "고맙습니다"],
      ["인사", "不好意思", "부하오이쓰", "실례합니다 / 죄송합니다"],
      ["주문", "我要這個", "워 야오 쩌거", "이거 주세요"],
      ["주문", "請給我水", "칭 게이 워 슈이", "물 주세요"],
      ["주문", "有什麼推薦的？", "요 싀머 투이찌엔더", "뭐를 추천하나요?"],
      ["계산", "買單", "마이단", "계산해 주세요"],
      ["가격", "多少錢？", "또샤오 치엔", "얼마예요?"],
      ["길·화장실", "洗手間在哪裡？", "시서우젠 짜이 나리", "화장실 어디예요?"],
      ["길·화장실", "怎麼去…？", "전머 취", "...에 어떻게 가요?"],
      ["기타", "好吃", "하오츠", "맛있어요"],
      ["기타", "沒關係", "메이 관시", "괜찮아요"],
      ["기타", "有中文菜單嗎？", "요 중원 차이단 마", "중국어 메뉴 있어요?"],
      ["기타", "可以刷卡嗎？", "커이 슈아카 마", "카드 되나요?"]
    ]
  },
  CN: {
    label: "중국어", flag: "🇨🇳",
    note: "중국 본토는 간체자를 써요. 메뉴는 사진을 가리키며 '쩌거(이거)'라고 하면 가장 빠릅니다.",
    phrases: [
      ["인사", "你好", "니하오", "안녕하세요"],
      ["인사", "谢谢", "씨에씨에", "고맙습니다"],
      ["인사", "不好意思", "부하오이쓰", "실례합니다 / 죄송합니다"],
      ["주문", "我要这个", "워 야오 쩌거", "이거 주세요"],
      ["주문", "请给我水", "칭 게이 워 슈이", "물 주세요"],
      ["주문", "有什么推荐的？", "요 싀머 투이찌엔더", "뭐를 추천하나요?"],
      ["계산", "买单", "마이단", "계산해 주세요"],
      ["가격", "多少钱？", "또샤오 치엔", "얼마예요?"],
      ["길·화장실", "洗手间在哪里？", "시서우젠 짜이 나리", "화장실 어디예요?"],
      ["길·화장실", "怎么去…？", "전머 취", "...에 어떻게 가요?"],
      ["기타", "好吃", "하오츠", "맛있어요"],
      ["기타", "没关系", "메이 관시", "괜찮아요"],
      ["기타", "有中文菜单吗？", "요 중원 차이단 마", "중국어 메뉴 있어요?"],
      ["기타", "可以刷卡吗？", "커이 슈아카 마", "카드 되나요?"]
    ]
  },
  EN: {
    label: "영어", flag: "🇦🇺",
    note: "호주·영어권은 짧게 말해도 잘 통하지만, 주문할 때 'Could I get ~'를 쓰면 훨씬 부드러워요. 팁은 보통 카드 결제 시 화면에서 골라요.",
    phrases: [
      ["인사", "Hello", "헬로", "안녕하세요"],
      ["인사", "Thank you", "땡큐", "고맙습니다"],
      ["인사", "Excuse me", "익스큐즈 미", "실례합니다"],
      ["주문", "I'll have this", "아일 해브 디스", "이거 주세요"],
      ["주문", "Water, please", "워터 플리즈", "물 주세요"],
      ["주문", "What do you recommend?", "왓 두 유 레코멘드", "뭐를 추천하나요?"],
      ["계산", "Check, please", "첵 플리즈", "계산서 주세요"],
      ["가격", "How much is it?", "하우 머치 이즈 잇", "얼마예요?"],
      ["길·화장실", "Where is the restroom?", "웨어 이즈 더 레스트룸", "화장실 어디예요?"],
      ["길·화장실", "How do I get to ...?", "하우 두 아이 겟 투", "...에 어떻게 가요?"],
      ["기타", "It's delicious", "잇츠 델리셔스", "맛있어요"],
      ["기타", "No worries", "노 워리즈", "괜찮아요"],
      ["기타", "Do you have a menu in Korean?", "두 유 해브 어 메뉴 인 코리안", "한국어 메뉴 있어요?"],
      ["기타", "Can I pay by card?", "캔 아이 페이 바이 카드", "카드로 결제할 수 있어요?"],
      ["기타", "Could I get it less spicy?", "쿠드 아이 겟 잇 레스 스파이시", "덜 맵게 해 주세요"]
    ]
  },
  FR: {
    label: "프랑스어", flag: "🇫🇷",
    note: "프랑스는 들어갈 때 '봉주르', 나올 때 '메르시'만 해도 인사가 돼요. 계산은 '라디시옹'이라고 하면 바로 알아들어요.",
    phrases: [
      ["인사", "Bonjour", "봉주르", "안녕하세요"],
      ["인사", "Merci", "메르시", "고맙습니다"],
      ["인사", "Excusez-moi", "엑스퀴제 무아", "실례합니다"],
      ["주문", "Je vais prendre ça", "주 베 프랑드르 사", "이거 주세요"],
      ["주문", "De l'eau, s'il vous plaît", "드 로 실 부 플레", "물 주세요"],
      ["주문", "Qu'est-ce que vous recommandez ?", "케스크 부 레코망데", "뭐를 추천하나요?"],
      ["계산", "L'addition, s'il vous plaît", "라디시옹 실 부 플레", "계산서 주세요"],
      ["가격", "C'est combien ?", "세 콩비앙", "얼마예요?"],
      ["길·화장실", "Où sont les toilettes ?", "우 송 레 투알레트", "화장실 어디예요?"],
      ["길·화장실", "Comment aller à ... ?", "코망 알레 아", "...에 어떻게 가요?"],
      ["기타", "C'est délicieux", "세 델리시외", "맛있어요"],
      ["기타", "Pas de problème", "파 드 프로블렘", "문제없어요"],
      ["기타", "Un menu en coréen, s'il vous plaît", "앙 므뉘 앙 코레앙 실 부 플레", "한국어 메뉴 주세요"],
      ["기타", "Je peux payer par carte ?", "주 푸 페이에 파르 카르트", "카드로 결제할 수 있어요?"]
    ]
  },
  IT: {
    label: "이탈리아어", flag: "🇮🇹",
    note: "이탈리아는 앉아서 먹으면 '코페르토(자릿세)'가 붙기도 해요. 바에서 서서 마시면 더 저렴합니다.",
    phrases: [
      ["인사", "Buongiorno", "부온조르노", "안녕하세요"],
      ["인사", "Grazie", "그라치에", "고맙습니다"],
      ["인사", "Mi scusi", "미 스쿠지", "실례합니다"],
      ["주문", "Prendo questo", "프렌도 퀘스토", "이거 주세요"],
      ["주문", "Acqua, per favore", "아쿠아 페르 파보레", "물 주세요"],
      ["주문", "Cosa consiglia?", "코자 콘실리아", "뭐를 추천하나요?"],
      ["계산", "Il conto, per favore", "일 콘토 페르 파보레", "계산서 주세요"],
      ["가격", "Quanto costa?", "콴토 코스타", "얼마예요?"],
      ["길·화장실", "Dov'è il bagno?", "도베 일 바뇨", "화장실 어디예요?"],
      ["길·화장실", "Come arrivo a ...?", "코메 아리보 아", "...에 어떻게 가요?"],
      ["기타", "È delizioso", "에 델리치오조", "맛있어요"],
      ["기타", "Non c'è problema", "논 체 프로블레마", "문제없어요"],
      ["기타", "Un menù in coreano, per favore", "운 메누 인 코레아노 페르 파보레", "한국어 메뉴 주세요"],
      ["기타", "Posso pagare con la carta?", "포소 파가레 콘 라 카르타", "카드로 결제할 수 있어요?"]
    ]
  },
  ES: {
    label: "스페인어", flag: "🇪🇸",
    note: "스페인은 저녁 식사가 21시 이후라 늦게까지 영업해요. 점심 '메뉴 델 디아'가 가성비 좋습니다.",
    phrases: [
      ["인사", "Hola", "올라", "안녕하세요"],
      ["인사", "Gracias", "그라시아스", "고맙습니다"],
      ["인사", "Perdón", "페르돈", "실례합니다 / 죄송합니다"],
      ["주문", "Esto, por favor", "에스토 포르 파보르", "이거 주세요"],
      ["주문", "Agua, por favor", "아과 포르 파보르", "물 주세요"],
      ["주문", "¿Qué recomienda?", "케 레코미엔다", "뭐를 추천하나요?"],
      ["계산", "La cuenta, por favor", "라 쿠엔타 포르 파보르", "계산서 주세요"],
      ["가격", "¿Cuánto cuesta?", "콴토 쿠에스타", "얼마예요?"],
      ["길·화장실", "¿Dónde está el baño?", "돈데 에스타 엘 바뇨", "화장실 어디예요?"],
      ["길·화장실", "¿Cómo llego a ...?", "코모 예고 아", "...에 어떻게 가요?"],
      ["기타", "Está delicioso", "에스타 델리시오소", "맛있어요"],
      ["기타", "No hay problema", "노 아이 프로블레마", "문제없어요"],
      ["기타", "Un menú en coreano, por favor", "운 메누 엔 코레아노 포르 파보르", "한국어 메뉴 주세요"],
      ["기타", "¿Puedo pagar con tarjeta?", "푸에도 파가르 콘 타르헤타", "카드로 결제할 수 있어요?"]
    ]
  },
  DE: {
    label: "독일어", flag: "🇩🇪",
    note: "독일은 현금만 받는 가게가 아직 있어요. 카드 가능 여부를 먼저 물어보면 안전해요.",
    phrases: [
      ["인사", "Guten Tag", "구텐 탁", "안녕하세요"],
      ["인사", "Danke", "당케", "고맙습니다"],
      ["인사", "Entschuldigung", "엔트슐디궁", "실례합니다 / 죄송합니다"],
      ["주문", "Ich nehme das", "이히 네메 다스", "이거 주세요"],
      ["주문", "Wasser, bitte", "바서 비테", "물 주세요"],
      ["주문", "Was empfehlen Sie?", "바스 엠펠렌 지", "뭐를 추천하나요?"],
      ["계산", "Die Rechnung, bitte", "디 레흐눙 비테", "계산서 주세요"],
      ["가격", "Wie viel kostet das?", "비 필 코스테트 다스", "얼마예요?"],
      ["길·화장실", "Wo ist die Toilette?", "보 이스트 디 토일레테", "화장실 어디예요?"],
      ["길·화장실", "Wie komme ich zu ...?", "비 코메 이히 추", "...에 어떻게 가요?"],
      ["기타", "Sehr lecker", "제어 레커", "맛있어요"],
      ["기타", "Kein Problem", "카인 프로블렘", "문제없어요"],
      ["기타", "Eine koreanische Speisekarte, bitte", "아이네 코레아니셰 슈파이제카르테 비테", "한국어 메뉴 주세요"],
      ["기타", "Kann ich mit Karte zahlen?", "칸 이히 미트 카르테 찰렌", "카드로 결제할 수 있어요?"]
    ]
  }
};

export const PHRASE_LANGS_BY_COUNTRY = {
  "호주": ["EN"], "미국": ["EN"], "영국": ["EN"], "캐나다": ["EN"], "뉴질랜드": ["EN"], "싱가포르": ["EN"],
  "일본": ["JP"], "태국": ["TH"], "베트남": ["VN"], "대만": ["TW"], "중국": ["CN"], "홍콩": ["CN"],
  "필리핀": ["PH"], "인도네시아": ["ID"], "말레이시아": ["MY"],
  "프랑스": ["FR"], "이탈리아": ["IT"], "스페인": ["ES"], "독일": ["DE"], "스위스": ["DE"],
  "유럽 (솅겐)": ["FR", "IT", "ES", "DE"], "유럽": ["FR", "IT", "ES", "DE"]
};

/* 도시별 날씨: 좌표/기후 참고표 (없으면 Open-Meteo 지오코딩) */
export const CITY_GEO = {
  "시드니": { lat: -33.8688, lon: 151.2093, country: "AU" },
  "카툼바": { lat: -33.7128, lon: 150.3119, country: "AU" },
  "블루마운틴": { lat: -33.7128, lon: 150.3119, country: "AU" },
  "멜버른": { lat: -37.8136, lon: 144.9631, country: "AU" },
  "골드코스트": { lat: -28.0167, lon: 153.4000, country: "AU" },
  "브리즈번": { lat: -27.4698, lon: 153.0251, country: "AU" },
  "도쿄": { lat: 35.6762, lon: 139.6503, country: "JP" },
  "오사카": { lat: 34.6937, lon: 135.5023, country: "JP" },
  "교토": { lat: 35.0116, lon: 135.7681, country: "JP" },
  "삿포로": { lat: 43.0618, lon: 141.3545, country: "JP" },
  "후쿠오카": { lat: 33.5904, lon: 130.4017, country: "JP" },
  "뉴욕": { lat: 40.7128, lon: -74.0060, country: "US" },
  "로스앤젤레스": { lat: 34.0522, lon: -118.2437, country: "US" },
  "샌프란시스코": { lat: 37.7749, lon: -122.4194, country: "US" },
  "하와이": { lat: 21.3069, lon: -157.8583, country: "US" },
  "파리": { lat: 48.8566, lon: 2.3522, country: "FR" },
  "런던": { lat: 51.5074, lon: -0.1278, country: "GB" },
  "로마": { lat: 41.9028, lon: 12.4964, country: "IT" },
  "바르셀로나": { lat: 41.3874, lon: 2.1686, country: "ES" },
  "프라하": { lat: 50.0755, lon: 14.4378, country: "CZ" },
  "방콕": { lat: 13.7563, lon: 100.5018, country: "TH" },
  "치앙마이": { lat: 18.7883, lon: 98.9853, country: "TH" },
  "푸켓": { lat: 7.8804, lon: 98.3923, country: "TH" },
  "하노이": { lat: 21.0278, lon: 105.8342, country: "VN" },
  "호치민": { lat: 10.8231, lon: 106.6297, country: "VN" },
  "다낭": { lat: 16.0544, lon: 108.2022, country: "VN" },
  "타이베이": { lat: 25.0330, lon: 121.5654, country: "TW" },
  "가오슝": { lat: 22.6273, lon: 120.3014, country: "TW" },
  "싱가포르": { lat: 1.3521, lon: 103.8198, country: "SG" },
  "서울": { lat: 37.5665, lon: 126.9780, country: "KR" },
  "부산": { lat: 35.1796, lon: 129.0756, country: "KR" },
  "제주": { lat: 33.4996, lon: 126.5312, country: "KR" },
  "인천": { lat: 37.4563, lon: 126.7052, country: "KR" },
  "강릉": { lat: 37.7519, lon: 128.8761, country: "KR" },
  "여수": { lat: 34.7604, lon: 127.6622, country: "KR" },
  "경주": { lat: 35.8562, lon: 129.2247, country: "KR" }
};

export const CLIMATE_TABLE = {
  "시드니": { tmin: [19, 19, 18, 15, 12, 10, 9, 10, 13, 15, 17, 18], tmax: [26, 26, 25, 23, 20, 18, 17, 19, 21, 23, 24, 26] },
  "카툼바": { tmin: [14, 14, 12, 9, 6, 4, 3, 4, 6, 8, 10, 12], tmax: [23, 22, 20, 17, 14, 11, 11, 13, 16, 18, 20, 22] },
  "블루마운틴": { tmin: [14, 14, 12, 9, 6, 4, 3, 4, 6, 8, 10, 12], tmax: [23, 22, 20, 17, 14, 11, 11, 13, 16, 18, 20, 22] },
  "멜버른": { tmin: [15, 15, 13, 11, 9, 7, 6, 7, 8, 9, 11, 13], tmax: [26, 26, 24, 20, 17, 14, 14, 15, 18, 20, 22, 24] },
  "골드코스트": { tmin: [22, 22, 21, 18, 15, 12, 11, 12, 14, 17, 19, 21], tmax: [29, 28, 28, 26, 23, 21, 21, 22, 24, 25, 27, 28] },
  "도쿄": { tmin: [1, 2, 5, 10, 15, 19, 23, 24, 20, 15, 9, 3], tmax: [10, 11, 14, 19, 23, 26, 30, 31, 27, 22, 17, 12] },
  "오사카": { tmin: [2, 3, 6, 11, 16, 20, 24, 25, 21, 15, 9, 4], tmax: [10, 11, 15, 20, 25, 28, 32, 33, 29, 23, 18, 12] },
  "삿포로": { tmin: [-7, -6, -2, 3, 9, 13, 18, 19, 14, 7, 1, -4], tmax: [-1, 0, 4, 11, 17, 21, 25, 26, 21, 14, 7, 1] },
  "뉴욕": { tmin: [-3, -2, 2, 7, 12, 17, 20, 19, 15, 9, 5, 0], tmax: [4, 6, 10, 17, 22, 27, 30, 29, 25, 18, 12, 7] },
  "파리": { tmin: [3, 3, 5, 7, 11, 14, 16, 16, 13, 10, 6, 4], tmax: [7, 8, 12, 16, 20, 23, 25, 25, 21, 16, 11, 8] },
  "런던": { tmin: [3, 3, 4, 6, 9, 12, 14, 14, 12, 9, 6, 4], tmax: [8, 8, 11, 14, 18, 21, 23, 23, 20, 16, 11, 8] },
  "방콕": { tmin: [21, 23, 25, 26, 26, 25, 25, 25, 25, 24, 23, 21], tmax: [33, 33, 34, 35, 34, 33, 33, 33, 32, 32, 32, 32] },
  "하노이": { tmin: [14, 16, 18, 22, 24, 26, 26, 26, 25, 22, 18, 15], tmax: [20, 21, 24, 28, 32, 33, 33, 32, 31, 29, 25, 22] },
  "타이베이": { tmin: [14, 14, 16, 19, 22, 25, 26, 26, 25, 22, 19, 15], tmax: [19, 20, 22, 26, 29, 32, 34, 34, 31, 27, 23, 20] },
  "싱가포르": { tmin: [24, 24, 25, 25, 26, 26, 26, 25, 25, 25, 24, 24], tmax: [30, 31, 32, 32, 32, 31, 31, 30, 31, 31, 30, 30] },
  "서울": { tmin: [-6, -4, 2, 8, 13, 18, 22, 22, 17, 10, 3, -3], tmax: [2, 5, 11, 18, 23, 27, 29, 30, 26, 20, 12, 5] },
  "부산": { tmin: [-1, 1, 5, 10, 14, 18, 22, 23, 19, 13, 7, 1], tmax: [8, 10, 14, 19, 23, 26, 29, 30, 26, 22, 16, 10] },
  "제주": { tmin: [1, 2, 6, 11, 15, 19, 23, 24, 20, 14, 8, 3], tmax: [8, 9, 13, 18, 22, 26, 29, 30, 26, 21, 15, 10] }
};

export function seasonalEstimate(cityLabel, month, lat) {
  const key = Object.keys(CLIMATE_TABLE).find(k => String(cityLabel || "").includes(k));
  if (key) {
    const t = CLIMATE_TABLE[key];
    return { min: t.tmin[month], max: t.tmax[month] };
  }
  const absLat = Math.abs(typeof lat === "number" ? lat : 37);
  const hemi = (typeof lat === "number" ? lat : 37) >= 0 ? 1 : -1;
  const mean = 28 - 0.42 * absLat;
  const amp = Math.min(13, 0.22 * absLat + 3);
  const mid = mean + Math.cos(((month + 0.5) - 6.5) / 12 * Math.PI * 2) * amp * hemi;
  return { min: Math.round(mid - 4), max: Math.round(mid + 4) };
}

/* 폭염 기준은 '그날 체감온도(최고)' 30°C 이상 — 예보에 apparent_temperature가 없으면 추정 */
export const HEATWAVE_APPARENT = 30;
export function apparentFromDry(maxT, minT) {
  const mx = Number(maxT);
  if (!isFinite(mx)) return null;
  const mn = Number(minT);
  if (mx >= 27) return Math.round(mx + 3);   // 한국·동남아 여름철 높은 습도 반영
  if (mx >= 20) return Math.round(mx + 2);
  if (mx >= 10) return Math.round(mx);
  if (mx >= 0) return Math.round(mx - 1);
  return Math.round(mx - 2);
}

export function outfitFor(minT, maxT, rainProb, apparentMaxT) {
  const feelsMax = typeof apparentMaxT === "number" && isFinite(apparentMaxT) ? apparentMaxT : maxT;
  let base;
  if (feelsMax >= HEATWAVE_APPARENT) base = "민소매·반팔·린넨 + 반바지, 모자·선글라스·쿨링타월 (체감 폭염)";
  else if (maxT >= 30) base = "반팔·린넨 + 반바지, 모자·선글라스 필수";
  else if (maxT >= 26) base = "반팔·얇은 셔츠 + 반바지/면바지";
  else if (maxT >= 22) base = "반팔·얇은 긴팔 + 가벼운 겉옷";
  else if (maxT >= 17) base = "맨투맨·얇은 니트 + 가디건";
  else if (maxT >= 11) base = "니트 + 자켓·트렌치, 도톰한 바지";
  else if (maxT >= 4) base = "기모 이너 + 코트·경량 패딩";
  else base = "히트텍 상하의 + 패딩 + 목도리·장갑";
  if (maxT - minT >= 9) base += " · 벗기 쉬운 레이어드";
  if ((rainProb || 0) >= 50) base += " + 접이식 우산·방수 신발";
  return base;
}

/* =====================================================================
   예시 여행: 🇦🇺 호주 시드니·블루마운틴 4박 5일 (au-sydney-4n5d)
   ===================================================================== */
export function buildAustraliaSample() {
  const preset = getCountryPreset("호주");
  const days = [
    {
      day: 1, date: "2027-02-13", label: "1일차 (토)", subtitle: "인천 → 시드니 · 서큘러키",
      city: "Sydney", cityLabel: "시드니", area: "시드니", areaDetail: "서큘러키 · 더록스",
      planBTitle: "지연·결항 플랜 B",
      planBDesc: "출발이 지연되면 첫날 일정은 호텔 체크인과 더록스 늦은 저녁만 남기고, 오페라하우스 투어를 둘째 날 오후로 옮기세요. 공항철도는 24시간 운행이라 심야 도착도 괜찮습니다.",
      items: [
        { id: "au1-1", time: "09:05", place: "인천공항 → 시드니공항 (KE401)", fromPlace: "인천공항", toPlace: "시드니공항", stay: "탑승 10시간 20분", moveMode: "대한항공 KE401 직항", moveMin: 620, moveCost: 0, costTotal: 1200000, badges: ["예매 완료", "ETA 승인 필요"], lat: -33.9399, lng: 151.1753, mapUrl: "https://map.naver.com/p/search/%EC%8B%9C%EB%93%9C%EB%8B%88%20%EA%B3%B5%ED%95%AD", memo: "인천 T2 06:35 카운터 마감 · 도착 21:25(시드니 현지) · 기내에서 호주 입국신고서 작성" },
        { id: "au1-2", time: "21:40", place: "입국심사 · ETA 확인 · 세관", stay: "40분", moveMode: "도보", moveMin: 0, moveCost: 0, costTotal: 0, badges: ["ETA 자동 조회", "음식물 신고"], lat: -33.9399, lng: 151.1753, mapUrl: "https://map.naver.com/p/search/%EC%8B%9C%EB%93%9C%EB%8B%88%20%EA%B3%B5%ED%95%AD", memo: "여권으로 ETA 자동 조회 · 라면 분말·견과·목재 소품은 반드시 신고 (미신고 과태료)" },
        { id: "au1-3", time: "22:30", place: "시드니공항 → 센트럴 (Airport Link)", fromPlace: "시드니공항", toPlace: "센트럴역", stay: "이동 25분", moveMode: "Airport Link T8", moveMin: 25, moveCost: 40000, costTotal: 40000, badges: ["24시간 운행", "컨택리스 태그"], lat: -33.8830, lng: 151.2070, mapUrl: "https://map.naver.com/p/search/Sydney%20Central%20Station", memo: "2인 왕복 기준 · 해외결제 카드나 Opal 카드로 태그" },
        { id: "au1-4", time: "23:10", place: "호텔 체크인 (서큘러키 하버뷰)", stay: "4박", moveMode: "센트럴역 도보·트램 10분", moveMin: 10, moveCost: 6000, costTotal: 1120000, badges: ["예약 완료", "4박"], lat: -33.8614, lng: 151.2108, mapUrl: "https://map.naver.com/p/search/Circular%20Quay%20Sydney", memo: "오페라하우스 도보 8분 · 조식 불포함 · 24시간 프런트" },
        { id: "au1-5", time: "23:45", place: "더록스 늦은 저녁 (Pancakes on the Rocks)", stay: "체류 50분", moveMode: "도보 6분", moveMin: 6, moveCost: 0, costTotal: 48000, badges: ["24시간 영업", "현지 인기"], lat: -33.8597, lng: 151.2090, mapUrl: "https://map.naver.com/p/search/Pancakes%20on%20the%20Rocks", memo: "비프립+버터밀크 팬케이크 · 첫날은 가볍게", menus: [{ name: "버터밀크 팬케이크", price: 19000, qty: 1 }, { name: "비프 립", price: 29000, qty: 1 }, { name: "커피", price: 5500, qty: 0 }] }
      ]
    },
    {
      day: 2, date: "2027-02-14", label: "2일차 (일)", subtitle: "오페라하우스 · 하버브리지 · 와이니어드",
      city: "Sydney", cityLabel: "시드니", area: "시드니", areaDetail: "서큘러키 · 와이니어드 · 달링하버",
      planBTitle: "비·강풍 플랜 B",
      planBDesc: "비가 오면 오페라하우스 내부 투어와 시드니 현대미술관(MCA)·호주박물관으로 바꾸고, 와이니어드 페리 대신 기차로 밀슨스포인트를 다녀오세요.",
      items: [
        { id: "au2-1", time: "08:40", place: "The Grounds of the City 브런치 (CBD)", stay: "체류 60분", moveMode: "도보·트램 12분", moveMin: 12, moveCost: 6000, costTotal: 42000, badges: ["08:00 오픈", "주말 대기"], lat: -33.8688, lng: 151.2073, mapUrl: "https://map.naver.com/p/search/The%20Grounds%20of%20the%20City", memo: "주말엔 20~30분 대기 · 카운터 주문", menus: [{ name: "에그 베네딕트", price: 23000, qty: 1 }, { name: "플랫화이트", price: 6500, qty: 2 }, { name: "프렌치 토스트", price: 21000, qty: 0 }] },
        { id: "au2-2", time: "10:00", place: "시드니 오페라하우스 가이드 투어", stay: "체류 75분", moveMode: "도보 10분", moveMin: 10, moveCost: 0, costTotal: 60000, badges: ["1시간 투어", "온라인 예약 권장"], lat: -33.8568, lng: 151.2153, mapUrl: "https://map.naver.com/p/search/Sydney%20Opera%20House", memo: "2인 60,000원 상당(AUD 45×2) · 한국어 오디오가이드 없음 · 실내는 냉방 강함" },
        { id: "au2-3", time: "11:40", place: "로열 보태닉 가든 산책", stay: "체류 50분", moveMode: "도보 5분", moveMin: 5, moveCost: 0, costTotal: 0, badges: ["무료", "하버뷰"], lat: -33.8640, lng: 151.2153, mapUrl: "https://map.naver.com/p/search/Royal%20Botanic%20Garden", memo: "미세스 맥쿼리 포인트에서 하버브리지 사진 스팟" },
        { id: "au2-4", time: "12:50", place: "오페라바 점심 (Opera Bar)", stay: "체류 60분", moveMode: "도보 8분", moveMin: 8, moveCost: 0, costTotal: 68000, badges: ["하버뷰", "예약 없이 입장"], lat: -33.8573, lng: 151.2150, mapUrl: "https://map.naver.com/p/search/Opera%20Bar%20Sydney", memo: "야외석은 햇빛 강함 · 선크림 필수", menus: [{ name: "피시앤칩스", price: 32000, qty: 1 }, { name: "시저 샐러드", price: 24000, qty: 1 }, { name: "스파클링", price: 12000, qty: 0 }] },
        { id: "au2-5", time: "14:30", place: "하버브리지 파이론 룩아웃", stay: "체류 45분", moveMode: "도보 15분", moveMin: 15, moveCost: 0, costTotal: 30000, badges: ["전망대", "10:00~17:00"], lat: -33.8523, lng: 151.2108, mapUrl: "https://map.naver.com/p/search/Pylon%20Lookout", memo: "브리지 등반(BridgeClimb)보다 가볍고 저렴한 전망대" },
        { id: "au2-6", time: "15:40", place: "서큘러키 → 와이니어드 페리", fromPlace: "서큘러키 선착장", toPlace: "와이니어드 선착장", stay: "탑승 15분", moveMode: "Sydney Ferries F3", moveMin: 15, moveCost: 16000, costTotal: 16000, badges: ["오페라하우스 뷰", "Opal 태그"], lat: -33.8577, lng: 151.2108, mapUrl: "https://map.naver.com/p/search/Circular%20Quay%20Wharf", memo: "2인 편도 · 뱃머리 왼쪽 좌석이 오페라하우스 사진 최고" },
        { id: "au2-7", time: "16:10", place: "와이니어드 · 밀슨스포인트 산책 (루나파크)", stay: "체류 70분", moveMode: "도보", moveMin: 10, moveCost: 0, costTotal: 0, badges: ["무료", "하버 전망"], lat: -33.8472, lng: 151.2107, mapUrl: "https://map.naver.com/p/search/Wendys%20Secret%20Garden", memo: "웬디스 시크릿 가든에서 하버브리지 정면 뷰" },
        { id: "au2-8", time: "17:30", place: "와이니어드 → 서큘러키 페리 (복귀)", fromPlace: "와이니어드 선착장", toPlace: "서큘러키 선착장", stay: "탑승 15분", moveMode: "Sydney Ferries F3", moveMin: 15, moveCost: 16000, costTotal: 16000, badges: ["석양 시간", "Opal 태그"], lat: -33.8610, lng: 151.2050, mapUrl: "https://map.naver.com/p/search/Milsons%20Point", memo: "2월 일몰은 19:50경 · 배 위에서 노을 보기 좋아요" },
        { id: "au2-9", time: "18:30", place: "달링하버 야경 산책", stay: "체류 40분", moveMode: "트램 L1", moveMin: 15, moveCost: 6000, costTotal: 6000, badges: ["야경", "무료 산책"], lat: -33.8735, lng: 151.2010, mapUrl: "https://map.naver.com/p/search/Darling%20Harbour", memo: "피어마켓 방향 불꽃·버스커 공연 자주 있음" },
        { id: "au2-10", time: "19:20", place: "달링하버 저녁 (Hurricane's Grill)", stay: "체류 80분", moveMode: "도보 5분", moveMin: 5, moveCost: 0, costTotal: 95000, badges: ["립 인기", "예약 권장"], lat: -33.8741, lng: 151.2025, mapUrl: "https://map.naver.com/p/search/Hurricanes%20Grill%20Darling%20Harbour", memo: "주말 저녁은 대기 길어요 · 19시 전 입장 추천", menus: [{ name: "포크 립 하프", price: 45000, qty: 1 }, { name: "스테이크", price: 42000, qty: 1 }, { name: "감자 사이드", price: 8000, qty: 1 }] }
      ]
    },
    {
      day: 3, date: "2027-02-15", label: "3일차 (월)", subtitle: "블루마운틴 · 카툼바 · 르우라",
      city: "Katoomba", cityLabel: "카툼바", area: "블루마운틴", areaDetail: "Three Sisters · 르우라",
      planBTitle: "비·안개 플랜 B",
      planBDesc: "산악 안개가 짙으면 Three Sisters 전망 대신 Scenic World 실내 전시와 르우라 마을 카페·빈티지숍 위주로 돌고, 15시 기차로 일찍 복귀하세요. 기차는 1시간 간격이라 시간표 확인 필수.",
      items: [
        { id: "au3-1", time: "07:10", place: "호텔 → 센트럴역", stay: "이동 20분", moveMode: "도보·트램", moveMin: 20, moveCost: 6000, costTotal: 6000, badges: ["이동"], lat: -33.8830, lng: 151.2070, mapUrl: "https://map.naver.com/p/search/Sydney%20Central%20Station", memo: "플랫폼 5~7번 Blue Mountains Line · 기차 안 화장실 있음" },
        { id: "au3-2", time: "07:45", place: "센트럴 → 카툼바 (Blue Mountains Line)", fromPlace: "센트럴역", toPlace: "카툼바역", stay: "탑승 2시간", moveMode: "NSW TrainLink", moveMin: 120, moveCost: 22000, costTotal: 22000, badges: ["왕복 22,000원", "Opal 태그"], lat: -33.7128, lng: 150.3119, mapUrl: "https://map.naver.com/p/search/Katoomba%20Station", memo: "2인 왕복 기준 금액 · 창가 오른쪽이 산 풍경" },
        { id: "au3-3", time: "10:10", place: "Scenic World (스카이웨이·레일웨이·케이블웨이)", stay: "체류 2시간", moveMode: "카툼바역 도보·686번 버스", moveMin: 15, moveCost: 8000, costTotal: 110000, badges: ["온라인 예약 권장", "09:00~17:00"], lat: -33.7290, lng: 150.3010, mapUrl: "https://map.naver.com/p/search/Scenic%20World%20Katoomba", memo: "2인 패스 · 레일웨이는 경사 52도라 심장 약하면 스카이웨이 추천" },
        { id: "au3-4", time: "12:20", place: "카툼바 마을 점심 (The Yellow Deli)", stay: "체류 55분", moveMode: "도보 6분", moveMin: 6, moveCost: 0, costTotal: 45000, badges: ["월요일 영업", "독특한 인테리어"], lat: -33.7120, lng: 150.3120, mapUrl: "https://map.naver.com/p/search/The%20Yellow%20Deli%20Katoomba", memo: "나무로 지은 동화 같은 매장 · 샌드위치·수프", menus: [{ name: "델리 샌드위치", price: 21000, qty: 1 }, { name: "수프", price: 16000, qty: 1 }, { name: "핫초코", price: 8000, qty: 1 }] },
        { id: "au3-5", time: "13:30", place: "에코포인트 · Three Sisters 전망대", stay: "체류 70분", moveMode: "도보 20분", moveMin: 20, moveCost: 0, costTotal: 0, badges: ["무료", "절경"], lat: -33.7320, lng: 150.3120, mapUrl: "https://map.naver.com/p/search/Three%20Sisters%20Echo%20Point", memo: "계단 내려가는 길 있음 · 운동화 필수, 산 위는 5°C가량 시원" },
        { id: "au3-6", time: "14:50", place: "르우라 마을 산책 & 카페", stay: "체류 60분", moveMode: "686번 버스 12분", moveMin: 12, moveCost: 6000, costTotal: 24000, badges: ["빈티지숍", "조용한 마을"], lat: -33.7170, lng: 150.3300, mapUrl: "https://map.naver.com/p/search/Leura%20Mall", memo: "르우라 몰 골목 카페에서 쉬고 기념품", menus: [{ name: "플랫화이트", price: 6500, qty: 2 }, { name: "스콘", price: 6000, qty: 1 }] },
        { id: "au3-7", time: "16:20", place: "카툼바 → 센트럴 (복귀 기차)", fromPlace: "카툼바역", toPlace: "센트럴역", stay: "탑승 2시간", moveMode: "NSW TrainLink", moveMin: 120, moveCost: 0, costTotal: 0, badges: ["1시간 간격", "저녁 혼잡"], lat: -33.7128, lng: 150.3119, mapUrl: "https://map.naver.com/p/search/Katoomba%20Station", memo: "왕복권으로 복귀 · 놓치면 17:20 다음 열차" },
        { id: "au3-8", time: "19:00", place: "더록스 펍 저녁 (The Australian Hotel)", stay: "체류 80분", moveMode: "센트럴역 도보·트램 15분", moveMin: 15, moveCost: 6000, costTotal: 58000, badges: ["월요일 영업", "펍 분위기"], lat: -33.8597, lng: 151.2080, mapUrl: "https://map.naver.com/p/search/The%20Australian%20Heritage%20Hotel", memo: "캥거루·에뮤 피자로 유명한 펍 · 주문은 카운터", menus: [{ name: "캥거루 피자", price: 26000, qty: 1 }, { name: "에뮤 피자", price: 26000, qty: 1 }, { name: "맥주", price: 9000, qty: 0 }] }
      ]
    },
    {
      day: 4, date: "2027-02-16", label: "4일차 (화)", subtitle: "본다이 → 쿠지 · 서리힐스 · 뉴타운",
      city: "Sydney", cityLabel: "시드니", area: "시드니", areaDetail: "본다이 · 쿠지 · 서리힐스",
      planBTitle: "폭염·강풍 플랜 B",
      planBDesc: "기온이 32°C를 넘거나 바람이 강하면 본다이→쿠지 6km 해안 산책을 버스 이동으로 바꾸고, 서리힐스 브런치와 뉴타운 실내 위주로 돌아요. 해수욕은 수영 금지 표지판을 꼭 확인하세요.",
      items: [
        { id: "au4-1", time: "08:20", place: "호텔 → 본다이 비치 (333번 버스)", stay: "이동 35분", moveMode: "버스 333", moveMin: 35, moveCost: 8000, costTotal: 8000, badges: ["Opal 태그", "출근 시간 혼잡"], lat: -33.8908, lng: 151.2743, mapUrl: "https://map.naver.com/p/search/Bondi%20Beach", memo: "2인 편도 · 서큘러키에서 333번이 가장 빠름" },
        { id: "au4-2", time: "09:00", place: "본다이 비치 산책 · 서퍼 구경", stay: "체류 60분", moveMode: "도보", moveMin: 15, moveCost: 0, costTotal: 0, badges: ["무료", "자외선 매우 강함"], lat: -33.8908, lng: 151.2743, mapUrl: "https://map.naver.com/p/search/Bondi%20Beach", memo: "선크림 SPF50 수시로 바르기 · 남쪽 아이스버그 수영장도 포토스팟" },
        { id: "au4-3", time: "10:10", place: "본다이 → 쿠지 해안 산책 (6km)", fromPlace: "본다이 비치", toPlace: "쿠지 비치", stay: "산책 2시간 10분", moveMode: "도보 (Bondi to Coogee Walk)", moveMin: 130, moveCost: 0, costTotal: 0, badges: ["6km", "물 필수"], lat: -33.9030, lng: 151.2680, mapUrl: "https://map.naver.com/p/search/Bondi%20to%20Coogee%20Walk", memo: "타마라마·브론테 해변 지나 가장 경치 좋은 구간 · 물 2L 준비" },
        { id: "au4-4", time: "12:40", place: "쿠지 비치 점심 (Coogee Pavilion)", stay: "체류 70분", moveMode: "도보 3분", moveMin: 3, moveCost: 0, costTotal: 72000, badges: ["화요일 영업", "비치뷰"], lat: -33.9208, lng: 151.2583, mapUrl: "https://map.naver.com/p/search/Coogee%20Pavilion", memo: "루프탑은 예약 권장 · 주중 점심은 여유로움", menus: [{ name: "그릴드 피시", price: 36000, qty: 1 }, { name: "버거", price: 26000, qty: 1 }, { name: "주스", price: 10000, qty: 0 }] },
        { id: "au4-5", time: "14:20", place: "쿠지 → 서리힐스 (버스)", fromPlace: "쿠지 비치", toPlace: "서리힐스", stay: "이동 35분", moveMode: "버스 373·M10", moveMin: 35, moveCost: 8000, costTotal: 8000, badges: ["Opal 태그"], lat: -33.8920, lng: 151.2060, mapUrl: "https://map.naver.com/p/search/Surry%20Hills", memo: "2인 편도 · 환승은 Opal 자동 적용" },
        { id: "au4-6", time: "15:10", place: "서리힐스 카페 (Bills Surry Hills)", stay: "체류 60분", moveMode: "도보 5분", moveMin: 5, moveCost: 0, costTotal: 34000, badges: ["리코타 핫케이크", "웨이팅"], lat: -33.8915, lng: 151.2108, mapUrl: "https://map.naver.com/p/search/Bills%20Surry%20Hills", memo: "리코타 핫케이크가 시그니처 · 한국어 메뉴 없음", menus: [{ name: "리코타 핫케이크", price: 22000, qty: 1 }, { name: "플랫화이트", price: 6000, qty: 2 }] },
        { id: "au4-7", time: "16:40", place: "뉴타운 킹스트리트 산책 (빈티지숍)", stay: "체류 80분", moveMode: "기차 10분", moveMin: 15, moveCost: 6000, costTotal: 6000, badges: ["빈티지숍", "스트리트 아트"], lat: -33.8960, lng: 151.1790, mapUrl: "https://map.naver.com/p/search/King%20Street%20Newtown", memo: "서리힐스에서 기차 한 정거장 · LP숍·빈티지 옷가게 구경" },
        { id: "au4-8", time: "18:30", place: "뉴타운 저녁 (Mary's Newtown)", stay: "체류 80분", moveMode: "도보 6분", moveMin: 6, moveCost: 0, costTotal: 56000, badges: ["화요일 영업", "버거·맥주"], lat: -33.8987, lng: 151.1796, mapUrl: "https://map.naver.com/p/search/Marys%20Newtown", memo: "현금 결제 선호 · 버거 2개+감자튀김", menus: [{ name: "치즈버거", price: 21000, qty: 2 }, { name: "감자튀김", price: 9000, qty: 1 }, { name: "수제 맥주", price: 9000, qty: 0 }] }
      ]
    },
    {
      day: 5, date: "2027-02-17", label: "5일차 (수)", subtitle: "맨리 · CBD → 인천",
      city: "Sydney", cityLabel: "시드니", area: "시드니", areaDetail: "맨리 · CBD · 공항",
      planBTitle: "귀국일 지연 플랜 B",
      planBDesc: "페리 결항이나 쇼핑이 길어지면 맨리를 건너뛰고 13시까지 CBD에서 점심·기념품을 끝낸 뒤 15:30 공항철도로 이동하세요. 국제선은 출발 3시간 전 도착을 권장합니다.",
      items: [
        { id: "au5-1", time: "08:00", place: "체크아웃 · 짐 보관", stay: "30분", moveMode: "프런트", moveMin: 0, moveCost: 0, costTotal: 0, badges: ["11:00 정규 체크아웃", "짐 보관 무료"], lat: -33.8614, lng: 151.2108, mapUrl: "https://map.naver.com/p/search/Circular%20Quay%20Sydney", memo: "맨리 다녀온 뒤 14시에 짐 찾고 공항으로" },
        { id: "au5-2", time: "08:40", place: "서큘러키 → 맨리 페리 (F1)", fromPlace: "서큘러키 선착장", toPlace: "맨리 선착장", stay: "탑승 30분", moveMode: "Sydney Ferries F1", moveMin: 30, moveCost: 18000, costTotal: 18000, badges: ["오페라하우스 뷰", "출근 시간대"], lat: -33.8577, lng: 151.2108, mapUrl: "https://map.naver.com/p/search/Manly%20Ferry", memo: "2인 편도 · 30분 항해, 뱃머리 자리 추천" },
        { id: "au5-3", time: "09:20", place: "맨리 비치 산책 & 카페 아침", stay: "체류 100분", moveMode: "도보 8분", moveMin: 8, moveCost: 0, costTotal: 38000, badges: ["서핑 비치", "카페"], lat: -33.7969, lng: 151.2840, mapUrl: "https://map.naver.com/p/search/Manly%20Beach", memo: "북쪽 코스타 걸어 셸리 비치까지 20분 · 유모차도 가능한 평지", menus: [{ name: "아보카도 토스트", price: 18000, qty: 1 }, { name: "플랫화이트", price: 6500, qty: 2 }, { name: "주스", price: 8000, qty: 0 }] },
        { id: "au5-4", time: "11:20", place: "맨리 → 서큘러키 페리 (복귀)", fromPlace: "맨리 선착장", toPlace: "서큘러키 선착장", stay: "탑승 30분", moveMode: "Sydney Ferries F1", moveMin: 30, moveCost: 18000, costTotal: 18000, badges: ["Opal 태그"], lat: -33.7969, lng: 151.2840, mapUrl: "https://map.naver.com/p/search/Manly%20Wharf", memo: "2인 편도 · 12시 이전 배를 타야 오후 일정이 편해요" },
        { id: "au5-5", time: "12:20", place: "QVB · CBD 기념품 쇼핑", stay: "체류 70분", moveMode: "도보 5분", moveMin: 5, moveCost: 0, costTotal: 70000, badges: ["면세 가능", "영수증 보관"], lat: -33.8704, lng: 151.2069, mapUrl: "https://map.naver.com/p/search/Queen%20Victoria%20Building", memo: "호주 과자·티·오팔 소품 · 300호주달러 이상이면 출국장 TRS 환급 신청" },
        { id: "au5-6", time: "14:00", place: "CBD 점심 (Chat Thai Westfield)", stay: "체류 60분", moveMode: "도보 6분", moveMin: 6, moveCost: 0, costTotal: 46000, badges: ["수요일 영업", "빠른 회전"], lat: -33.8695, lng: 151.2069, mapUrl: "https://map.naver.com/p/search/Chat%20Thai%20Westfield", memo: "공항 가기 전 든든하게 · 팟타이·그린커리", menus: [{ name: "팟타이", price: 19000, qty: 1 }, { name: "그린커리", price: 21000, qty: 1 }, { name: "타이 아이스티", price: 6000, qty: 0 }] },
        { id: "au5-7", time: "16:00", place: "서큘러키 → 시드니공항 (Airport Link)", fromPlace: "서큘러키역", toPlace: "시드니공항", stay: "이동 25분", moveMode: "Airport Link T8", moveMin: 25, moveCost: 40000, costTotal: 40000, badges: ["출발 3시간 전", "Opal 태그"], lat: -33.9399, lng: 151.1753, mapUrl: "https://map.naver.com/p/search/Sydney%20Airport", memo: "2인 편도 · 국제선 터미널은 마지막 역" },
        { id: "au5-8", time: "18:00", place: "출국 수속 · TRS 환급 · 면세점", stay: "2시간 30분", moveMode: "도보", moveMin: 0, moveCost: 0, costTotal: 0, badges: ["TRS 환급", "액체류 규정"], lat: -33.9399, lng: 151.1753, mapUrl: "https://map.naver.com/p/search/Sydney%20Airport", memo: "TRS는 1층 환급 데스크에서 영수증·여권 제시 · 100ml 액체 규정 확인" },
        { id: "au5-9", time: "21:50", place: "시드니공항 → 인천공항 (KE402)", fromPlace: "시드니공항", toPlace: "인천공항", stay: "탑승 10시간 50분", moveMode: "대한항공 KE402", moveMin: 650, moveCost: 0, costTotal: 1200000, badges: ["야간 비행", "기내 수면"], lat: -33.9399, lng: 151.1753, mapUrl: "https://map.naver.com/p/search/%EC%9D%B8%EC%B2%9C%EA%B3%B5%ED%95%AD", memo: "다음날 05:40 인천 도착 · 공항버스 첫차 06:10" }
      ]
    }
  ];
  return {
    meta: {
      title: "🇦🇺 호주 시드니·블루마운틴 4박 5일",
      destination: "호주 (시드니 · 블루마운틴 · 본다이)",
      startDate: "2027-02-13",
      endDate: "2027-02-17",
      travelers: 2,
      tripType: "overseas",
      country: "호주",
      countryCode: "AU",
      sampleTrip: true,
      themeColor: "#0284c7",
      note: "ETA 사전 승인 · 여권 6개월 · O형 3핀 어댑터 반영"
    },
    days,
    expenses: [
      { id: "x-eta", category: "기타", name: "호주 ETA 2인 (AUD 20×2)", amount: 40000, status: "예정", manual: true },
      { id: "x-esim", category: "기타", name: "eSIM 2인 30GB", amount: 30000, status: "예정", manual: true },
      { id: "x-ins", category: "기타", name: "여행자보험 2인 (5일)", amount: 40000, status: "예정", manual: true }
    ],
    weather: buildOverseasWeatherSeed(days, preset),
    bookingAlerts: [
      { id: "au-a1", title: "호주 ETA 신청·승인 확인", datetime: "2027-01-16T10:00", displayTime: "2027.01.16(토) 10:00", desc: "Australian ETA 앱 · AUD 20 · 승인 메일 저장", offsets: ["1d", "1h"] },
      { id: "au-a2", title: "오페라하우스 투어 · Scenic World 예약", datetime: "2027-01-25T20:00", displayTime: "2027.01.25(월) 20:00", desc: "주말·설 연휴 시간대 마감 빠름", offsets: ["1d", "1h"] },
      { id: "au-a3", title: "여행자보험 가입 · eSIM 구매", datetime: "2027-02-01T20:00", displayTime: "2027.02.01(월) 20:00", desc: "출발 12일 전 · eSIM은 출발일에 설치", offsets: ["1d", "1h"] },
      { id: "au-a4", title: "여권 유효기간 최종 확인", datetime: "2027-02-06T20:00", displayTime: "2027.02.06(토) 20:00", desc: "출발 1주 전 · 6개월 이상 남았는지 재확인", offsets: ["1d", "10m"] }
    ],
    checklist: buildOverseasChecklist(preset),
    members: [],
    joinRequests: []
  };
}

export const AUSTRALIA_SAMPLE = buildAustraliaSample();

export function getSampleTrip(syncId) {
  if (syncId === "au-sydney-4n5d") return structuredClone(AUSTRALIA_SAMPLE);
  return null;
}

export const SAMPLE_TRIP_LIST = [
  { syncId: "au-sydney-4n5d", title: "🇦🇺 호주 시드니·블루마운틴 4박 5일", startDate: "2027-02-13", endDate: "2027-02-17", locked: false }
];