// @module src/state/appState.js
// 앱 전역에서 함께 쓰는 상태 값(여행 상태·현재 날짜·편집 모드 등)과 URL 파라미터
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { DEFAULT_SB } from "../config/constants.js";
import { loadMyProfile, loadState, migrateLegacyProfileData } from "./store.js";


export const urlParams = new URLSearchParams(location.search);
export const urlTripParam = urlParams.get("trip");
export const isInviteLink = urlParams.get("invite") === "1";
globalThis.isNewFlow = urlParams.get("new") === "1";
globalThis.pendingNewTripSetup = isNewFlow;
globalThis.currentSyncId = urlTripParam || DEFAULT_SB.syncId;
globalThis.myProfile = loadMyProfile();
globalThis.draftAvatarDataUrl = myProfile.avatar || "";
globalThis.state = loadState();
globalThis.currentDay = 1;
globalThis.editMode = false;
globalThis.sbClient = null;
globalThis.sbChannel = null;
globalThis.saveTimer = null;
globalThis.entryChoiceDone = false;     // ?new=1 첫 화면(기존/신규) 선택 여부
globalThis.profileCreateFresh = false;   // '새 프로필'을 기존 프로필 수정이 아닌 새 계정으로 만들지
globalThis.inviteEntryDismissed = false; // 초대 링크 화면에서 '내 여행으로'로 빠져나왔는지
try { migrateLegacyProfileData(); } catch (e) { console.warn("profile migrate", e); }
globalThis.__kakaoGeocoder = null;

globalThis.trFromCoord = null;
globalThis.trToCoord = null;
globalThis.trSearchSide = "from";
globalThis.trRouteCache = null;
globalThis.pickedLat = null;
globalThis.pickedLng = null;
// 📍 저장한 거점·검색에서 확정된 위치 정보 (장소명이 아니라 좌표·주소가 실제로 채워졌는지)
globalThis.pickedAddress = "";
globalThis.pickedCoordPromise = null;
globalThis.pickedCoordSeq = 0;   // '출발좌표>도착좌표' → 루트 3개 (같은 구간은 다시 부르지 않는다)
globalThis.pmFromCoord = null;               // { lat, lng, name }
globalThis.pmToCoord = null;                // 지금 화면의 '출발>도착' 키
globalThis.pmTransitSeq = 0;                 // 늦게 도착한 응답이 화면을 덮지 않게 하는 순번
globalThis.pmTransitTimer = null;
globalThis.editingAlertId = null;

/* =====================================================================
   📅 숙소 예약 → 일정 자동 배치 (매일 밤 마지막 · 다음 날 아침 맨 처음)
      + 마지막 장소→호텔 / 호텔→첫 장소 이동 시간·최적 루트 계산
   ===================================================================== */
globalThis.bkSchedCoords = null;
globalThis.bkSchedStation = null;        // 🚇 호텔 좌표 기준 가장 가까운 지하철역
globalThis.bkStationLoading = false;
globalThis.savedPlacePickCoords = null;

globalThis.splashDone = false;

globalThis.mustVisitSpots = [];
globalThis.packingDraftSeq = 0;