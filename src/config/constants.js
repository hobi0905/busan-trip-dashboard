// @module src/config/constants.js
// 앱 전역 상수 데이터 — 기본 일정, 저장 키, 지도·장소·경비·포장·혜택 표
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

export const DEFAULT_DATA = {
  meta: {
    title: "부산 2박 3일 뚜벅이 여행",
    destination: "부산 (광안리 · 해운대 · 전포 · 남포동)",
    startDate: "2027-01-31",
    endDate: "2027-02-02",
    travelers: 2,
    note: "이재모피자·이가네 떡볶이 일요일 휴무 반영 동선"
  },
  days: [
    {
      day: 1, date: "2027-01-31", label: "1일차 (일)", subtitle: "숭의→광명→부산역→광안리",
      planBTitle: "우천·한파 플랜 B: 해운대 대신 실내·온천 코스",
      planBDesc: "비나 강풍이 심하면 해변 산책 대신 호텔 아쿠아 펠리스 21층 스카이전망대·해수온천·찜질방(24시간)으로 전환하세요. 저녁 다리집은 택시(5분)로 이동하면 비를 거의 맞지 않습니다.",
      items: [
        { id: "d1-1", time: "08:11", place: "숭의역 → 광명역", fromPlace: "숭의역", toPlace: "광명역", stay: "이동 80분", moveMode: "수인분당선→1호선", moveMin: 80, moveCost: 4900, costTotal: 4900, badges: ["출발"], mapUrl: "https://map.naver.com/p/search/%EA%B4%91%EB%AA%85%EC%97%AD", memo: "09:31 광명역 도착 후 KTX 승강장 이동" },
        { id: "d1-2", time: "10:17", place: "광명역 → 부산역 (KTX 25)", fromPlace: "광명역", toPlace: "부산역", stay: "탑승 149분", moveMode: "KTX 일반실", moveMin: 149, moveCost: 104400, costTotal: 104400, badges: ["예매 필수", "12/31 오픈"], lat: 35.1152, lng: 129.0422, mapUrl: "https://map.naver.com/p/search/%EB%B6%80%EC%82%B0%EC%97%AD", memo: "12:46 부산역 도착 · 순방향 2인 연석 (유아동반석 앞뒤칸·4인석 제외)" },
        { id: "d1-3", time: "12:55", place: "본전돼지국밥", stay: "체류 45분", moveMode: "부산역 6번 출구 도보 3분", moveMin: 3, moveCost: 0, costTotal: 22000, badges: ["일요일 영업", "08:40~21:00"], lat: 35.1165, lng: 129.0432, mapUrl: "https://map.naver.com/p/search/%EB%B3%B8%EC%A0%84%EB%8F%BC%EC%A7%80%EA%B5%AD%EB%B0%A5", memo: "돼지국밥 11,000원×2 · 캐리어 동반 가능", menus: [{ name: "돼지국밥", price: 11000, qty: 2 }, { name: "수육백반", price: 14000, qty: 0 }, { name: "내장국밥", price: 11000, qty: 0 }, { name: "순대국밥", price: 11000, qty: 0 }] },
        { id: "d1-4", time: "14:35", place: "호텔 아쿠아 펠리스 체크인", stay: "체크인 15:00", moveMode: "41번 버스 (부산역→광안리)", moveMin: 44, moveCost: 3100, costTotal: 211411, badges: ["예약 완료", "광안대교 정면뷰"], lat: 35.1538, lng: 129.1190, mapUrl: "https://map.naver.com/p/search/%ED%98%B8%ED%85%94%20%EC%95%84%EC%BF%A0%EC%95%84%20%ED%8E%A0%EB%A6%AC%EC%8A%A4", memo: "디럭스 오션뷰 더블 2박 · 1/24 모임통장 카드 결제 예정" },
        { id: "d1-5", time: "15:40", place: "카페 차선책 (광안리)", stay: "체류 60분", moveMode: "호텔 도보 3분", moveMin: 3, moveCost: 0, costTotal: 13000, badges: ["연중무휴", "11:00~22:00"], lat: 35.1533, lng: 129.1186, mapUrl: "https://map.naver.com/p/search/%EC%B0%A8%EC%84%A0%EC%B1%85%20%EA%B4%91%EC%95%88%EB%A6%AC", memo: "3층 한옥 오션뷰 · 16시 전 착석 추천", menus: [{ name: "아메리카노", price: 5500, qty: 1 }, { name: "인절미라떼", price: 7500, qty: 1 }, { name: "카페라떼", price: 6000, qty: 0 }, { name: "글루텐프리 갸또", price: 7500, qty: 0 }] },
        { id: "d1-6", time: "17:40", place: "다리집 (남천동 떡볶이)", stay: "체류 50분", moveMode: "도보 20분 (택시 5분)", moveMin: 20, moveCost: 0, costTotal: 22200, badges: ["일요일 영업", "11:30~20:50"], lat: 35.1436, lng: 129.1103, mapUrl: "https://map.naver.com/p/search/%EB%8B%A4%EB%A6%AC%EC%A7%91", memo: "일요일 휴무 대체 노포 떡볶이", menus: [{ name: "떡볶이", price: 6000, qty: 1 }, { name: "오징어튀김", price: 6500, qty: 1 }, { name: "국물어묵", price: 5700, qty: 1 }, { name: "김밥", price: 4000, qty: 1 }] },
        { id: "d1-7", time: "18:50", place: "광안대교 야경 & 뚜벅스 광안점", stay: "체류 60분+", moveMode: "해변 도보 복귀", moveMin: 15, moveCost: 0, costTotal: 14000, badges: ["일몰 18:00", "21층 전망대"], lat: 35.1536, lng: 129.1191, mapUrl: "https://map.naver.com/p/search/%EB%9A%9C%EB%B2%85%EC%8A%A4%20%EA%B4%91%EC%95%88%EC%A0%90", memo: "호텔 스카이전망대·해수온천 또는 7층 카페 뚜벅스", menus: [{ name: "아메리카노", price: 6000, qty: 1 }, { name: "슈페너광안소금", price: 8000, qty: 1 }, { name: "카페라떼", price: 6500, qty: 0 }] }
      ]
    },
    {
      day: 2, date: "2027-02-01", label: "2일차 (월)", subtitle: "청사포·해운대→전포→이재모",
      planBTitle: "우천·한파 플랜 B: 해운대 제외 실내·전포 코스",
      planBDesc: "강풍·우천 시 오전엔 호텔 해수온천·찜질방에서 쉬고, 2호선 광안→전포(15분)로 바로 이동해 전포카페거리와 이재모피자 전포점을 즐기세요.",
      items: [
        { id: "d2-1", time: "09:40", place: "미포 → 청사포 (해변열차)", fromPlace: "미포정거장", toPlace: "청사포정거장", stay: "탑승 10분", moveMode: "1003번 급행버스", moveMin: 47, moveCost: 4200, costTotal: 20000, badges: ["동절기 09:00~19:00"], lat: 35.1586, lng: 129.1704, mapUrl: "https://www.bluelinepark.com/", memo: "10:30 탑승 · 1인 10,000원×2" },
        { id: "d2-2", time: "10:45", place: "다릿돌전망대 & 카페 바다당", stay: "체류 55분", moveMode: "청사포정거장 도보 1분", moveMin: 1, moveCost: 0, costTotal: 16500, badges: ["월요일 영업", "09:30~21:00"], lat: 35.1618, lng: 129.1917, mapUrl: "https://map.naver.com/p/search/%EB%B0%94%EB%8B%A4%EB%8B%B9%20%EC%B2%AD%EC%82%AC%ED%8F%AC", memo: "쌍둥이 등대 뷰 · 11:10까지 입장", menus: [{ name: "아메리카노", price: 5500, qty: 1 }, { name: "카페라떼", price: 6000, qty: 0 }, { name: "등대 휘낭시에", price: 5500, qty: 2 }] },
        { id: "d2-3", time: "12:00", place: "청사포 → 미포 (스카이캡슐)", fromPlace: "청사포정거장", toPlace: "미포정거장", stay: "탑승 30분", moveMode: "블루라인파크", moveMin: 30, moveCost: 0, costTotal: 50000, badges: ["예약 필수", "1/5 07:00 오픈"], lat: 35.1586, lng: 129.1704, mapUrl: "https://www.bluelinepark.com/", memo: "2인 1대 50,000원 · 청사포 출발 추천" },
        { id: "d2-4", time: "13:00", place: "상국이네 (해운대시장)", stay: "체류 45분", moveMode: "미포→해운대 도보 15분", moveMin: 15, moveCost: 0, costTotal: 19500, badges: ["월요일 영업", "수요일 휴무"], lat: 35.1615, lng: 129.1620, mapUrl: "https://map.naver.com/p/search/%EC%83%81%EA%B5%AD%EC%9D%B4%EB%84%A4", memo: "해운대시장 대표 분식 · 10:00~01:00", menus: [{ name: "떡볶이", price: 6000, qty: 1 }, { name: "순대", price: 6000, qty: 1 }, { name: "모둠튀김 3개", price: 4500, qty: 1 }, { name: "어묵 2꼬치", price: 3000, qty: 1 }] },
        { id: "d2-5", time: "14:05", place: "워킹홀리데이 해운대", stay: "체류 35분", moveMode: "도보 5분", moveMin: 5, moveCost: 0, costTotal: 11000, badges: ["5층 통창 오션뷰", "08:00~21:30"], lat: 35.1597, lng: 129.1604, mapUrl: "https://map.naver.com/p/search/%EC%9B%8C%ED%82%B9%ED%99%80%EB%A6%AC%EB%8D%B0%EC%9D%B4%20%ED%95%B4%EC%9A%B4%EB%8C%80", memo: "14:40 해운대역 5번 출구로 이동", menus: [{ name: "아메리카노", price: 5500, qty: 2 }, { name: "카페라떼", price: 6300, qty: 0 }, { name: "크로플", price: 12000, qty: 0 }] },
        { id: "d2-6", time: "17:00", place: "이재모피자 전포점", stay: "체류 70분", moveMode: "2호선 해운대→전포", moveMin: 49, moveCost: 3300, costTotal: 44000, badges: ["일요일 휴무 주의", "원격 줄서기 가능"], lat: 35.1563, lng: 129.0628, mapUrl: "https://map.naver.com/p/search/%EC%9D%B4%EC%9E%AC%EB%AA%A8%ED%94%BC%EC%9E%90%20%EC%A0%84%ED%8F%AC%EC%A0%90", memo: "도착 전 캐치테이블 확인", menus: [{ name: "이재모크러스트 L", price: 29000, qty: 1 }, { name: "이재모크러스트 S", price: 25000, qty: 0 }, { name: "김치볶음밥", price: 11000, qty: 1 }, { name: "치즈오븐스파게티", price: 11000, qty: 0 }, { name: "음료", price: 2000, qty: 2 }] }
      ]
    },
    {
      day: 3, date: "2027-02-02", label: "3일차 (화)", subtitle: "까사부사노→남포동→부산역",
      planBTitle: "우천·한파 플랜 B: 남포동 실내 아케이드 + 15:17 열차",
      planBDesc: "비가 오면 남포동 국제시장·보수동책방골목·BIFF광장 실내 위주로 둘러보고, 귀가 열차를 15:17 KTX 110열차로 늦추면 여유롭습니다.",
      items: [
        { id: "d3-1", time: "08:30", place: "까사부사노 테라스 (모닝 커피)", stay: "체류 50분", moveMode: "호텔 도보 5분", moveMin: 5, moveCost: 0, costTotal: 9500, badges: ["화요일 영업", "08:30 오픈"], lat: 35.1544, lng: 129.1198, mapUrl: "https://map.naver.com/p/search/%EA%B9%8C%EC%82%AC%EB%B6%80%EC%82%AC%EB%85%B8%20%ED%85%8C%EB%9D%BC%EC%8A%A4", memo: "광안리 바닷가 1층 테라스", menus: [{ name: "에스프레소", price: 4000, qty: 1 }, { name: "아메리카노", price: 5500, qty: 1 }, { name: "카페라떼", price: 6000, qty: 0 }] },
        { id: "d3-2", time: "11:00", place: "체크아웃 → 부산역 물품보관함", fromPlace: "호텔 아쿠아 펠리스", toPlace: "부산역", stay: "짐 보관", moveMode: "41번 버스", moveMin: 42, moveCost: 3100, costTotal: 6000, badges: ["11:00 체크아웃"], lat: 35.1152, lng: 129.0422, mapUrl: "https://map.naver.com/p/search/%EB%B6%80%EC%82%B0%EC%97%AD", memo: "11:45 부산역 물품보관함 이용" },
        { id: "d3-3", time: "12:15", place: "이가네 떡볶이 (부평깡통시장)", stay: "체류 25분", moveMode: "1호선 부산역→남포역", moveMin: 9, moveCost: 3000, costTotal: 13000, badges: ["일요일 휴무 주의", "월~토 10:00~17:00"], lat: 35.1008, lng: 129.0260, mapUrl: "https://map.naver.com/p/search/%EC%9D%B4%EA%B0%80%EB%84%A4%20%EB%96%A1%EB%B3%B6%EC%9D%B4", memo: "서서 먹는 바 형태", menus: [{ name: "떡볶이튀김세트", price: 5000, qty: 2 }, { name: "떡볶이", price: 5000, qty: 0 }, { name: "오뎅", price: 3000, qty: 1 }] },
        { id: "d3-4", time: "13:22", place: "부산역 → 광명역 (KTX 108)", fromPlace: "부산역", toPlace: "광명역", stay: "탑승 181분", moveMode: "KTX 일반실", moveMin: 181, moveCost: 94400, costTotal: 94400, badges: ["예매 필수", "1/2 오픈"], lat: 35.1152, lng: 129.0422, mapUrl: "https://map.naver.com/p/search/%EA%B4%91%EB%AA%85%EC%97%AD", memo: "16:23 광명역 → 18:14 숭의역 (여유 플랜 15:17 KTX)" }
      ]
    }
  ],
  expenses: [
    { id: "e1", category: "교통", name: "KTX 왕복 (광명↔부산 2인)", amount: 198800, status: "예정" },
    { id: "e2", category: "교통", name: "숭의↔광명 전철 왕복 (2인)", amount: 9800, status: "현장" },
    { id: "e3", category: "교통", name: "부산 시내버스·지하철 (2인)", amount: 23200, status: "현장" },
    { id: "e4", category: "숙소", name: "아쿠아 펠리스 디럭스 오션뷰 2박", amount: 211411, status: "예정" },
    { id: "e5", category: "식비", name: "1일차 (본전·차선책·다리집)", amount: 57200, status: "현장" },
    { id: "e6", category: "식비", name: "2일차 (아침·바다당·상국이네·워킹·이재모)", amount: 103000, status: "현장" },
    { id: "e7", category: "식비", name: "3일차 (까사부사노·이가네)", amount: 22500, status: "현장" },
    { id: "e8", category: "관광", name: "해변열차 2인 + 스카이캡슐 1대", amount: 70000, status: "예정" },
    { id: "e9", category: "기타", name: "물품보관함·간식·여유비", amount: 14000, status: "현장" }
  ],
  weather: [
    { day: "1일차 · 1/31 (일)", area: "광안리 · 부산역", icon: "⛅", condition: "맑고 쌀쌀한 바닷바람", minTemp: -2, maxTemp: 6, wind: "16~21km/h (머리가 흩날릴 정도)", feelsLike: "체감 -6~3°C", sunset: "18:00", outfit: "히트텍 상하의 + 기모 바지 + 숏/롱패딩 + 목도리", tip: "해변은 건물 그늘 없이 바닷바람을 그대로 맞습니다. 야경(18:50) 볼 때 장갑·핫팩 필수!" },
    { day: "2일차 · 2/1 (월)", area: "청사포 · 해운대 · 전포", icon: "☀️", condition: "대체로 맑음 · 오전 찬바람", minTemp: -3, maxTemp: 7, wind: "14~19km/h (약간 쌀쌀한 바람)", feelsLike: "체감 -6~4°C", sunset: "18:01", outfit: "벗기 쉬운 겹겹이 레이어드 (니트/맨투맨 + 패딩) + 방풍 목도리", tip: "스카이캡슐 대기 줄은 춥고 지하철·전포 실내는 따뜻해요. 벗기 편한 코디 추천!" },
    { day: "3일차 · 2/2 (화)", area: "광안리 · 남포동", icon: "🌤️", condition: "구름 조금 · 아침 영하권", minTemp: -2, maxTemp: 6, wind: "14~18km/h", feelsLike: "체감 -5~3°C", sunset: "18:02", outfit: "기모 이너 + 도톰한 가디건/후리스 + 패딩 + 편한 운동화", tip: "08:30 까사부사노 테라스는 핫팩 챙기면 좋고, 이가네 떡볶이는 서서 먹어 보온 유지가 중요해요." }
  ],
  bookingAlerts: [
    { id: "a1", title: "1/31 출발 KTX 예매 오픈", datetime: "2026-12-31T07:00", displayTime: "2026.12.31(목) 07:00", desc: "코레일톡 · 10:17 KTX 25열차 순방향 2인 연석", offsets: ["1d", "1h", "10m"] },
    { id: "a2", title: "2/2 귀가 KTX 예매 오픈", datetime: "2027-01-02T07:00", displayTime: "2027.01.02(토) 07:00", desc: "코레일톡 · 13:22 KTX 108열차 (또는 15:17)", offsets: ["1d", "30m", "10m"] },
    { id: "a3", title: "블루라인파크 스카이캡슐 오픈", datetime: "2027-01-05T07:00", displayTime: "2027.01.05(화) 07:00", desc: "2/1 12:00~12:30 청사포→미포 2인승", offsets: ["1d", "1h", "30m", "10m"] },
    { id: "a4", title: "아고다 결제 전날 모임통장 입금", datetime: "2027-01-23T17:00", displayTime: "2027.01.23(토) 17:00", desc: "1/24 아고다 211,411원 결제 예정", offsets: ["1h", "10m"] }
  ],
  checklist: [
    { id: "c1", text: "아쿠아 펠리스 찜질방·인피니티풀 점검일 공지 확인 (출발 1주 전)", done: false },
    { id: "c2", text: "이재모피자 전포점 캐치테이블 원격대기 가능 여부 확인 (1/24경)", done: false },
    { id: "c3", text: "맛집·카페 8곳 영업시간 재확인 (출발 3일 전)", done: false },
    { id: "c4", text: "내복(상하)·기모 바지·목도리·장갑·핫팩 챙기기", done: false },
    { id: "c5", text: "보조배터리·충전기·모임통장 카드·신분증", done: false }
  ]
};

// 지도 핀 좌표는 로컬/클라우드에 저장된 일정 데이터에 없을 수 있으므로,
// 기본 데이터에 정의된 좌표를 일정 id 기준으로 항상 사용할 수 있게 둔다.
export const COORD_BY_ID = {};
DEFAULT_DATA.days.forEach(d => (d.items || []).forEach(it => {
  if (typeof it.lat === "number" && typeof it.lng === "number") COORD_BY_ID[it.id] = [it.lat, it.lng];
}));

export const STORAGE_KEY = "busan_trip_dashboard_v1";
export const MY_TRIPS_KEY = "busan_trip_my_trips_v1";
export const DELETED_TRIPS_KEY = "busan_trip_deleted_trips_v1";
export const PROFILE_KEY = "busan_trip_my_profile_v1";
export const PROFILES_KEY = "busan_trip_saved_profiles_v1"; // 이 기기에 저장된 프로필 여러 개

// 여행 목록·삭제 기록은 프로필별로 따로 둔다(계정 전환 시 서로 섞이지 않게)
export function tripsKeyFor(profileId) { return MY_TRIPS_KEY + "_" + (profileId || "anon"); }
export function deletedKeyFor(profileId) { return DELETED_TRIPS_KEY + "_" + (profileId || "anon"); }
export const SB_CONF_KEY = "busan_trip_supabase_conf_v1";
export const DEFAULT_SB = {
  url: "https://dwsvrpxppmicykxuhkhg.supabase.co",
  key: "sb_publishable_Xd0zebf6GG3fA43uC0Cl8w_ZzH4bZyr",
  syncId: "busan-2027-gayeon"
};

/* =====================================================================
   🇰🇷 내장 한국 지명·역 DB — 국내 장소 검색 정확도 1차 매칭
   (Nominatim 단일 검색이 '명동역'에 카페만 먼저 물어오던 문제 해결)
   ===================================================================== */
export const KR_KIND_RANK = { station: 15, airport: 15, terminal: 11, attraction: 9, city: 8, nature: 7, area: 6, etc: 3 };
export const KR_KIND_ICON = { station: "🚉", airport: "✈️", terminal: "🚌", attraction: "📷", nature: "🌿", city: "🏙️", area: "🏘️", etc: "📍" };
export const KR_PLACES = [
  // ── 여행지(도시) ──
  { n: "서울", s: "수도권 · 여행지", k: "city", c: "서울", lat: 37.5665, lng: 126.9780 },
  { n: "부산", s: "경남 · 여행지", k: "city", c: "부산", lat: 35.1796, lng: 129.0756 },
  { n: "제주", s: "제주도 · 여행지", k: "city", c: "제주", lat: 33.4996, lng: 126.5312, a: ["제주도"] },
  { n: "강릉", s: "강원 · 여행지", k: "city", c: "강릉", lat: 37.7519, lng: 128.8761 },
  { n: "여수", s: "전남 · 여행지", k: "city", c: "여수", lat: 34.7604, lng: 127.6622 },
  { n: "경주", s: "경북 · 여행지", k: "city", c: "경주", lat: 35.8562, lng: 129.2247 },
  { n: "전주", s: "전북 · 여행지", k: "city", c: "전주", lat: 35.8242, lng: 127.1480 },
  { n: "속초", s: "강원 · 여행지", k: "city", c: "속초", lat: 38.2070, lng: 128.5918 },
  { n: "대구", s: "경북 · 여행지", k: "city", c: "대구", lat: 35.8714, lng: 128.6014 },
  { n: "대전", s: "충남 · 여행지", k: "city", c: "대전", lat: 36.3504, lng: 127.3845 },
  { n: "광주", s: "전남 · 여행지", k: "city", c: "광주", lat: 35.1595, lng: 126.8526 },
  { n: "인천", s: "수도권 · 여행지", k: "city", c: "인천", lat: 37.4563, lng: 126.7052 },
  { n: "춘천", s: "강원 · 여행지", k: "city", c: "춘천", lat: 37.8813, lng: 127.7298 },
  { n: "포항", s: "경북 · 여행지", k: "city", c: "포항", lat: 36.0190, lng: 129.3435 },
  { n: "목포", s: "전남 · 여행지", k: "city", c: "목포", lat: 34.8118, lng: 126.3922 },
  { n: "통영", s: "경남 · 여행지", k: "city", c: "통영", lat: 34.8544, lng: 128.4331 },
  { n: "군산", s: "전북 · 여행지", k: "city", c: "군산", lat: 35.9676, lng: 126.7368 },
  { n: "안동", s: "경북 · 여행지", k: "city", c: "안동", lat: 36.5684, lng: 128.7294 },
  { n: "수원", s: "경기 · 여행지", k: "city", c: "수원", lat: 37.2636, lng: 127.0286 },
  // ── 서울 · 수도권 ──
  { n: "서울역", s: "1·4호선 · KTX·공항철도", k: "station", c: "서울", lat: 37.5547, lng: 126.9707 },
  { n: "명동역", s: "4호선", k: "station", c: "서울", lat: 37.5609, lng: 126.9863, a: ["명동역4호선"] },
  { n: "명동", s: "쇼핑·먹거리 거리", k: "area", c: "서울", lat: 37.5636, lng: 126.9850 },
  { n: "을지로입구역", s: "2호선", k: "station", c: "서울", lat: 37.5660, lng: 126.9827, a: ["을지로"] },
  { n: "시청역", s: "1·2호선", k: "station", c: "서울", lat: 37.5657, lng: 126.9772 },
  { n: "광화문역", s: "5호선", k: "station", c: "서울", lat: 37.5716, lng: 126.9770, a: ["광화문광장"] },
  { n: "경복궁역", s: "3호선", k: "station", c: "서울", lat: 37.5759, lng: 126.9736 },
  { n: "경복궁", s: "고궁 · 화요일 휴궁", k: "attraction", c: "서울", lat: 37.5796, lng: 126.9770 },
  { n: "북촌한옥마을", s: "한옥 골목", k: "attraction", c: "서울", lat: 37.5826, lng: 126.9830, a: ["북촌"] },
  { n: "인사동", s: "전통 공예·찻집", k: "area", c: "서울", lat: 37.5744, lng: 126.9856 },
  { n: "종로3가역", s: "1·3·5호선", k: "station", c: "서울", lat: 37.5704, lng: 126.9920, a: ["종로"] },
  { n: "익선동", s: "한옥 카페 골목", k: "area", c: "서울", lat: 37.5746, lng: 126.9900 },
  { n: "동대문역", s: "1·4호선", k: "station", c: "서울", lat: 37.5714, lng: 127.0098 },
  { n: "동대문디자인플라자", s: "DDP · 전시", k: "attraction", c: "서울", lat: 37.5665, lng: 127.0092, a: ["DDP", "동대문DDP"] },
  { n: "홍대입구역", s: "2호선·공항철도", k: "station", c: "서울", lat: 37.5572, lng: 126.9245, a: ["홍대"] },
  { n: "연남동", s: "카페·소품샵 골목", k: "area", c: "서울", lat: 37.5601, lng: 126.9250, a: ["연트럴파크"] },
  { n: "합정역", s: "2·6호선", k: "station", c: "서울", lat: 37.5499, lng: 126.9137 },
  { n: "망원동", s: "망원시장·한강", k: "area", c: "서울", lat: 37.5556, lng: 126.9105 },
  { n: "이태원역", s: "6호선", k: "station", c: "서울", lat: 37.5345, lng: 126.9946, a: ["이태원"] },
  { n: "남산서울타워", s: "야경·전망대", k: "attraction", c: "서울", lat: 37.5512, lng: 126.9882, a: ["남산", "N서울타워"] },
  { n: "서울숲", s: "숲·산책", k: "nature", c: "서울", lat: 37.5443, lng: 127.0374 },
  { n: "성수역", s: "2호선", k: "station", c: "서울", lat: 37.5446, lng: 127.0559, a: ["성수동"] },
  { n: "건대입구역", s: "2·7호선", k: "station", c: "서울", lat: 37.5403, lng: 127.0696, a: ["건대"] },
  { n: "왕십리역", s: "2·5호선·경의중앙", k: "station", c: "서울", lat: 37.5612, lng: 127.0370 },
  { n: "강남역", s: "2호선·신분당선", k: "station", c: "서울", lat: 37.4979, lng: 127.0276, a: ["강남"] },
  { n: "신논현역", s: "9호선", k: "station", c: "서울", lat: 37.5046, lng: 127.0245 },
  { n: "역삼역", s: "2호선", k: "station", c: "서울", lat: 37.5006, lng: 127.0364 },
  { n: "삼성역", s: "2호선", k: "station", c: "서울", lat: 37.5089, lng: 127.0631 },
  { n: "코엑스", s: "전시·별마당도서관", k: "attraction", c: "서울", lat: 37.5118, lng: 127.0590, a: ["코엑스몰", "별마당도서관"] },
  { n: "잠실역", s: "2·8호선", k: "station", c: "서울", lat: 37.5133, lng: 127.1000, a: ["잠실"] },
  { n: "롯데월드타워", s: "전망대·몰", k: "attraction", c: "서울", lat: 37.5126, lng: 127.1025, a: ["롯데월드몰"] },
  { n: "여의도역", s: "5·9호선", k: "station", c: "서울", lat: 37.5216, lng: 126.9243, a: ["여의도"] },
  { n: "여의도한강공원", s: "한강 피크닉", k: "nature", c: "서울", lat: 37.5284, lng: 126.9338 },
  { n: "더현대서울", s: "백화점·쇼핑", k: "attraction", c: "서울", lat: 37.5260, lng: 126.9284 },
  { n: "용산역", s: "1호선·KTX", k: "station", c: "서울", lat: 37.5299, lng: 126.9648, a: ["용산"] },
  { n: "노량진역", s: "1·9호선", k: "station", c: "서울", lat: 37.5142, lng: 126.9422 },
  { n: "신촌역", s: "2호선", k: "station", c: "서울", lat: 37.5552, lng: 126.9368, a: ["신촌"] },
  { n: "이대역", s: "2호선", k: "station", c: "서울", lat: 37.5568, lng: 126.9462 },
  { n: "공덕역", s: "5·6호선·공항철도", k: "station", c: "서울", lat: 37.5443, lng: 126.9516 },
  { n: "마포역", s: "5호선", k: "station", c: "서울", lat: 37.5397, lng: 126.9457 },
  { n: "상암DMC", s: "미디어시티", k: "area", c: "서울", lat: 37.5803, lng: 126.8895 },
  { n: "월드컵공원", s: "하늘공원·산책", k: "nature", c: "서울", lat: 37.5685, lng: 126.8835 },
  { n: "김포공항역", s: "5·9호선·공항철도", k: "airport", c: "서울", lat: 37.5623, lng: 126.8013, a: ["김포공항"] },
  { n: "서울숲역", s: "수인분당선", k: "station", c: "서울", lat: 37.5436, lng: 127.0447 },
  { n: "뚝섬역", s: "2호선", k: "station", c: "서울", lat: 37.5473, lng: 127.0475 },
  { n: "압구정역", s: "3호선", k: "station", c: "서울", lat: 37.5272, lng: 127.0288, a: ["압구정"] },
  { n: "청담역", s: "7호선", k: "station", c: "서울", lat: 37.5193, lng: 127.0533 },
  { n: "가로수길", s: "신사동 카페·편집샵", k: "area", c: "서울", lat: 37.5201, lng: 127.0232, a: ["신사동"] },
  { n: "반포한강공원", s: "한강·야경", k: "nature", c: "서울", lat: 37.5106, lng: 126.9950 },
  { n: "국립중앙박물관", s: "무료 관람", k: "attraction", c: "서울", lat: 37.5240, lng: 126.9804 },
  { n: "전쟁기념관", s: "전시", k: "attraction", c: "서울", lat: 37.5366, lng: 126.9772 },
  { n: "창덕궁", s: "고궁 · 월요일 휴궁", k: "attraction", c: "서울", lat: 37.5794, lng: 126.9910 },
  { n: "청계천", s: "도심 산책", k: "nature", c: "서울", lat: 37.5696, lng: 126.9787 },
  { n: "광장시장", s: "빈대떡·육회", k: "attraction", c: "서울", lat: 37.5700, lng: 126.9998 },
  { n: "사당역", s: "2·4호선", k: "station", c: "서울", lat: 37.4765, lng: 126.9816 },
  { n: "교대역", s: "2·3호선", k: "station", c: "서울", lat: 37.4935, lng: 127.0145 },
  { n: "서울대입구역", s: "2호선", k: "station", c: "서울", lat: 37.4812, lng: 126.9525 },
  { n: "영등포역", s: "1호선", k: "station", c: "서울", lat: 37.5156, lng: 126.9075 },
  { n: "당산역", s: "2·9호선", k: "station", c: "서울", lat: 37.5345, lng: 126.9026 },
  { n: "가산디지털단지역", s: "1·7호선", k: "station", c: "서울", lat: 37.4811, lng: 126.8826 },
  { n: "서촌", s: "한옥 골목·기름떡볶이", k: "area", c: "서울", lat: 37.5806, lng: 126.9699 },
  { n: "통인시장", s: "도시락 카페", k: "attraction", c: "서울", lat: 37.5811, lng: 126.9696 },
  { n: "경리단길", s: "남산 골목·술집", k: "area", c: "서울", lat: 37.5396, lng: 126.9902 },
  { n: "한남동", s: "카페·편집샵", k: "area", c: "서울", lat: 37.5344, lng: 127.0065 },
  { n: "뚝섬한강공원", s: "한강 산책·자전거", k: "nature", c: "서울", lat: 37.5295, lng: 127.0668 },
  { n: "잠실한강공원", s: "한강 피크닉", k: "nature", c: "서울", lat: 37.5175, lng: 127.0865 },
  { n: "서울시립미술관", s: "전시", k: "attraction", c: "서울", lat: 37.5640, lng: 126.9750 },
  { n: "예술의전당", s: "공연·전시", k: "attraction", c: "서울", lat: 37.4791, lng: 127.0118 },
  { n: "신사역", s: "3호선", k: "station", c: "서울", lat: 37.5164, lng: 127.0203 },
  { n: "논현역", s: "7호선", k: "station", c: "서울", lat: 37.5111, lng: 127.0220 },
  // ── 부산 · 경남 ──
  { n: "부산역", s: "1호선 · KTX", k: "station", c: "부산", lat: 35.1151, lng: 129.0413 },
  { n: "부산시청역", s: "1호선", k: "station", c: "부산", lat: 35.1797, lng: 129.0758 },
  { n: "서면역", s: "1·2호선 환승", k: "station", c: "부산", lat: 35.1578, lng: 129.0594, a: ["서면"] },
  { n: "전포역", s: "2호선", k: "station", c: "부산", lat: 35.1577, lng: 129.0666, a: ["전포동", "전포카페거리"] },
  { n: "광안역", s: "2호선", k: "station", c: "부산", lat: 35.1535, lng: 129.1164, a: ["광안리"] },
  { n: "광안리해수욕장", s: "광안대교 정면 뷰", k: "nature", c: "부산", lat: 35.1532, lng: 129.1187, a: ["광안리해변", "광안리"] },
  { n: "민락수변공원", s: "바다 데크 산책", k: "nature", c: "부산", lat: 35.1563, lng: 129.1319, a: ["민락동"] },
  { n: "해운대역", s: "2호선", k: "station", c: "부산", lat: 35.1637, lng: 129.1672, a: ["해운대"] },
  { n: "해운대해수욕장", s: "해변·마린시티", k: "nature", c: "부산", lat: 35.1587, lng: 129.1604, a: ["해운대해변"] },
  { n: "동백섬", s: "누리마루 산책", k: "nature", c: "부산", lat: 35.1533, lng: 129.1523 },
  { n: "남포역", s: "1호선", k: "station", c: "부산", lat: 35.0975, lng: 129.0310, a: ["남포동"] },
  { n: "자갈치역", s: "1호선", k: "station", c: "부산", lat: 35.0970, lng: 129.0245, a: ["자갈치시장"] },
  { n: "국제시장", s: "먹거리·시장", k: "attraction", c: "부산", lat: 35.1013, lng: 129.0280 },
  { n: "부평깡통시장", s: "야시장·떡볶이", k: "attraction", c: "부산", lat: 35.1002, lng: 129.0240, a: ["깡통시장"] },
  { n: "태종대", s: "해안 절경", k: "nature", c: "부산", lat: 35.0517, lng: 129.0870 },
  { n: "흰여울문화마을", s: "영도 바다 절벽길", k: "attraction", c: "부산", lat: 35.0785, lng: 129.0445, a: ["흰여울"] },
  { n: "감천문화마을", s: "알록달록 골목", k: "attraction", c: "부산", lat: 35.0975, lng: 129.0105, a: ["감천"] },
  { n: "연산역", s: "1·3호선", k: "station", c: "부산", lat: 35.1857, lng: 129.0809 },
  { n: "동래역", s: "1·4호선", k: "station", c: "부산", lat: 35.2053, lng: 129.0786, a: ["동래"] },
  { n: "부산대역", s: "1호선", k: "station", c: "부산", lat: 35.2297, lng: 129.0890 },
  { n: "사직역", s: "3호선", k: "station", c: "부산", lat: 35.1966, lng: 129.0614 },
  { n: "기장역", s: "동해선", k: "station", c: "부산", lat: 35.2445, lng: 129.2190 },
  { n: "송정해수욕장", s: "서핑 해변", k: "nature", c: "부산", lat: 35.1786, lng: 129.1996, a: ["송정"] },
  { n: "김해공항", s: "국내선·국제선", k: "airport", c: "부산", lat: 35.1795, lng: 128.9382, a: ["김해국제공항"] },
  { n: "사상역", s: "2호선·경전철", k: "station", c: "부산", lat: 35.1629, lng: 128.9810, a: ["부산서부버스터미널"] },
  { n: "덕천역", s: "2·3호선", k: "station", c: "부산", lat: 35.2100, lng: 129.0215 },
  { n: "온천장역", s: "1호선", k: "station", c: "부산", lat: 35.2201, lng: 129.0858 },
  { n: "송도해수욕장", s: "해상케이블카", k: "nature", c: "부산", lat: 35.0762, lng: 129.0183, a: ["송도"] },
  { n: "오륙도", s: "스카이워크", k: "nature", c: "부산", lat: 35.0807, lng: 129.1250 },
  { n: "이기대", s: "해안산책로", k: "nature", c: "부산", lat: 35.1342, lng: 129.1235 },
  { n: "다대포", s: "일몰 해변", k: "nature", c: "부산", lat: 35.0450, lng: 128.9660 },
  { n: "벡스코", s: "전시·컨벤션", k: "attraction", c: "부산", lat: 35.1690, lng: 129.1360 },
  { n: "센텀시티역", s: "2호선", k: "station", c: "부산", lat: 35.1688, lng: 129.1313 },
  // ── 제주 ──
  { n: "제주공항", s: "국내선·국제선", k: "airport", c: "제주", lat: 33.5104, lng: 126.4914, a: ["제주국제공항"] },
  { n: "제주시청", s: "제주시 중심", k: "city", c: "제주", lat: 33.4996, lng: 126.5312, a: ["제주시"] },
  { n: "연동", s: "누웨마루·맛집", k: "area", c: "제주", lat: 33.4920, lng: 126.4900 },
  { n: "동문시장", s: "야시장 먹거리", k: "attraction", c: "제주", lat: 33.5122, lng: 126.5284, a: ["동문재래시장"] },
  { n: "중문", s: "중문관광단지", k: "area", c: "제주", lat: 33.2505, lng: 126.4120 },
  { n: "중문해수욕장", s: "해변", k: "nature", c: "제주", lat: 33.2395, lng: 126.4195 },
  { n: "서귀포", s: "올레시장·천지연", k: "city", c: "제주", lat: 33.2541, lng: 126.5597, a: ["서귀포시"] },
  { n: "성산일출봉", s: "일출 명소", k: "nature", c: "제주", lat: 33.4581, lng: 126.9425, a: ["일출봉"] },
  { n: "성산", s: "성산포·광치기해변", k: "area", c: "제주", lat: 33.4620, lng: 126.9360 },
  { n: "애월", s: "애월 카페거리", k: "area", c: "제주", lat: 33.4628, lng: 126.3095 },
  { n: "협재해수욕장", s: "에메랄드 해변", k: "nature", c: "제주", lat: 33.3942, lng: 126.2397, a: ["협재"] },
  { n: "함덕해수욕장", s: "오션뷰 카페", k: "nature", c: "제주", lat: 33.5431, lng: 126.6693, a: ["함덕"] },
  { n: "우도", s: "섬 여행", k: "nature", c: "제주", lat: 33.5030, lng: 126.9520 },
  { n: "카멜리아힐", s: "동백 수목원", k: "attraction", c: "제주", lat: 33.2890, lng: 126.3680 },
  { n: "새별오름", s: "억새 오름", k: "nature", c: "제주", lat: 33.3560, lng: 126.3560 },
  // ── 강원 ──
  { n: "강릉역", s: "KTX·영동선", k: "station", c: "강릉", lat: 37.7645, lng: 128.8993 },
  { n: "강릉중앙시장", s: "닭강정·먹거리", k: "attraction", c: "강릉", lat: 37.7541, lng: 128.8986, a: ["중앙시장"] },
  { n: "안목해변", s: "커피거리", k: "nature", c: "강릉", lat: 37.7723, lng: 128.9476, a: ["안목"] },
  { n: "경포해변", s: "경포호·해변", k: "nature", c: "강릉", lat: 37.8056, lng: 128.9073, a: ["경포대"] },
  { n: "주문진", s: "수산시장·방파제", k: "area", c: "강릉", lat: 37.8935, lng: 128.8305 },
  { n: "오죽헌", s: "역사 유적", k: "attraction", c: "강릉", lat: 37.7792, lng: 128.8780 },
  { n: "아르떼뮤지엄", s: "미디어아트", k: "attraction", c: "강릉", lat: 37.7879, lng: 128.9098, a: ["아르떼뮤지엄 강릉"] },
  { n: "정동진", s: "바다열차·일출", k: "nature", c: "강릉", lat: 37.6900, lng: 129.0340 },
  { n: "속초고속버스터미널", s: "터미널", k: "terminal", c: "속초", lat: 38.1985, lng: 128.5900, a: ["속초터미널"] },
  { n: "속초중앙시장", s: "닭강정·아바이순대", k: "attraction", c: "속초", lat: 38.2045, lng: 128.5905 },
  { n: "청초호", s: "호수 산책", k: "nature", c: "속초", lat: 38.1940, lng: 128.5960 },
  { n: "설악산", s: "국립공원", k: "nature", c: "속초", lat: 38.1750, lng: 128.4650, a: ["설악산소공원"] },
  { n: "낙산사", s: "바다 사찰", k: "attraction", c: "양양", lat: 38.1250, lng: 128.6280 },
  { n: "춘천역", s: "ITX·경춘선", k: "station", c: "춘천", lat: 37.8850, lng: 127.7170 },
  { n: "남이섬", s: "섬 산책", k: "nature", c: "춘천", lat: 37.7910, lng: 127.5250 },
  { n: "소양강댐", s: "호수 전망", k: "nature", c: "춘천", lat: 37.9470, lng: 127.8170 },
  // ── 경북 · 대구 ──
  { n: "경주역", s: "KTX·경부선", k: "station", c: "경주", lat: 35.7985, lng: 129.1385 },
  { n: "황리단길", s: "한옥 카페·소품샵", k: "area", c: "경주", lat: 35.8375, lng: 129.2097, a: ["황리단길 맛집"] },
  { n: "대릉원", s: "고분 산책", k: "attraction", c: "경주", lat: 35.8347, lng: 129.2190 },
  { n: "첨성대", s: "야경 명소", k: "attraction", c: "경주", lat: 35.8349, lng: 129.2190 },
  { n: "동궁과월지", s: "안압지 야경", k: "attraction", c: "경주", lat: 35.8348, lng: 129.2266, a: ["안압지"] },
  { n: "불국사", s: "신라 사찰", k: "attraction", c: "경주", lat: 35.7900, lng: 129.3320 },
  { n: "석굴암", s: "세계유산", k: "attraction", c: "경주", lat: 35.7940, lng: 129.3490 },
  { n: "보문단지", s: "호수 리조트", k: "area", c: "경주", lat: 35.8420, lng: 129.2760 },
  { n: "포항역", s: "KTX", k: "station", c: "포항", lat: 36.0580, lng: 129.3430 },
  { n: "호미곶", s: "일출·상생의손", k: "nature", c: "포항", lat: 36.0750, lng: 129.5680 },
  { n: "영일대", s: "해변·야경", k: "nature", c: "포항", lat: 36.0500, lng: 129.3800, a: ["영일대해수욕장"] },
  { n: "스페이스워크", s: "전망 스카이워크", k: "attraction", c: "포항", lat: 36.0550, lng: 129.3630 },
  { n: "동대구역", s: "KTX·1호선", k: "station", c: "대구", lat: 35.8790, lng: 128.6280 },
  { n: "대구역", s: "1호선", k: "station", c: "대구", lat: 35.8757, lng: 128.5962 },
  { n: "동성로", s: "쇼핑·먹거리", k: "area", c: "대구", lat: 35.8695, lng: 128.5950 },
  { n: "서문시장", s: "야시장", k: "attraction", c: "대구", lat: 35.8685, lng: 128.5800 },
  { n: "김광석길", s: "벽화 골목", k: "attraction", c: "대구", lat: 35.8590, lng: 128.6060 },
  { n: "앞산공원", s: "케이블카·산책", k: "nature", c: "대구", lat: 35.8230, lng: 128.5760 },
  { n: "안동역", s: "중앙선", k: "station", c: "안동", lat: 36.5810, lng: 128.7280 },
  { n: "하회마을", s: "전통 마을", k: "attraction", c: "안동", lat: 36.5390, lng: 128.5180 },
  { n: "월영교", s: "야경 다리", k: "attraction", c: "안동", lat: 36.5510, lng: 128.7329 },
  // ── 전라 · 광주 ──
  { n: "전주역", s: "KTX·전라선", k: "station", c: "전주", lat: 35.8497, lng: 127.1618 },
  { n: "전주한옥마을", s: "한옥·비빔밥", k: "attraction", c: "전주", lat: 35.8147, lng: 127.1530, a: ["한옥마을"] },
  { n: "경기전", s: "한옥마을 사적", k: "attraction", c: "전주", lat: 35.8150, lng: 127.1490 },
  { n: "남부시장", s: "야시장·청년몰", k: "attraction", c: "전주", lat: 35.8095, lng: 127.1470 },
  { n: "자만벽화마을", s: "벽화 골목", k: "attraction", c: "전주", lat: 35.8130, lng: 127.1420 },
  { n: "군산역", s: "장항선", k: "station", c: "군산", lat: 35.9870, lng: 126.7430 },
  { n: "군산근대역사박물관", s: "근대 건축 거리", k: "attraction", c: "군산", lat: 35.9880, lng: 126.7100 },
  { n: "여수엑스포역", s: "KTX·전라선", k: "station", c: "여수", lat: 34.7510, lng: 127.7470, a: ["여수역", "여수EXPO역"] },
  { n: "여수해상케이블카", s: "바다 위 케이블카", k: "attraction", c: "여수", lat: 34.7385, lng: 127.7466, a: ["여수케이블카"] },
  { n: "낭만포차거리", s: "야경·해산물", k: "area", c: "여수", lat: 34.7366, lng: 127.7429 },
  { n: "이순신광장", s: "여수 중심", k: "attraction", c: "여수", lat: 34.7393, lng: 127.7359 },
  { n: "오동도", s: "동백섬 산책", k: "nature", c: "여수", lat: 34.7453, lng: 127.7664 },
  { n: "돌산", s: "돌산대교·오션뷰", k: "area", c: "여수", lat: 34.7000, lng: 127.7500 },
  { n: "목포역", s: "KTX", k: "station", c: "목포", lat: 34.7930, lng: 126.3830 },
  { n: "목포해상케이블카", s: "바다 케이블카", k: "attraction", c: "목포", lat: 34.7900, lng: 126.3830 },
  { n: "광주송정역", s: "KTX·1호선", k: "station", c: "광주", lat: 35.1370, lng: 126.7935 },
  { n: "충장로", s: "쇼핑·먹거리", k: "area", c: "광주", lat: 35.1480, lng: 126.9150 },
  { n: "국립아시아문화전당", s: "전시·공연", k: "attraction", c: "광주", lat: 35.1470, lng: 126.9190 },
  { n: "무등산", s: "국립공원", k: "nature", c: "광주", lat: 35.1340, lng: 126.9880 },
  { n: "통영종합버스터미널", s: "터미널", k: "terminal", c: "통영", lat: 34.8540, lng: 128.4330 },
  { n: "동피랑벽화마을", s: "벽화 골목", k: "attraction", c: "통영", lat: 34.8450, lng: 128.4180, a: ["동피랑"] },
  { n: "통영케이블카", s: "미륵산 케이블카", k: "attraction", c: "통영", lat: 34.8230, lng: 128.3990 },
  // ── 대전 · 충청 · 인천 · 수원 ──
  { n: "대전역", s: "KTX·1호선", k: "station", c: "대전", lat: 36.3325, lng: 127.4347 },
  { n: "대전시청역", s: "1호선", k: "station", c: "대전", lat: 36.3515, lng: 127.3780, a: ["대전시청"] },
  { n: "성심당", s: "빵집", k: "attraction", c: "대전", lat: 36.3270, lng: 127.4270 },
  { n: "한밭수목원", s: "산책", k: "nature", c: "대전", lat: 36.3670, lng: 127.3880 },
  { n: "인천역", s: "1호선·수인분당", k: "station", c: "인천", lat: 37.4760, lng: 126.6170, a: ["인천"] },
  { n: "인천공항", s: "T1 · 공항철도", k: "airport", c: "인천", lat: 37.4602, lng: 126.4407, a: ["인천공항1터미널", "인천국제공항"] },
  { n: "인천공항2터미널", s: "T2", k: "airport", c: "인천", lat: 37.4727, lng: 126.4494, a: ["인천공항T2"] },
  { n: "송도센트럴파크", s: "호수 산책", k: "nature", c: "인천", lat: 37.3900, lng: 126.6390, a: ["송도"] },
  { n: "월미도", s: "바다·놀이공원", k: "nature", c: "인천", lat: 37.4750, lng: 126.5960 },
  { n: "인천차이나타운", s: "짬뽕·골목", k: "area", c: "인천", lat: 37.4760, lng: 126.6180, a: ["차이나타운"] },
  { n: "부평역", s: "1호선·7호선", k: "station", c: "인천", lat: 37.4895, lng: 126.7240, a: ["부평"] },
  { n: "수원역", s: "1호선·수인분당", k: "station", c: "수원", lat: 37.2657, lng: 127.0000 },
  { n: "수원화성", s: "성곽 산책", k: "attraction", c: "수원", lat: 37.2880, lng: 127.0140, a: ["화성행궁"] }
];

/* =====================================================================
   🏨 숙박 미예약 시 — 일정 동선 기반 숙소 권역 Top 3
   ===================================================================== */
export const LODGING_AREAS = {
  "서울": [
    { name: "서울역 인근", lat: 37.5547, lng: 126.9707, why: "KTX·공항철도·1·4호선 환승 — 첫날·마지막 날 짐 이동이 가장 편해요", tags: ["transit"] },
    { name: "명동·을지로 인근", lat: 37.5637, lng: 126.9850, why: "관광·쇼핑·야식이 도보권, 4호선으로 성수·남산 이동이 쉬워요", tags: ["food", "night", "transit"] },
    { name: "종로3가·익선동 인근", lat: 37.5704, lng: 126.9920, why: "고궁·북촌·익선동 카페 골목 도보권, 1·3·5호선 환승", tags: ["food", "night"] },
    { name: "홍대입구·연남 인근", lat: 37.5572, lng: 126.9245, why: "공항철도 직결, 밤늦게까지 카페·술집 골목이 이어져요", tags: ["night", "food", "transit"] },
    { name: "강남·역삼 인근", lat: 37.4979, lng: 127.0276, why: "2호선·신분당선 중심, 쇼핑·맛집·전시가 밀집", tags: ["city"] },
    { name: "잠실 인근", lat: 37.5133, lng: 127.1000, why: "2·8호선, 롯데월드타워·석촌호수·한강공원 접근 좋아요", tags: ["city", "night"] },
    { name: "성수·서울숲 인근", lat: 37.5446, lng: 127.0559, why: "2호선·수인분당선, 카페·편집샵과 서울숲 산책", tags: ["food", "nature"] },
    { name: "이태원·한남 인근", lat: 37.5345, lng: 126.9946, why: "6호선, 남산·경리단길 야경과 조용한 골목", tags: ["night"] }
  ],
  "부산": [
    { name: "서면역 인근", lat: 35.1578, lng: 129.0594, why: "1·2호선 환승 중심지 — 식당·카페·쇼핑이 밀집해 밤 동선이 편해요", tags: ["transit", "food", "night"] },
    { name: "광안역·광안리 해변 인근", lat: 35.1535, lng: 129.1164, why: "광안대교 야경 도보권, 해변 카페·포차가 바로 앞", tags: ["night", "food"] },
    { name: "해운대역 인근", lat: 35.1637, lng: 129.1672, why: "해변·마린시티·블루라인파크 접근, 2호선으로 시내 이동", tags: ["night", "transit"] },
    { name: "부산역 인근", lat: 35.1151, lng: 129.0413, why: "KTX 도착·출발이 편하고 남포동·국제시장이 가까워요", tags: ["transit", "food"] },
    { name: "남포동·자갈치 인근", lat: 35.0975, lng: 129.0310, why: "시장 먹거리·영도 이동이 편한 원도심 중심", tags: ["food", "transit"] },
    { name: "전포·서면 카페거리 인근", lat: 35.1577, lng: 129.0666, why: "감성 카페·맛집 골목, 2호선 한 정거장", tags: ["food", "night"] }
  ],
  "제주": [
    { name: "제주시청·연동 인근", lat: 33.4950, lng: 126.5100, why: "공항 15분·맛집 밀집, 첫날·마지막 날 동선이 편해요", tags: ["food", "transit"] },
    { name: "중문관광단지 인근", lat: 33.2505, lng: 126.4120, why: "해변·리조트·카페가 모여 있어 남부 일정에 최적", tags: ["night", "food"] },
    { name: "성산·표선 인근", lat: 33.4620, lng: 126.9360, why: "일출봉·우도·광치기해변 도보권, 동부 일정 중심", tags: ["nature"] },
    { name: "애월·한림 인근", lat: 33.4628, lng: 126.3095, why: "오션뷰 카페거리와 협재 해변, 서부 드라이브 중심", tags: ["night"] }
  ],
  "강릉": [
    { name: "안목해변·경포 인근", lat: 37.7723, lng: 128.9476, why: "커피거리·해변 도보권, 아침 바다 산책이 좋아요", tags: ["night", "food"] },
    { name: "강릉역·중앙시장 인근", lat: 37.7645, lng: 128.8993, why: "KTX 도착 후 짐 두기 편하고 시장 먹거리가 가까워요", tags: ["transit", "food"] },
    { name: "주문진·사천 인근", lat: 37.8935, lng: 128.8305, why: "조용한 바다와 해변 카페, 북부 일정 중심", tags: ["nature"] }
  ],
  "경주": [
    { name: "황리단길·대릉원 인근", lat: 35.8375, lng: 129.2097, why: "한옥 카페·맛집과 고분 산책로 도보권 — 저녁 동선이 좋아요", tags: ["food", "night"] },
    { name: "경주역·보문단지 인근", lat: 35.8420, lng: 129.2760, why: "KTX 접근과 호수 리조트, 차로 이동이 편해요", tags: ["transit", "nature"] }
  ],
  "여수": [
    { name: "여수엑스포역·이순신광장 인근", lat: 34.7450, lng: 127.7400, why: "케이블카·낭만포차거리 도보권, 밤바다 동선 중심", tags: ["night", "food", "transit"] },
    { name: "돌산·오션뷰 인근", lat: 34.7000, lng: 127.7500, why: "돌산대교 야경과 오션뷰 카페, 조용한 숙소가 많아요", tags: ["night"] },
    { name: "오동도·소호동 인근", lat: 34.7453, lng: 127.7664, why: "바다 산책로와 해변 카페, 아침 산책이 좋아요", tags: ["nature"] }
  ],
  "전주": [
    { name: "전주한옥마을 인근", lat: 35.8147, lng: 127.1530, why: "한옥 스테이·비빔밥·야시장이 도보권", tags: ["food", "night"] },
    { name: "전주역·객사 인근", lat: 35.8497, lng: 127.1618, why: "KTX 도착이 편하고 시내버스로 어디든 이동", tags: ["transit"] }
  ],
  "대구": [
    { name: "동성로·중앙로 인근", lat: 35.8695, lng: 128.5950, why: "쇼핑·먹거리 중심, 1·2호선 환승이 편해요", tags: ["food", "night", "transit"] },
    { name: "동대구역 인근", lat: 35.8790, lng: 128.6280, why: "KTX·SRT 도착이 바로, 첫날·마지막 날 편해요", tags: ["transit"] }
  ],
  "대전": [
    { name: "대전역·중앙시장 인근", lat: 36.3325, lng: 127.4347, why: "KTX 도착이 편하고 성심당·중앙시장이 가까워요", tags: ["transit", "food"] },
    { name: "둔산동·시청 인근", lat: 36.3515, lng: 127.3780, why: "맛집·쇼핑 밀집, 1호선으로 시내 이동", tags: ["food", "night"] }
  ],
  "광주": [
    { name: "충장로·문화전당 인근", lat: 35.1480, lng: 126.9150, why: "쇼핑·먹거리·전시가 도보권인 원도심 중심", tags: ["food", "night"] },
    { name: "광주송정역 인근", lat: 35.1370, lng: 126.7935, why: "KTX 도착이 바로, 1호선으로 시내 이동", tags: ["transit"] }
  ],
  "인천": [
    { name: "인천역·차이나타운 인근", lat: 37.4760, lng: 126.6170, why: "짬뽕 골목·월미도 도보권, 1호선으로 서울 이동", tags: ["food"] },
    { name: "송도센트럴파크 인근", lat: 37.3900, lng: 126.6390, why: "호수 산책·카페, 공항철도로 공항 접근", tags: ["nature", "transit"] }
  ],
  "속초": [
    { name: "속초중앙시장·청초호 인근", lat: 38.2045, lng: 128.5905, why: "시장 먹거리·호수 산책·터미널이 도보권", tags: ["food", "transit"] },
    { name: "설악·낙산 인근", lat: 38.1750, lng: 128.4650, why: "설악산·낙산사 접근이 좋은 조용한 숙소", tags: ["nature"] }
  ]
};

/* ── 🍽️ 메뉴판 OCR 전처리 ─────────────────────────────────────────
   모바일 메뉴 스크린샷은 왼쪽 2/3에 '메뉴명 · 설명 · 가격', 오른쪽 1/3에 음식 사진이 온다.
   원본을 그대로 OCR에 넣으면 상태바·탭바·사진 속 잡음까지 글자로 읽혀서
   엉뚱한 줄이 메뉴명으로 잡힌다. 그래서 캔버스로 잘라내고(세로형 스크린샷만)
   그레이스케일 + 대비 강화 + 업스케일한 그림을 OCR에 넘긴다. */
export const MENU_OCR_MIN_WIDTH = 1200;      // 작은 캡처도 글자 높이가 살아나게 최소 폭을 확보
export const MENU_OCR_MAX_WIDTH = 1700;
export const MENU_OCR_MAX_PIXELS = 6.5e6;

/* =====================================================================
   👥 사람별 경비 — '나' + 동반인 명단 · 항목별 결제 금액 · 정산
   ===================================================================== */
export const EXP_ME = "나";


export const OFFSET_OPTIONS = [
  { key: "1d", label: "전날", min: 1440 },
  { key: "1h", label: "1시간 전", min: 60 },
  { key: "30m", label: "30분 전", min: 30 },
  { key: "10m", label: "10분 전", min: 10 }
];

/* =====================================================================
   🏠 자주 쓰는 거점 (집 · 공항 · 기차역 · 호텔) — 주소 입력칸에서 칩으로 바로 선택
   ===================================================================== */
export const PLACE_KINDS = [
  { key: "home", icon: "🏠", label: "집" },
  { key: "airport", icon: "✈️", label: "공항" },
  { key: "station", icon: "🚆", label: "기차역" },
  { key: "hotel", icon: "🏨", label: "호텔" }
];
export const SAVED_PLACE_BOXES = ["pm-saved-single", "pm-saved-from", "pm-saved-to", "tr-saved-from", "tr-saved-to", "bk-saved-from", "bk-saved-to"];

// '집'·'호텔' 같은 일반 명사는 지오코딩해도 엉뚱한 곳이 나온다 — 주소로만 찾는다
export const GENERIC_PLACE_WORDS = new Set(["집", "우리집", "본가", "호텔", "숙소", "회사", "학교", "직장", "역", "공항", "시내", "동네"]);

// 마이페이지 — 내 소개·취향
export const LIKE_OPTIONS = [
  { key: "dog", label: "🐶 강아지" }, { key: "cat", label: "🐱 고양이" },
  { key: "mountain", label: "⛰️ 산" }, { key: "sea", label: "🌊 바다" },
  { key: "walk", label: "🚶 산책" }, { key: "coffee", label: "☕ 커피" },
  { key: "photo", label: "📷 사진" }, { key: "food", label: "🍽️ 맛집" },
  { key: "music", label: "🎵 음악" }, { key: "art", label: "🎨 전시" },
  { key: "shopping", label: "🛍️ 쇼핑" }, { key: "night", label: "🌃 야경" }
];

/* =====================================================================
   🍽️ 2026-11-21 · 여유 있는 하루 골격
   · 10:00~10:30 사이 시작, 첫날은 이동 고려 12:00 점심부터, 귀가일은 16~17시 마무리
   · 순서 고정: 점심(12시대) → ☕ 식후 카페(13:30 전후) → 관광 → 저녁(18시대)
   · 체류: 관광·전시·쇼핑 90~120분 / 식사 70~90분 / 카페 60~90분 (+이동 여유 20~30분)
   · 어떤 스타일이든 밥과 카페를 빼먹고 강행군하지 않는다
   ===================================================================== */
export const CITY_MEAL_SPOTS = {
  "서울": {
    food: [
      { name: "명동교자 본점", lat: 37.5637, lng: 126.9850, cost: 24000, desc: "칼국수·만두로 유명한 명동 노포" },
      { name: "토속촌 삼계탕", lat: 37.5770, lng: 126.9710, cost: 26000, desc: "서촌 삼계탕 — 웨이팅 있는 인기집" },
      { name: "우래옥", lat: 37.5678, lng: 126.9985, cost: 32000, desc: "을지로 평양냉면·불고기 노포" },
      { name: "진옥화할매원조닭한마리", lat: 37.5705, lng: 127.0093, cost: 30000, desc: "동대문 닭한마리 골목 원조" },
      { name: "하동관 본점", lat: 37.5645, lng: 126.9828, cost: 22000, desc: "명동 곰탕 노포 · 재료 소진 시 조기 마감" },
      { name: "을지면옥", lat: 37.5662, lng: 126.9913, cost: 28000, desc: "을지로 평양냉면 노포" },
      { name: "광장시장 순희네빈대떡", lat: 37.5701, lng: 126.9996, cost: 18000, desc: "광장시장 녹두빈대떡·육회" }
    ],
    cafe: [
      { name: "어니언 안국", lat: 37.5762, lng: 126.9858, cost: 14000, desc: "한옥 리모델링 베이커리 카페" },
      { name: "대림창고", lat: 37.5427, lng: 127.0558, cost: 15000, desc: "성수 창고형 대형 카페·갤러리" },
      { name: "커피한약방", lat: 37.5661, lng: 126.9884, cost: 13000, desc: "을지로 한옥 카페" },
      { name: "블루보틀 성수", lat: 37.5446, lng: 127.0557, cost: 13000, desc: "성수동 로스터리 카페" },
      { name: "레이어드 연남", lat: 37.5602, lng: 126.9250, cost: 15000, desc: "연남동 스콘·케이크 카페" },
      { name: "앤트러사이트 한남", lat: 37.5340, lng: 127.0010, cost: 13000, desc: "한남동 스페셜티 커피" }
    ]
  },
  "부산": {
    food: [
      { name: "수변최고돼지국밥 민락본점", lat: 35.1558, lng: 129.1304, cost: 22000, desc: "항정국밥이 유명한 광안리 인기 국밥집" },
      { name: "고옥 (남천동 히츠마부시)", lat: 35.1456, lng: 129.1121, cost: 30000, desc: "정갈한 장어덮밥 맛집" },
      { name: "해목 해운대점", lat: 35.1616, lng: 129.1628, cost: 28000, desc: "카이센동·장어덮밥 데이트 맛집" },
      { name: "금수복국 해운대본점", lat: 35.1631, lng: 129.1633, cost: 24000, desc: "복국·복지리로 유명한 해운대 노포" },
      { name: "톤쇼우 광안점", lat: 35.1519, lng: 129.1157, cost: 26000, desc: "광안리 프리미엄 돈카츠" },
      { name: "남포수제비", lat: 35.0992, lng: 129.0295, cost: 14000, desc: "자갈치 인근 가성비 노포 분식" },
      { name: "다리집 (남천동 떡볶이)", lat: 35.1436, lng: 129.1103, cost: 18000, desc: "부산 대표 가래떡 떡볶이·오징어튀김" }
    ],
    cafe: [
      { name: "랑데자뷰 광안리점", lat: 35.1539, lng: 129.1202, cost: 14000, desc: "통창 오션뷰 감성 카페" },
      { name: "오프오 (OFO) 광안리", lat: 35.1544, lng: 129.1213, cost: 14000, desc: "광안대교 정면 뷰 카페" },
      { name: "모모스커피 마린시티", lat: 35.1574, lng: 129.1449, cost: 13000, desc: "부산 대표 스페셜티 커피" },
      { name: "블랙업커피 서면본점", lat: 35.1554, lng: 129.0589, cost: 12000, desc: "해수염커피로 유명한 로스터리" }
    ]
  },
  "제주": {
    food: [
      { name: "자매국수", lat: 33.4985, lng: 126.5269, cost: 20000, desc: "공항 근처 제주 대표 고기국수" },
      { name: "돈사돈", lat: 33.4850, lng: 126.4690, cost: 32000, desc: "노형동 흑돼지 구이" },
      { name: "해녀의집", lat: 33.4586, lng: 126.9360, cost: 26000, desc: "성산 해녀 물회·전복돌솥밥" },
      { name: "동문시장 먹자골목", lat: 33.5122, lng: 126.5284, cost: 24000, desc: "딱새우회·흑돼지 꼬치" }
    ],
    cafe: [
      { name: "봄날 애월", lat: 33.4628, lng: 126.3095, cost: 15000, desc: "애월 바다 오션뷰 카페" },
      { name: "카페 델문도 함덕", lat: 33.5431, lng: 126.6693, cost: 16000, desc: "함덕 해변 오션뷰 카페" },
      { name: "우무", lat: 33.4895, lng: 126.4770, cost: 13000, desc: "제주 푸딩·디저트 카페" },
      { name: "앤트러사이트 제주", lat: 33.4890, lng: 126.4900, cost: 13000, desc: "제주 스페셜티 로스터리" }
    ]
  },
  "강릉": {
    food: [
      { name: "동화가든", lat: 37.7911, lng: 128.9144, cost: 24000, desc: "초당순두부마을 대표 짬뽕순두부" },
      { name: "엄지네 포장마차", lat: 37.7608, lng: 128.8990, cost: 26000, desc: "강릉 꼬막비빔밥·포장마차" },
      { name: "교동짬뽕", lat: 37.7540, lng: 128.8930, cost: 18000, desc: "강릉 교동 짬뽕 노포" },
      { name: "강릉 중앙시장", lat: 37.7541, lng: 128.8986, cost: 22000, desc: "닭강정·오징어순대" },
      { name: "주문진 수산시장 회센터", lat: 37.8935, lng: 128.8305, cost: 30000, desc: "동해 회 한 접시" }
    ],
    cafe: [
      { name: "안목해변 커피거리", lat: 37.7723, lng: 128.9476, cost: 14000, desc: "동해 바다 바로 앞 카페거리" },
      { name: "카페 보사노바", lat: 37.7728, lng: 128.9474, cost: 15000, desc: "안목 오션뷰 카페" },
      { name: "테라로사 커피공장", lat: 37.7455, lng: 128.8600, cost: 13000, desc: "강릉 대표 로스터리 카페" },
      { name: "스타벅스 안목해변점", lat: 37.7718, lng: 128.9478, cost: 12000, desc: "안목해변 2층 오션뷰" }
    ]
  },
  "경주": {
    food: [
      { name: "황리단길 맛집 & 소품샵", lat: 35.8375, lng: 129.2097, cost: 26000, desc: "한옥 감성 거리 먹거리" },
      { name: "맷돌손두부", lat: 35.8380, lng: 129.2100, cost: 18000, desc: "경주 손두부 전문점" },
      { name: "함양집", lat: 35.8348, lng: 129.2098, cost: 16000, desc: "경주 국밥·수육 노포" },
      { name: "경주 중앙시장", lat: 35.8370, lng: 129.2120, cost: 18000, desc: "중앙시장 먹거리" },
      { name: "교리김밥", lat: 35.8420, lng: 129.2110, cost: 12000, desc: "경주 교동 김밥·라볶이" }
    ],
    cafe: [
      { name: "황리단길 한옥 카페 (올리브)", lat: 35.8388, lng: 129.2102, cost: 14000, desc: "한옥 마당 감성 카페" },
      { name: "스컹크웍스 경주", lat: 35.8380, lng: 129.2090, cost: 14000, desc: "한옥 브런치 카페" }
    ]
  },
  "여수": {
    food: [
      { name: "좌수영바게트버거", lat: 34.7393, lng: 127.7359, cost: 16000, desc: "여수 대표 길거리 간식" },
      { name: "서대회관", lat: 34.7403, lng: 127.7327, cost: 26000, desc: "여수 게장백반 노포" },
      { name: "낭만포차거리", lat: 34.7366, lng: 127.7429, cost: 30000, desc: "돌산대교 야경 보며 해물삼합" },
      { name: "여수 중앙시장", lat: 34.7390, lng: 127.7390, cost: 20000, desc: "여수 중앙시장 먹거리" }
    ],
    cafe: [
      { name: "모이핀", lat: 34.7042, lng: 127.7681, cost: 16000, desc: "돌산읍 대형 오션뷰 카페" }
    ]
  },
  "대구": {
    food: [
      { name: "서문시장 야시장", lat: 35.8685, lng: 128.5800, cost: 18000, desc: "납작만두·전참시 먹거리" },
      { name: "동성로 납작만두", lat: 35.8695, lng: 128.5950, cost: 14000, desc: "대구 명물 납작만두" },
      { name: "안지랑 곱창골목", lat: 35.8370, lng: 128.5700, cost: 26000, desc: "대구 곱창·막창 골목" }
    ],
    cafe: [
      { name: "수성못 카페거리", lat: 35.8280, lng: 128.6170, cost: 15000, desc: "호수 산책과 카페" }
    ]
  }
};

/* =====================================================================
   맛집·카페 개수 자동 동기화 & 영업시간 최신화
   ===================================================================== */
export const DINING_RE = /음식점|카페|커피|국밥|피자|떡볶이|분식|맛집|식당|레스토랑|브런치|베이커리|디저트|이자카야|술집|호프|주점|바다당|뚜벅스/;

export const WEEKDAY_CHARS = ["일", "월", "화", "수", "목", "금", "토"];

export const CC_BY_NAME = {
  "대한민국": "KR", "한국": "KR", "일본": "JP", "호주": "AU", "미국": "US", "프랑스": "FR",
  "영국": "GB", "태국": "TH", "베트남": "VN", "대만": "TW", "싱가포르": "SG", "스페인": "ES",
  "이탈리아": "IT", "독일": "DE", "캐나다": "CA", "뉴질랜드": "NZ", "중국": "CN", "홍콩": "HK",
  "필리핀": "PH", "말레이시아": "MY", "인도네시아": "ID", "터키": "TR", "튀르키예": "TR", "괌": "US", "하와이": "US"
};

// API가 막혔을 때를 위한 내장 공휴일(법정 고정일 + 확인된 음력 설·추석)
export const KR_FALLBACK_HOLIDAYS = {
  "2026": ["01-01 신정", "02-16 설날 연휴", "02-17 설날", "03-01 삼일절", "05-05 어린이날", "06-06 현충일", "08-15 광복절", "09-24 추석 연휴", "09-25 추석", "10-03 개천절", "10-09 한글날", "12-25 성탄절"],
  "2027": ["01-01 신정", "02-06 설날", "02-07 설날 연휴", "02-08 설날 연휴", "03-01 삼일절", "05-05 어린이날", "06-06 현충일", "08-15 광복절", "09-14 추석 연휴", "09-15 추석", "10-03 개천절", "10-09 한글날", "12-25 성탄절"]
};

// 시즌·축제 캘린더 (from~to는 월-일, 연말연시처럼 해를 넘기는 구간도 지원)
export const SEASON_EVENTS = [
  { id: "kr-haeundae-light", region: "KR", dest: /부산|해운대|광안리|기장/, type: "festival", from: "12-01", to: "02-28",
    title: "해운대 빛축제 · 겨울 조명",
    desc: "12월~2월 해운대해수욕장 일대를 조명·미디어아트로 꾸미는 겨울 축제. 해변 산책로가 밤에 화려해져요. 해마다 연출·기간이 달라 공식 공지를 확인하세요.",
    tip: "일몰(1월 말 18:00 전후) 이후가 절정. 광안리 야경과 같은 날 저녁에 묶으면 이동이 줄어요. 무료 구간 위주, 일부 체험 유료.",
    suggestTime: "19:30", stay: "체류 60분", cost: 0, packing: ["보조배터리", "편한 신발", "여분 겉옷"] },
  { id: "kr-winter-cold", region: "KR", type: "crowd", from: "12-10", to: "02-25",
    title: "한파·해풍 시즌 (야외 일정 변수)",
    desc: "1월 말~2월 초 부산 해변은 체감 -5~0°C, 바닷바람 14~21km/h. 스카이캡슐·해변열차는 강풍에 운행이 멈출 수 있어요.",
    tip: "출발 3일 전 예보에서 강풍을 확인하고, 강풍이면 스카이캡슐을 오전으로 당기거나 플랜 B(실내·온천)로 전환하세요." },
  { id: "kr-seollal-2027", region: "KR", type: "crowd", yearDates: { "2027": ["02-06", "02-08"] },
    title: "설 연휴 (2027-02-06 설날)",
    desc: "설 연휴에는 KTX·고속버스가 조기 매진되고 시장·맛집이 휴무하거나 대기가 길어져요. 2027년 설날은 2월 6일(토), 연휴는 2/6~2/8 예상.",
    tip: "여행 기간과는 겹치지 않지만 귀성은 2/5 전후부터 시작돼요. KTX는 오픈 즉시(12/31) 확정해 두세요." },
  { id: "kr-cherry", region: "KR", type: "festival", from: "03-20", to: "04-15", title: "벚꽃 시즌",
    desc: "전국 벚꽃 명소가 붐비고 주말 숙소 가격이 오르는 시기예요.", tip: "평일 오전 방문, 숙소는 2달 전 예약이 유리해요.", suggestTime: "10:00", stay: "체류 90분", cost: 0, packing: ["보조배터리", "편한 신발"] },
  { id: "kr-summer", region: "KR", type: "crowd", from: "07-10", to: "08-20", title: "휴가철·장마 혼잡",
    desc: "해수욕장·숙소가 가장 붐비고 장마·태풍 변수가 큰 시기예요.", tip: "숙소·해변열차는 조기 예약, 우천 플랜 B를 미리 정해 두세요." },
  { id: "kr-chuseok-2027", region: "KR", type: "crowd", yearDates: { "2027": ["09-14", "09-16"] }, title: "추석 연휴 (2027-09-15 추석)",
    desc: "추석 연휴에는 시장·맛집 상당수가 휴무하고 KTX가 매진돼요.", tip: "연휴 전후로 잡고, 휴무 공지를 미리 확인하세요." },
  { id: "kr-autumn", region: "KR", type: "festival", from: "10-15", to: "11-15", title: "단풍 시즌",
    desc: "단풍 명소·온천지가 붐비는 시기예요.", tip: "주말 오전 방문, 주차보다 대중교통이 빨라요.", suggestTime: "10:00", stay: "체류 90분", cost: 0, packing: ["편한 신발", "보조배터리"] },
  { id: "kr-busan-fireworks", region: "KR", dest: /부산/, type: "festival", from: "11-01", to: "11-15", title: "부산 불꽃축제 (11월)",
    desc: "광안리 일대가 통제되고 숙소가 조기 매진되는 대형 축제예요.", tip: "축제 당일은 광안리 숙소·식당 예약이 필수, 귀가 교통이 마비됩니다.", suggestTime: "19:00", stay: "체류 120분", cost: 0, packing: ["보조배터리", "방석", "여분 겉옷"] },
  { id: "kr-newyear", region: "KR", type: "crowd", from: "12-30", to: "01-01", title: "연말연시 휴무·혼잡",
    desc: "연말·신정에는 맛집·시장이 쉬고 해돋이 명소·KTX가 붐벼요.", tip: "1/1 휴무 매장이 많으니 당일 영업 여부를 전날 확인하세요." },
  { id: "au-sydneyfest", region: "AU", dest: /시드니|sydney/i, type: "festival", from: "01-05", to: "01-26", title: "시드니 페스티벌 (Sydney Festival)",
    desc: "1월 한 달 시드니 곳곳에서 공연·전시가 열려요.", tip: "무료 야외 공연 위주로 골라 넣으면 좋아요.", suggestTime: "19:00", stay: "체류 90분", cost: 0, packing: ["보조배터리", "편한 신발"] },
  { id: "au-australiaday", region: "AU", type: "crowd", from: "01-26", to: "01-26", title: "Australia Day (1/26)",
    desc: "공휴일이라 관광지·식당이 붐비고 일부 매장이 휴무해요.", tip: "불꽃·행사 구역은 교통 통제가 있어요." },
  { id: "au-mardigras", region: "AU", dest: /시드니|sydney/i, type: "festival", from: "02-10", to: "03-10", title: "시드니 Mardi Gras",
    desc: "2~3월 시드니에서 열리는 대형 퍼레이드·파티 축제예요.", tip: "퍼레이드 당일 시내 숙소·교통이 매우 붐벼요.", suggestTime: "19:00", stay: "체류 120분", cost: 0, packing: ["보조배터리", "편한 신발"] },
  { id: "au-lunar", region: "AU", dest: /시드니|sydney/i, type: "festival", yearDates: { "2027": ["02-05", "02-08"] }, title: "설날 축제 (Lunar New Year)",
    desc: "차이나타운·달링하버 일대 설 축제와 퍼레이드.", tip: "주말 저녁 달링하버는 인파가 몰려요.", suggestTime: "18:30", stay: "체류 90분", cost: 0, packing: ["보조배터리", "편한 신발"] },
  { id: "au-summer-holiday", region: "AU", type: "crowd", from: "12-20", to: "01-28", title: "호주 여름 방학·휴가 성수기",
    desc: "해변·숙소가 가장 붐비고 가격이 오르는 시기예요.", tip: "숙소·투어는 미리 예약하고 해변은 오전에 가세요." },
  { id: "jp-newyear", region: "JP", type: "crowd", from: "12-29", to: "01-03", title: "오쇼가쓰(일본 설) 휴무",
    desc: "12/29~1/3은 상점·식당이 대거 휴무하고 신사·공항이 붐벼요.", tip: "이 기간엔 편의점·체인점 위주로 일정을 짜세요." },
  { id: "jp-setsubun", region: "JP", type: "festival", from: "02-01", to: "02-04", title: "절분(節分) 2/3",
    desc: "절분 행사와 마키즈시 문화를 즐길 수 있어요.", tip: "유명 신사는 저녁에 붐벼요.", suggestTime: "17:00", stay: "체류 60분", cost: 0, packing: ["보조배터리"] },
  { id: "jp-sapporo", region: "JP", dest: /삿포로|홋카이도/, type: "festival", from: "02-04", to: "02-11", title: "삿포로 눈축제",
    desc: "2월 초 삿포로 오도리공원 눈조각 축제.", tip: "숙소가 몇 배로 뛰니 지금 바로 잡아야 해요.", suggestTime: "18:00", stay: "체류 120분", cost: 0, packing: ["핫팩", "보조배터리"] },
  { id: "jp-hanami", region: "JP", type: "festival", from: "03-20", to: "04-10", title: "벚꽃 시즌",
    desc: "벚꽃 명소가 붐비고 숙소 가격이 최고치예요.", tip: "평일 아침 방문, 숙소는 조기 예약.", suggestTime: "09:00", stay: "체류 90분", cost: 0, packing: ["보조배터리", "편한 신발"] },
  { id: "jp-gw", region: "JP", type: "crowd", from: "04-29", to: "05-05", title: "골든위크",
    desc: "일본 최대 연휴로 교통·숙소가 매진돼요.", tip: "GW는 피하거나 최소 2달 전 예약하세요." },
  { id: "jp-obon", region: "JP", type: "crowd", from: "08-13", to: "08-16", title: "오봉 연휴",
    desc: "귀성·여행 인파로 신간선·숙소가 붐벼요.", tip: "이동일을 피하고 지정석을 미리 잡으세요." },
  { id: "th-songkran", region: "TH", type: "festival", from: "04-13", to: "04-15", title: "송크란 (물축제)",
    desc: "태국 전역에서 물을 뿌리는 신년 축제.", tip: "전자기기 방수, 귀중품은 호텔에 두세요.", suggestTime: "13:00", stay: "체류 120분", cost: 0, packing: ["방수팩", "여분 옷", "수건"] },
  { id: "th-cny", region: "TH", type: "crowd", yearDates: { "2027": ["02-05", "02-08"] }, title: "중국설날 혼잡",
    desc: "차이나타운·관광지가 매우 붐비고 일부 상점이 휴무해요.", tip: "예약·이동 시간을 여유 있게 잡세요." },
  { id: "tw-cny", region: "TW", type: "crowd", yearDates: { "2027": ["02-05", "02-10"] }, title: "설날 연휴 (Lunar New Year)",
    desc: "대만 최대 연휴로 야시장·관광지가 혼잡하고 상점 휴무가 많아요.", tip: "연휴 마지막 날은 귀경 교통이 막혀요." },
  { id: "vn-tet", region: "VN", type: "crowd", yearDates: { "2027": ["02-05", "02-09"] }, title: "뗏(Tết) 연휴",
    desc: "베트남 설 연휴로 상당수 상점·식당이 문을 닫아요.", tip: "연휴엔 호텔 식당 위주로 계획하세요." },
  { id: "sg-cny", region: "SG", type: "festival", yearDates: { "2027": ["02-05", "02-08"] }, title: "중국설날 · Chingay",
    desc: "차이나타운 야시장과 Chingay 퍼레이드.", tip: "퍼레이드 구간은 교통 통제가 있어요.", suggestTime: "19:30", stay: "체류 90분", cost: 0, packing: ["보조배터리", "편한 신발"] },
  { id: "us-thanksgiving", region: "US", type: "crowd", yearDates: { "2026": ["11-26", "11-27"], "2027": ["11-25", "11-26"] }, title: "추수감사절 연휴",
    desc: "미국 최대 이동 연휴 — 항공·도로가 극도로 붐빕니다.", tip: "이 기간 항공권은 일찍, 렌터카는 필수 예약하세요." },
  { id: "us-july4", region: "US", type: "festival", from: "07-04", to: "07-04", title: "독립기념일",
    desc: "불꽃놀이·퍼레이드가 열리고 관광지가 붐빕니다.", tip: "불꽃 명소는 일찍 자리잡아야 해요.", suggestTime: "20:00", stay: "체류 90분", cost: 0, packing: ["보조배터리", "방석"] },
  { id: "fr-bastille", region: "FR", type: "festival", from: "07-14", to: "07-14", title: "바스티유의 날",
    desc: "에펠탑 불꽃놀이와 퍼레이드가 열려요.", tip: "지하철 통제·인파에 대비하세요.", suggestTime: "20:00", stay: "체류 90분", cost: 0, packing: ["보조배터리"] },
  { id: "gb-xmas", region: "GB", type: "crowd", from: "12-24", to: "12-26", title: "크리스마스 휴무",
    desc: "12/25은 대부분 상점·교통이 멈춰요.", tip: "당일은 호텔 식사 위주로 준비하세요." }
];

/* =====================================================================
   해외여행 실시간 환율 (살 때 / 팔 때 현찰 예상가 + 미니 환산기)
   ===================================================================== */
export const FX_BY_COUNTRY = {
  "호주": "AUD", "일본": "JPY", "미국": "USD", "유럽": "EUR", "유럽 (솅겐)": "EUR",
  "태국": "THB", "베트남": "VND", "대만": "TWD", "싱가포르": "SGD"
};
export const FX_FALLBACK = { AUD: 950, JPY: 9.4, USD: 1450, EUR: 1570, THB: 42.5, VND: 0.057, TWD: 45, SGD: 1080 };
export const FX_META = {
  AUD: { sym: "A$", dec: 2 }, JPY: { sym: "¥", dec: 0 }, USD: { sym: "$", dec: 2 },
  EUR: { sym: "€", dec: 2 }, THB: { sym: "฿", dec: 2 }, VND: { sym: "₫", dec: 0 },
  TWD: { sym: "NT$", dec: 2 }, SGD: { sym: "S$", dec: 2 }
};
export const FX_SPREAD = 0.0175;

/* =====================================================================
   🧳 짐 챙기기 (스마트 패킹 리스트)
   ===================================================================== */
export const PACKING_GENDERS = [
  { key: "female", label: "👩 여성" },
  { key: "male", label: "👨 남성" }
];
export const PACKING_AGES = [
  { key: "10", label: "10대" }, { key: "20", label: "20대" },
  { key: "30", label: "30대" }, { key: "40", label: "40대+" }
];
export const PACKING_STYLES = [
  { key: "couple", label: "💑 커플여행" },
  { key: "honeymoon", label: "💍 신혼여행" },
  { key: "anniversary", label: "💐 부부기념일" },
  { key: "friends", label: "👯 친구끼리" },
  { key: "solo", label: "🧳 혼자여행" },
  { key: "family", label: "👨‍👩‍👧 가족여행" }
];
// 짐 카테고리는 국내·해외 공통으로 📷 촬영과 📦 기타를 분리해 쓴다
export const PACKING_CAMERA_GROUP = "📷 촬영";
export const PACKING_ETC_GROUP = "📦 기타";
export const PACKING_VISION_GROUP = "👓 안경·렌즈";
// 촬영 장비로 보이는 이름(삼각대·셀카봉 등)은 📷 촬영으로 모은다
export const PACKING_CAMERA_RE = /(삼각대|셀카봉|카메라|짐벌|액션캠|고프로|gopro|촬영|플래시|메모리카드|sd카드|드론)/i;
// 안경·렌즈 용품은 👓 안경·렌즈로 따로 모은다 (카메라 렌즈는 제외)
export const PACKING_VISION_RE = /(안경|콘택트|인공눈물|보존액|렌즈\s*케이스|렌즈\s*세척|렌즈\s*용품|소프트렌즈|하드렌즈|도수)/i;
export const PACKING_VISION = [
  { key: "none", label: "해당 없음" },
  { key: "glasses", label: "👓 안경" },
  { key: "lens", label: "👁️ 콘택트렌즈" },
  { key: "both", label: "👓👁️ 둘 다" }
];
export const PERIOD_ITEM_NAMES = ["생리대 중형", "생리대 대형", "오버나이트 생리대", "생리통 진통제", "여분 속옷 (생리 대비)"];

/* =====================================================================
   신규 루트 스타일 칩 (여행지 성격에 맞춰 변경)
   ===================================================================== */
export const COASTAL_DESTS = ["부산", "제주", "강릉", "여수", "속초", "시드니", "오키나와", "해운대", "광안리", "다낭", "푸켓", "하와이", "호놀룰루", "산토리니", "니스", "보라카이", "세부"];
export const INLAND_DESTS = ["서울", "경주", "대구", "대전", "전주", "교토", "파리", "방콕", "런던", "도쿄", "오사카", "로마", "프라하", "타이베이", "하노이", "뉴욕"];