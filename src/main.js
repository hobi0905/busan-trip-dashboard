// @module src/main.js
// 앱 부팅과 초기 렌더
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { renderHeader } from "./ui/header.js";
import { attachAllPlaceAutocompletes } from "./ui/placeAutocomplete.js";
import { renderTimeline, updateDayFloatBar } from "./ui/timeline.js";
import { bootMapEngine } from "./services/mapEngine.js";
import { renderDayMap } from "./ui/dayMap.js";
import { renderHome } from "./ui/home.js";
import { renderExpenses } from "./ui/expenses.js";
import { autoRefreshWeather, renderWeather } from "./ui/weather.js";
import { renderChecklist } from "./ui/checklist.js";
import { checkInviteFlow, updateAccessGate } from "./ui/profile.js";
import { registerMyTrip, renderMyTrips } from "./ui/trips.js";
import { checkTripGoneGate, initSupabaseFromStorage } from "./state/cloudSync.js";
import { initRecommendSelectors, renderRouteStyleChips } from "./ui/recommend.js";
import { applyThemeColor, DEFAULT_THEME, normalizeThemeColor } from "./ui/theme.js";
import { ensureAirportOutfitAlert } from "./domain/openingHours.js";
import { renderExchangeRate } from "./services/exchangeRate.js";
import { renderPacking } from "./domain/packing.js";
import { applyViewModeClasses, buildPcTimeline, getViewMode, pcHandleViewportChange, syncViewModeButtons, updatePcMetrics } from "./ui/viewMode.js";
// 🚀 정식 출시 준비 — PWA(Service Worker) · 이메일 로그인 · 약관
import { registerServiceWorker, watchServiceWorkerUpdate, showUpdateBanner, applyUpdate, canUseServiceWorker } from "./services/pwa.js";
import { accountImportLegacy, accountOpenTrip, accountRequestJoin, accountSaveCurrentTrip, authLogout, closeAuthModal, initAuth, openAuthModal, refreshAccountTrips, refreshAuthState, renderAccountBox, setAuthMode, submitAuthLogin, submitAuthNewPassword, submitAuthReset, submitAuthSignup, updateAuthJoinContext } from "./ui/auth.js";
import { closePrivacyModal, closeTermsModal, openPrivacyModal, openTermsModal } from "./ui/legal.js";


window.addEventListener("resize", pcHandleViewportChange);
window.addEventListener("orientationchange", pcHandleViewportChange);
try {
  const pcMq = window.matchMedia("(min-width: 960px)");
  if (pcMq.addEventListener) pcMq.addEventListener("change", pcHandleViewportChange);
  else if (pcMq.addListener) pcMq.addListener(pcHandleViewportChange);
} catch (e) { console.warn(e); }

export function renderAll() {
  const themeColor = normalizeThemeColor(state.meta?.themeColor);
  if (state.meta) state.meta.themeColor = themeColor;
  applyThemeColor(themeColor);
  registerMyTrip(currentSyncId, state.meta);
  try { ensureAirportOutfitAlert(); } catch (e) { console.warn(e); }
  renderHeader();
  renderTimeline();
  renderDayMap();
  renderExpenses();
  renderWeather();
  renderChecklist();
  renderMyTrips();
  renderPacking();
  renderExchangeRate();
  initRecommendSelectors();
  checkInviteFlow();
  checkTripGoneGate();
  updateDayFloatBar();
  try { renderHome(); } catch (e) { console.warn(e); }
}

try { applyViewModeClasses(getViewMode()); syncViewModeButtons(getViewMode()); } catch (e) { console.warn("view mode", e); }
try { buildPcTimeline(); updatePcMetrics(); } catch (e) { console.warn("pc layout", e); }
try { attachAllPlaceAutocompletes(); } catch (e) { console.warn("autocomplete", e); }
// 🗺️ 지도 SDK 부팅 — 카카오맵을 먼저 받고, 실패하면 Leaflet/OSM으로 내려간다
try { bootMapEngine(); } catch (e) { console.warn("map boot", e); }
try { renderAll(); } catch (e) { console.error("renderAll error:", e); }
try { initSupabaseFromStorage(); } catch (e) { console.error("supabase init error:", e); }
// 🚀 PWA · 정식 로그인 부팅 (실패해도 앱 화면은 그대로 뜨게 각각 감싼다)
try { watchServiceWorkerUpdate(); registerServiceWorker(); } catch (e) { console.warn("pwa boot", e); }
try { initAuth(); } catch (e) { console.warn("auth boot", e); }
// 📱 홈 화면 바로가기(?tab=timeline 등)로 바로 그 탭을 열어 준다
try {
  const startTab = new URLSearchParams(location.search).get("tab");
  const TAB_ALIAS = { timeline: "timeline", expenses: "expenses", home: "home", recommend: "recommend", packing: "packing", weather: "weather", checklist: "checklist", mypage: "mypage", sync: "sync" };
  if (startTab && TAB_ALIAS[startTab]) {
    setTimeout(() => {
      try {
        if (startTab === "sync") openSyncTab(); else switchTab(TAB_ALIAS[startTab]);
      } catch (e) { console.warn("start tab", e); }
    }, 350);
  }
} catch (e) {}
setTimeout(() => {
  try { autoRefreshWeather(); } catch (e) { console.warn(e); }
  try { renderRouteStyleChips(); } catch (e) { console.warn(e); }
}, 900);
// 렌더링이 끝난 즉시 스플래시를 걷어내고 바로 진입 (0.2초 페이드아웃)
(function finishSplash() {
  splashDone = true;
  const sp = document.getElementById("splash-screen");
  if (sp) {
    sp.classList.add("hide");
    setTimeout(() => { sp.style.display = "none"; }, 200);
  }
  updateAccessGate();
})();
/* 인라인 onclick bridge — HTML의 on* 속성은 전역 함수만 찾으므로 모듈의 함수를 window에 연결한다 */
import { splitExpenseEvenly } from "./domain/expenseSplitter.js";
import { requestWebNotif } from "./domain/bookingAlerts.js";
import { closePlacePhoto } from "./services/placePhoto.js";
import { focusSavedPlaceChips } from "./ui/placeAutocomplete.js";
import { toggleEditMode } from "./ui/timeline.js";
import { applyTransitText, calcTransitEstimate, closeTransitModal, handleTransitCapture, openTransitModal, renderTransitPredictions, saveTransitItem, searchTransitPlace } from "./ui/transitModal.js";
import { closeActionHelp, closeDangerConfirm, openActionHelp } from "./ui/modals.js";
import { closeMemoModal, openMemoModal, saveMemoItem } from "./ui/memo.js";
import { closePlaceModal, openPlaceModal, savePlaceEdit, searchPlaceOnMap, setPlaceMode } from "./ui/placeModal.js";
import { onRouteEndpointEdited } from "./services/transitProxy.js";
import { clearBetweenRouteFromModal, closeBetweenRouteModal } from "./ui/betweenRoutes.js";
import { applyBulkMenuText } from "./services/ocr.js";
import { addCustomMenuItem, closeMenuModal, handleMenuImageFiles, saveMenuSelection } from "./ui/menu.js";
import { bigMapStep, closeBigMap, openBigMap } from "./ui/dayMap.js";
import { openTimelineFromHome, toggleHomeSheet } from "./ui/home.js";
import { addExpense, closeExpenseEditModal, saveExpenseEdit, toggleExpenseIncludeFromModal } from "./ui/expenses.js";
import { refreshCityWeather, saveHomeCity } from "./ui/weather.js";
import { addChecklist } from "./ui/checklist.js";
import { closeAppSyncHelp, jumpToChecklist, openAppSyncHelp, syncBookingApps } from "./ui/bookingApps.js";
import { closeBookingModal, onBookingBookerChange, onBookingPayChange, saveBooking } from "./ui/hotelCards.js";
import { findBookingHotelCoords, onBookingNameInput, onBookingScheduleToggle, previewBookingRoute, searchBookingHotelByName, searchBookingHotelCoords } from "./ui/hotelSchedule.js";
import { closePlacesModal, openPlacesModal, savePlaceFromModal, searchSavedPlaceAddress } from "./ui/placesModal.js";
import { changeMyPassword, chooseEntry, closeMembersModal, closeProfileModal, closeShareModal, closeUserProfileCard, copyShareUrl, deleteMyProfile, exitJoinGate, handleAvatarUpload, logoutCurrentProfile, openInviteShare, openMembersModal, openProfileModal, openShareModal, saveMyPageInfo, setProfileMode, shareViaNative, submitProfileModal, switchProfileFromJoin, toggleProfileForm, unlockTrip } from "./ui/profile.js";
import { closeNewTripModal, closeNewTripSetupModal, closeOverseasSetupModal, closeTripTypeModal, closeTripsModal, closeWelcomeHostModal, copyNewUserStartUrl, createGuidedTrip, createNewTrip, createOverseasTrip, enterAsNewHost, goToFreshStart, openNewTripModal, openTripTypeModal, openTripsModal, pickTripType, renameCurrentTrip, renderOverseasPreview, resetDefault } from "./ui/trips.js";
import { exportJson, importJson, pullFromCloud, pushToCloud } from "./state/cloudSync.js";
import { openMyPageTab, openSyncTab, setWeatherPackingView, switchTab } from "./ui/tabs.js";
import { markRecommendDestEdited, runPlaceRecommend, setRecommendMode, updateRecommendAfterOptions } from "./ui/recommend.js";
import { closeThemeModal, openThemeModal, selectThemeColor } from "./ui/theme.js";
import { clearRouletteThemes, setRouletteLength, setRoulettePeople, setRouletteRegion, spinRoulette, toggleRouletteBox } from "./ui/roulette.js";
import { addMustSpot, generateNewRoute, optimizeMustVisitRoute } from "./domain/routeOptimizer.js";
import { refreshBusinessHours } from "./domain/openingHours.js";
import { checkTripVariables, closeVarModal, syncVarCheck } from "./domain/tripChecks.js";
import { applyAllBenefits, checkTripBenefits, closeBenefitModal, openBenefitLiveTop, syncBenefitCheck } from "./domain/benefits.js";
import { pcGoTab, setViewMode } from "./ui/viewMode.js";
import { fillTripSetupFromRoulette, setRouletteParty, setRouletteTheme } from "./ui/roulette.js";
import { setPhraseLang } from "./ui/phrasebook.js";
import { cancelCheckEdit, delCheck, saveCheckEdit, startCheckEdit, toggleCheck } from "./ui/checklist.js";
import { approveMember, forgetProfile, openUserProfileCard, rejectMember, sendJoinRequest, switchProfile, toggleMyLike } from "./ui/profile.js";
import { homeFocusPin, setHomeDay } from "./ui/home.js";
import { deleteTrip, leaveTrip, selectOverseasCountry } from "./ui/trips.js";
import { pickRecWeatherMode, pickRouteStyle, saveSelectedRecommendations, updateRecommendCount } from "./ui/recommend.js";
import { chgMenuQty, commitMenuRow, editMenuRow, removeMenuRow, setMenuRowName, setMenuRowPrice } from "./ui/menu.js";
import { applyTaxiPrediction, pickTransitPlace } from "./ui/transitModal.js";
import { deleteSavedPlace, editSavedPlace, pickSavedPlaceCoords } from "./ui/placesModal.js";
import { useLodgingArea } from "./ui/lodging.js";
import { fillHotelSearchAndSearch, pickBookingHotelCoords, pickBookingHotelName, pickHotelFallbackStation } from "./ui/hotelSchedule.js";
import { deleteBooking, openBookingModal } from "./ui/hotelCards.js";
import { cycleStatus, delExpense, fillExpensePayerFull, onExpensePayerInput, openExpenseEditModal } from "./ui/expenses.js";
import { pickBetweenRoute } from "./ui/betweenRoutes.js";
import { selectSearchPlace } from "./ui/placeModal.js";
import { setDay, toggleTimelineCard } from "./ui/timeline.js";
import { addPackingItem, cancelPackingSetup, chgPackingQty, confirmPackingSetup, delPackingItem, pickPackingChip, reopenPackingSetup, resetPackingChecks, savePackingNow, setPackingName, setPackingQty, togglePackingItem, togglePeriodMode } from "./domain/packing.js";
import { addCompanion, applyInvitedCompanion, fillInvitedCompanions, removeCompanion, renameCompanion } from "./domain/expenseSplitter.js";
import { applyGeneratedRoute, removeMustSpot } from "./domain/routeOptimizer.js";
import { addVariableToItinerary, applyCrowdMemo } from "./domain/tripChecks.js";
import { cancelAlertEdit, deleteAlert, downloadAlertIcs, saveAlertEdit, startEditAlert, toggleAlertOffset } from "./domain/bookingAlerts.js";
import { applyBenefitIdx, openBenefitLiveIdx } from "./domain/benefits.js";
import { switchTrip } from "./state/cloudSync.js";
import { loadRouteRecommendations, selectRouteRecommendation } from "./services/transitProxy.js";
import { applySavedPlace } from "./services/places.js";
import { fxConvert, refreshExchangeRate } from "./services/exchangeRate.js";
import { clearBetweenRoute, openBetweenRouteModal, toggleBetweenRouteDetail } from "./ui/betweenRoutes.js";
import { deleteItem, duplicateTimelineItem } from "./ui/timeline.js";
import { openMenuModal } from "./ui/menu.js";
import { removeMember, toggleMemberRole } from "./ui/profile.js";

Object.assign(window, { accountImportLegacy, accountOpenTrip, accountRequestJoin, accountSaveCurrentTrip, applyUpdate, authLogout, canUseServiceWorker, closeAuthModal, closePrivacyModal, closeTermsModal, openAuthModal, openPrivacyModal, openTermsModal, refreshAccountTrips, refreshAuthState, renderAccountBox, setAuthMode, showUpdateBanner, submitAuthLogin, submitAuthNewPassword, submitAuthReset, submitAuthSignup, updateAuthJoinContext, addChecklist, addCompanion, addCustomMenuItem, addExpense, addMustSpot, addPackingItem, addVariableToItinerary, applyAllBenefits, applyBenefitIdx, applyBulkMenuText, applyCrowdMemo, applyGeneratedRoute, applyInvitedCompanion, applySavedPlace, applyTaxiPrediction, applyTransitText, approveMember, bigMapStep, calcTransitEstimate, cancelAlertEdit, cancelCheckEdit, cancelPackingSetup, changeMyPassword, checkTripBenefits, checkTripVariables, chgMenuQty, chgPackingQty, chooseEntry, clearBetweenRoute, clearBetweenRouteFromModal, clearRouletteThemes, closeActionHelp, closeAppSyncHelp, closeBenefitModal, closeBetweenRouteModal, closeBigMap, closeBookingModal, closeDangerConfirm, closeExpenseEditModal, closeMembersModal, closeMemoModal, closeMenuModal, closeNewTripModal, closeNewTripSetupModal, closeOverseasSetupModal, closePlaceModal, closePlacePhoto, closePlacesModal, closeProfileModal, closeShareModal, closeThemeModal, closeTransitModal, closeTripTypeModal, closeTripsModal, closeUserProfileCard, closeVarModal, closeWelcomeHostModal, commitMenuRow, confirmPackingSetup, copyNewUserStartUrl, copyShareUrl, createGuidedTrip, createNewTrip, createOverseasTrip, cycleStatus, delCheck, delExpense, delPackingItem, deleteAlert, deleteBooking, deleteItem, deleteMyProfile, deleteSavedPlace, deleteTrip, downloadAlertIcs, duplicateTimelineItem, editMenuRow, editSavedPlace, enterAsNewHost, exitJoinGate, exportJson, fillExpensePayerFull, fillHotelSearchAndSearch, fillInvitedCompanions, fillTripSetupFromRoulette, findBookingHotelCoords, focusSavedPlaceChips, forgetProfile, fxConvert, generateNewRoute, goToFreshStart, handleAvatarUpload, handleMenuImageFiles, handleTransitCapture, homeFocusPin, importJson, jumpToChecklist, leaveTrip, loadRouteRecommendations, logoutCurrentProfile, markRecommendDestEdited, onBookingBookerChange, onBookingNameInput, onBookingPayChange, onBookingScheduleToggle, onExpensePayerInput, onRouteEndpointEdited, openActionHelp, openAppSyncHelp, openBenefitLiveIdx, openBenefitLiveTop, openBetweenRouteModal, openBigMap, openBookingModal, openExpenseEditModal, openInviteShare, openMembersModal, openMemoModal, openMenuModal, openMyPageTab, openNewTripModal, openPlaceModal, openPlacesModal, openProfileModal, openShareModal, openSyncTab, openThemeModal, openTimelineFromHome, openTransitModal, openTripTypeModal, openTripsModal, openUserProfileCard, optimizeMustVisitRoute, pcGoTab, pickBetweenRoute, pickBookingHotelCoords, pickBookingHotelName, pickHotelFallbackStation, pickPackingChip, pickRecWeatherMode, pickRouteStyle, pickSavedPlaceCoords, pickTransitPlace, pickTripType, previewBookingRoute, pullFromCloud, pushToCloud, refreshBusinessHours, refreshCityWeather, refreshExchangeRate, rejectMember, removeCompanion, removeMember, removeMenuRow, removeMustSpot, renameCompanion, renameCurrentTrip, renderOverseasPreview, renderTransitPredictions, reopenPackingSetup, requestWebNotif, resetDefault, resetPackingChecks, runPlaceRecommend, saveAlertEdit, saveBooking, saveCheckEdit, saveExpenseEdit, saveHomeCity, saveMemoItem, saveMenuSelection, saveMyPageInfo, savePackingNow, savePlaceEdit, savePlaceFromModal, saveSelectedRecommendations, saveTransitItem, searchBookingHotelByName, searchBookingHotelCoords, searchPlaceOnMap, searchSavedPlaceAddress, searchTransitPlace, selectOverseasCountry, selectRouteRecommendation, selectSearchPlace, selectThemeColor, sendJoinRequest, setDay, setHomeDay, setMenuRowName, setMenuRowPrice, setPackingName, setPackingQty, setPhraseLang, setPlaceMode, setProfileMode, setRecommendMode, setRouletteLength, setRouletteParty, setRoulettePeople, setRouletteRegion, setRouletteTheme, setViewMode, setWeatherPackingView, shareViaNative, spinRoulette, splitExpenseEvenly, startCheckEdit, startEditAlert, submitProfileModal, switchProfile, switchProfileFromJoin, switchTab, switchTrip, syncBenefitCheck, syncBookingApps, syncVarCheck, toggleAlertOffset, toggleBetweenRouteDetail, toggleCheck, toggleEditMode, toggleExpenseIncludeFromModal, toggleHomeSheet, toggleMemberRole, toggleMyLike, togglePackingItem, togglePeriodMode, toggleProfileForm, toggleRouletteBox, toggleTimelineCard, unlockTrip, updateRecommendAfterOptions, updateRecommendCount, useLodgingArea });;;
