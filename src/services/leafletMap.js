// @module src/services/leafletMap.js
// 해외용 Leaflet/OSM 로드 · 지도 표면
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { leafletApi, mapZoomToLevel } from "./mapEngine.js";
import { pinHtml } from "../ui/pinMerge.js";
import { defaultMapView } from "../ui/home.js";


export const LEAFLET_CSS_URL = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
export const LEAFLET_JS_URL = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";

export function createLeafletSurface(hostId, opts = {}) {
  const L = leafletApi();
  const host = document.getElementById(hostId);
  if (!L || !host) return null;
  const view = defaultMapView();
  const center = opts.center || view.center;
  const zoom = opts.zoom != null ? opts.zoom : view.zoom;
  let map;
  if (hostId === "home-map") {
    map = L.map("home-map", {
      zoomControl: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      dragging: true,
      touchZoom: true,
      boxZoom: true,
      keyboard: true,
      zoomSnap: 0.5,
      attributionControl: false
    }).setView(center, zoom);
    if (map.zoomControl) map.zoomControl.setPosition("topright");
  } else {
    map = L.map(host, { zoomControl: true }).setView(center, zoom);
  }
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
  const layer = L.layerGroup().addTo(map);
  let popupOpenedAt = 0;
  let alive = true;

  map.on("popupopen", () => { popupOpenedAt = Date.now(); });

  const surface = {
    backend: "leaflet",
    get alive() { return alive; },
    get lastPopupAt() { return popupOpenedAt; },
    raw: map,
    hostEl() { return host; },
    relayout() { if (alive) { try { map.invalidateSize(); } catch (e) {} } },
    invalidateSize() { surface.relayout(); },
    getZoom() { return map.getZoom(); },
    getLevel() { return mapZoomToLevel(map.getZoom()); },
    applyDefaultView() {
      const v = defaultMapView();
      try { map.setView(v.center, v.zoom, { animate: false }); } catch (e) {}
    },
    setView(ll, z) {
      if (!ll) return;
      try { map.setView(ll, z != null ? z : 15, { animate: false }); } catch (e) {}
    },
    flyTo(ll, z) {
      if (!ll) return;
      try { map.flyTo(ll, z != null ? z : 15, { duration: 0.5 }); } catch (e) { try { map.setView(ll, z != null ? z : 15); } catch (e2) {} }
    },
    fitBounds(lls, pad = {}) {
      const list = (lls || []).filter(ll => Array.isArray(ll) && isFinite(ll[0]) && isFinite(ll[1]));
      if (!list.length) return;
      const options = {
        paddingTopLeft: [Number(pad.left) || 0, Number(pad.top) || 0],
        paddingBottomRight: [Number(pad.right) || 0, Number(pad.bottom) || 0]
      };
      if (pad.maxZoom != null) options.maxZoom = pad.maxZoom;
      try { map.fitBounds(list, options); } catch (e) {}
    },
    containerPoint(ll) {
      try {
        const p = map.latLngToContainerPoint(L.latLng(ll[0], ll[1]));
        return { x: p.x, y: p.y };
      } catch (e) { return null; }
    },
    fromContainerPoint(pt) {
      try {
        const ll = map.containerPointToLatLng(L.point(pt.x, pt.y));
        return [ll.lat, ll.lng];
      } catch (e) { return null; }
    },
    clearMarkers() { try { layer.clearLayers(); } catch (e) {} },
    clearShapes() {},   // Leaflet 폴백에서는 마커 레이어가 선까지 함께 지운다
    clear() { surface.clearMarkers(); surface.closePopup(); },
    showPopup(html, ll) {
      if (!html || !ll) return;
      try { L.popup({ closeButton: true, offset: [0, -8], autoPan: false }).setLatLng(ll).setContent(html).openOn(map); } catch (e) {}
    },
    closePopup() { try { map.closePopup(); } catch (e) {} },
    addMarker(m) {
      const size = Number(m.size) || 22;
      const icon = L.divIcon({
        className: "",
        html: m.html != null ? m.html : pinHtml(m.num, m.active, m.homePin),
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2]
      });
      const mk = L.marker(m.ll, { icon, riseOnHover: true, zIndexOffset: Number(m.zIndexOffset) || 0 }).addTo(layer);
      if (m.popup) mk.bindPopup(m.popup, { offset: [0, -8], autoPan: false });
      return {
        ll: m.ll,
        openPopup() { try { mk.openPopup(); } catch (e) {} },
        close() { try { mk.closePopup(); } catch (e) {} }
      };
    },
    polyline(lls, style = {}) {
      const list = (lls || []).filter(Boolean);
      if (list.length < 2) return;
      L.polyline(list, {
        color: style.color || "#0284c7",
        weight: style.weight || 3,
        dashArray: style.dashArray || null,
        opacity: style.opacity != null ? style.opacity : 0.85
      }).addTo(layer);
    },
    on(evt, fn) { try { map.on(evt, fn); } catch (e) {} },
    once(evt, fn) { try { map.once(evt, fn); } catch (e) {} },
    destroy() {
      alive = false;
      try { map.remove(); } catch (e) {}
    }
  };
  return surface;
}