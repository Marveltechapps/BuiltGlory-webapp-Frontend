'use client';

import { useEffect, useRef, useState } from 'react';
import type { LayerGroup, Map as LeafletMap, Marker } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cityCenter } from '../../lib/catalog';
import { cx } from '../../lib/format';
import { forwardGeocode } from '../../services/geoService';

export interface LiveMapPin {
  id: string;
  latitude: number;
  longitude: number;
  label?: string;
}

interface LiveMapProps {
  pins?: LiveMapPin[];
  /** Used when there is no pin, and as the place the map opens on. */
  center?: { latitude: number; longitude: number } | null;
  height?: number | string;
  /** Pin drawn highlighted (hovered card or selected pin). */
  activeId?: string | null;
  className?: string;
  /** Click or drag the pin to choose a point. */
  pickable?: boolean;
  onPick?: (point: { latitude: number; longitude: number }) => void;
  onPinClick?: (id: string) => void;
}

const isPoint = (p: { latitude: number; longitude: number }) =>
  Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180;

function pinIcon(L: typeof import('leaflet'), label: string | undefined, pickable: boolean, active = false) {
  const el = document.createElement('div');
  if (label) {
    // Labelled pin: rounded tag with a pointer, dark when highlighted.
    const bg = active ? '#0F172A' : '#1259D4';
    const tag = document.createElement('div');
    tag.textContent = label;
    tag.style.cssText = `background:${bg};color:#fff;font:700 12px/1 Inter,system-ui,sans-serif;padding:6px 8px;border-radius:6px;white-space:nowrap;box-shadow:0 4px 10px rgba(15,23,42,.25);transform:scale(${active ? 1.1 : 1});transform-origin:bottom center`;
    const tip = document.createElement('div');
    tip.style.cssText = `width:8px;height:8px;background:${bg};transform:rotate(45deg);margin:-5px auto 0`;
    el.append(tag, tip);
    el.style.cssText = 'display:inline-block';
  } else {
    el.style.cssText = `width:${pickable ? 18 : 16}px;height:${pickable ? 18 : 16}px;border-radius:999px;background:#1A6FFF;box-shadow:0 0 0 4px #fff, 0 4px 12px rgba(15,23,42,.28)`;
  }
  const width = label ? Math.max(56, label.length * 8 + 20) : (pickable ? 18 : 16);
  const height = label ? 30 : (pickable ? 18 : 16);
  return L.divIcon({
    className: 'live-map-marker',
    html: el,
    iconSize: [width, height],
    iconAnchor: [width / 2, height],
  });
}

/** OpenStreetMap tiles with pins at real coordinates. Click or drag when `pickable`. */
export function LiveMap({ pins = [], center = null, height = 220, className, pickable = false, onPick, onPinClick, activeId = null }: LiveMapProps) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const ready = useRef(false);
  const skipView = useRef(false);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const markersRef = useRef(new Map<string, Marker>());
  const activeRef = useRef(activeId);
  const pinsRef = useRef(pins);
  const centerRef = useRef(center);
  const pickableRef = useRef(pickable);
  const onPickRef = useRef(onPick);
  const onPinClickRef = useRef(onPinClick);
  useEffect(() => {
    pinsRef.current = pins;
    centerRef.current = center;
    pickableRef.current = pickable;
    onPickRef.current = onPick;
    onPinClickRef.current = onPinClick;
    activeRef.current = activeId;
  });

  const pinsKey = pins.map((p) => `${p.id}:${p.latitude}:${p.longitude}:${p.label ?? ''}`).join('|');
  const centerKey = center ? `${center.latitude},${center.longitude}` : '';

  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;
    let cancelled = false;
    let map: LeafletMap | undefined;

    const draw = (L: typeof import('leaflet'), target: LeafletMap, layer: LayerGroup) => {
      layer.clearLayers();
      markersRef.current.clear();
      const points = pinsRef.current.filter(isPoint);
      points.forEach((pin) => {
        const marker = L.marker([pin.latitude, pin.longitude], {
          icon: pinIcon(L, pin.label, pickableRef.current, pin.id === activeRef.current),
          draggable: pickableRef.current,
          keyboard: false,
          title: pin.label,
        });
        marker.on('click', (event) => {
          L.DomEvent.stopPropagation(event.originalEvent);
          onPinClickRef.current?.(pin.id);
        });
        marker.on('dragend', () => {
          const at = marker.getLatLng();
          skipView.current = true;
          onPickRef.current?.({ latitude: at.lat, longitude: at.lng });
        });
        marker.addTo(layer);
        markersRef.current.set(pin.id, marker);
      });

      const focus = points.length === 1 ? points[0] : centerRef.current && isPoint(centerRef.current) ? centerRef.current : cityCenter('Chennai');
      if (!focus) return;
      if (skipView.current) {
        skipView.current = false;
        if (!target.getBounds().contains([focus.latitude, focus.longitude])) target.panTo([focus.latitude, focus.longitude]);
        return;
      }
      if (points.length > 1) target.fitBounds(L.latLngBounds(points.map((p) => [p.latitude, p.longitude])), { padding: [48, 48], maxZoom: 14 });
      else target.setView([focus.latitude, focus.longitude], ready.current ? Math.max(target.getZoom(), points.length ? 15 : 12) : (points.length ? 15 : 12));
      ready.current = true;
    };

    void import('leaflet').then((L) => {
      if (cancelled || !host.current) return;
      leafletRef.current = L;
      map = L.map(host.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: true });
      L.control.zoom({ position: 'topright' }).addTo(map);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);
      const layer = L.layerGroup().addTo(map);
      map.on('click', (event) => {
        if (!pickableRef.current || !onPickRef.current) return;
        skipView.current = true;
        onPickRef.current({ latitude: event.latlng.lat, longitude: event.latlng.lng });
      });
      mapRef.current = map;
      layerRef.current = layer;
      draw(L, map, layer);
      requestAnimationFrame(() => map?.invalidateSize());
    });

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      layerRef.current = null;
      ready.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    void import('leaflet').then((L) => {
      if (mapRef.current !== map || !layerRef.current) return;
      layer.clearLayers();
      markersRef.current.clear();
      const points = pinsRef.current.filter(isPoint);
      points.forEach((pin) => {
        const marker = L.marker([pin.latitude, pin.longitude], {
          icon: pinIcon(L, pin.label, pickableRef.current, pin.id === activeRef.current),
          draggable: pickableRef.current,
          keyboard: false,
          title: pin.label,
        });
        marker.on('click', (event) => {
          L.DomEvent.stopPropagation(event.originalEvent);
          onPinClickRef.current?.(pin.id);
        });
        marker.on('dragend', () => {
          const at = marker.getLatLng();
          skipView.current = true;
          onPickRef.current?.({ latitude: at.lat, longitude: at.lng });
        });
        marker.addTo(layer);
        markersRef.current.set(pin.id, marker);
      });
      const fallback = centerRef.current && isPoint(centerRef.current) ? centerRef.current : cityCenter('Chennai');
      const focus = points.length === 1 ? points[0] : fallback;
      if (skipView.current) {
        skipView.current = false;
        if (focus && !map.getBounds().contains([focus.latitude, focus.longitude])) map.panTo([focus.latitude, focus.longitude]);
        map.invalidateSize();
        return;
      }
      if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.latitude, p.longitude])), { padding: [48, 48], maxZoom: 14 });
      else if (focus) {
        const current = map.getZoom();
        const zoom = Number.isFinite(current) ? Math.max(current, points.length ? 15 : 12) : (points.length ? 15 : 12);
        map.setView([focus.latitude, focus.longitude], zoom);
      }
      map.invalidateSize();
    });
  }, [pinsKey, centerKey, pickable]);

  // Restyle only the highlighted pin so hovering a card never refits the map.
  useEffect(() => {
    const L = leafletRef.current;
    if (!L) return;
    for (const pin of pinsRef.current) {
      const marker = markersRef.current.get(pin.id);
      if (!marker) continue;
      marker.setIcon(pinIcon(L, pin.label, pickableRef.current, pin.id === activeId));
      marker.setZIndexOffset(pin.id === activeId ? 1000 : 0);
    }
  }, [activeId]);

  return (
    <div className={cx('relative overflow-hidden bg-[#e8eef4]', className)} style={{ height }}>
      <div ref={host} className="live-map absolute inset-0" />
    </div>
  );
}

export interface MapAddress {
  line1?: string | null;
  locality?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

/** Map for one listing. Uses saved coordinates, or looks the address up when they are missing. */
export function AddressMap({ address, pinId = 'listing', label, height = 320, className }: { address?: MapAddress | null; pinId?: string; label?: string; height?: number; className?: string }) {
  const latitude = typeof address?.latitude === 'number' ? address.latitude : null;
  const longitude = typeof address?.longitude === 'number' ? address.longitude : null;
  const [lookedUp, setLookedUp] = useState<{ latitude: number; longitude: number } | null>(null);
  const query = [address?.line1, address?.locality, address?.city, address?.state, address?.pincode, 'India'].filter(Boolean).join(', ');
  useEffect(() => {
    if (latitude != null && longitude != null) return undefined;
    if (query.length < 3) return undefined;
    let cancelled = false;
    void forwardGeocode(query).then((place) => {
      if (!cancelled && place) setLookedUp({ latitude: place.latitude, longitude: place.longitude });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [latitude, longitude, query]);
  const point = latitude != null && longitude != null ? { latitude, longitude } : lookedUp;
  return (
    <LiveMap
      height={height}
      className={className}
      pins={point ? [{ id: pinId, latitude: point.latitude, longitude: point.longitude, label }] : []}
      center={point || cityCenter(address?.city)}
    />
  );
}
