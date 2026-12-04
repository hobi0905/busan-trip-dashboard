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
import { applyThemeColor } from "./ui/theme.js";
import { ensureAirportOutfitAlert } from "./domain/openingHours.js";
import { renderExchangeRate } from "./services/exchangeRate.js";
import { renderPacking } from "./domain/packing.js";
import { applyViewModeClasses, buildPcTimeline, getViewMode, pcHandleViewportChange, syncViewModeButtons, updatePcMetrics } from "./ui/viewMode.js";


window.addEventListener("resize", pcHandleViewportChange);
window.addEventListener("orientationchange", pcHandleViewportChange);
try {
  const pcMq = window.matchMedia("(min-width: 960px)");
  if (pcMq.addEventListener) pcMq.addEventListener("change", pcHandleViewportChange);
  else if (pcMq.addListener) pcMq.addListener(pcHandleViewportChange);
} catch (e) { console.warn(e); }

export function renderAll() {
  applyThemeColor(state.meta?.themeColor || "#0284c7");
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

Object.assign(window, { addChecklist, addCustomMenuItem, addExpense, addMustSpot, applyAllBenefits, applyBulkMenuText, applyTransitText, bigMapStep, calcTransitEstimate, changeMyPassword, checkTripBenefits, checkTripVariables, chooseEntry, clearBetweenRouteFromModal, clearRouletteThemes, closeActionHelp, closeAppSyncHelp, closeBenefitModal, closeBetweenRouteModal, closeBigMap, closeBookingModal, closeDangerConfirm, closeExpenseEditModal, closeMembersModal, closeMemoModal, closeMenuModal, closeNewTripModal, closeNewTripSetupModal, closeOverseasSetupModal, closePlaceModal, closePlacePhoto, closePlacesModal, closeProfileModal, closeShareModal, closeThemeModal, closeTransitModal, closeTripTypeModal, closeTripsModal, closeUserProfileCard, closeVarModal, closeWelcomeHostModal, copyNewUserStartUrl, copyShareUrl, createGuidedTrip, createNewTrip, createOverseasTrip, deleteMyProfile, enterAsNewHost, exitJoinGate, exportJson, findBookingHotelCoords, focusSavedPlaceChips, generateNewRoute, goToFreshStart, handleAvatarUpload, handleMenuImageFiles, handleTransitCapture, importJson, jumpToChecklist, logoutCurrentProfile, markRecommendDestEdited, onBookingBookerChange, onBookingNameInput, onBookingPayChange, onBookingScheduleToggle, onRouteEndpointEdited, openActionHelp, openAppSyncHelp, openBenefitLiveTop, openBigMap, openInviteShare, openMembersModal, openMemoModal, openMyPageTab, openNewTripModal, openPlaceModal, openPlacesModal, openProfileModal, openShareModal, openSyncTab, openThemeModal, openTimelineFromHome, openTransitModal, openTripTypeModal, openTripsModal, optimizeMustVisitRoute, pcGoTab, pickTripType, previewBookingRoute, pullFromCloud, pushToCloud, refreshBusinessHours, refreshCityWeather, renameCurrentTrip, renderOverseasPreview, renderTransitPredictions, requestWebNotif, resetDefault, runPlaceRecommend, saveBooking, saveExpenseEdit, saveHomeCity, saveMemoItem, saveMenuSelection, saveMyPageInfo, savePlaceEdit, savePlaceFromModal, saveTransitItem, searchBookingHotelByName, searchBookingHotelCoords, searchPlaceOnMap, searchSavedPlaceAddress, searchTransitPlace, selectThemeColor, setPlaceMode, setProfileMode, setRecommendMode, setRouletteLength, setRoulettePeople, setRouletteRegion, setViewMode, setWeatherPackingView, shareViaNative, spinRoulette, splitExpenseEvenly, submitProfileModal, switchProfileFromJoin, switchTab, syncBenefitCheck, syncBookingApps, syncVarCheck, toggleEditMode, toggleExpenseIncludeFromModal, toggleHomeSheet, toggleProfileForm, toggleRouletteBox, unlockTrip, updateRecommendAfterOptions });
