"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Interactive MapLibre GL Map Component (React 19 / Next.js 16 / Tailwind v4 compatible).
 * Must be imported via `next/dynamic(..., { ssr: false })` inside a client component.
 */

import React, { useEffect, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  NavigationControl,
  LngLatBounds,
  Marker,
  Popup,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Compass, Satellite } from "lucide-react";

export interface MapProperty {
  id: string;
  title: string;
  priceLabel: string;
  address?: string | null;
  city?: string | null;
  image?: string | null;
  lat: number;
  lng: number;
}

export interface MapProps {
  properties?: MapProperty[];
  onSelectProperty?: (property: MapProperty) => void;
  className?: string;
}

const VIBRANT_STREET_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    "esri-streets": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "&copy; Esri & OpenStreetMap contributors",
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: "esri-streets-layer",
      type: "raster",
      source: "esri-streets",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const SATELLITE_HYBRID_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    "esri-satellite": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "&copy; Esri World Imagery",
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: "esri-satellite-layer",
      type: "raster",
      source: "esri-satellite",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const DEFAULT_INDIA_CENTER: [number, number] = [78.9629, 20.5937];

function buildMarkerElement(prop: MapProperty): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "acredesk-map-marker";
  button.setAttribute("aria-label", `${prop.title} — ${prop.priceLabel}`);
  button.style.cssText = [
    "background:#14251D",
    "color:#F5F1E8",
    "border:1.5px solid #D8B66A",
    "padding:5px 11px",
    "border-radius:9999px",
    "font-size:12px",
    "font-weight:700",
    "box-shadow:0 6px 16px rgba(16,23,20,0.35)",
    "display:inline-flex",
    "align-items:center",
    "gap:6px",
    "cursor:pointer",
    "transition:transform 0.18s ease, box-shadow 0.18s ease",
    "white-space:nowrap",
  ].join(";");

  const dot = document.createElement("span");
  dot.style.cssText =
    "width:7px;height:7px;border-radius:9999px;background:#D8B66A;flex-shrink:0;";

  const text = document.createElement("span");
  text.textContent = prop.priceLabel;

  button.appendChild(dot);
  button.appendChild(text);

  button.addEventListener("mouseenter", () => {
    button.style.transform = "scale(1.08) translateY(-2px)";
  });
  button.addEventListener("mouseleave", () => {
    button.style.transform = "scale(1) translateY(0)";
  });

  return button;
}

function buildPopupElement(prop: MapProperty): HTMLDivElement {
  const container = document.createElement("div");
  container.style.cssText =
    "font-family:system-ui,-apple-system,sans-serif;padding:4px;max-width:220px;color:#101714;";

  if (prop.image) {
    const img = document.createElement("img");
    img.src = prop.image;
    img.alt = prop.title;
    img.style.cssText =
      "width:100%;height:105px;object-fit:cover;border-radius:8px;margin-bottom:8px;display:block;";
    container.appendChild(img);
  }

  const titleEl = document.createElement("div");
  titleEl.textContent = prop.title;
  titleEl.style.cssText =
    "font-size:13px;font-weight:700;color:#101714;margin-bottom:3px;line-height:1.25;";
  container.appendChild(titleEl);

  const locText = [prop.address, prop.city].filter(Boolean).join(", ") || "India";
  const locEl = document.createElement("div");
  locEl.textContent = locText;
  locEl.style.cssText = "font-size:11px;color:#69756E;margin-bottom:6px;";
  container.appendChild(locEl);

  const priceEl = document.createElement("div");
  priceEl.textContent = prop.priceLabel;
  priceEl.style.cssText = "font-size:14px;font-weight:800;color:#14251D;";
  container.appendChild(priceEl);

  return container;
}

export default function Map({
  properties = [],
  onSelectProperty,
  className = "",
}: MapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const onSelectRef = useRef(onSelectProperty);
  const [mapStyleMode, setMapStyleMode] = useState<"streets" | "satellite">("streets");

  useEffect(() => {
    onSelectRef.current = onSelectProperty;
  }, [onSelectProperty]);

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const instance = new MapLibreMap({
      container: mapContainer.current,
      style: VIBRANT_STREET_STYLE,
      center: DEFAULT_INDIA_CENTER,
      zoom: 4.5,
    });

    instance.addControl(new NavigationControl({ showCompass: true }), "top-right");
    instance.on("load", () => {
      instance.resize();
    });

    mapRef.current = instance;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      instance.remove();
      mapRef.current = null;
    };
  }, []);

  const toggleMapStyle = (style: "streets" | "satellite") => {
    if (!mapRef.current || style === mapStyleMode) return;
    setMapStyleMode(style);
    mapRef.current.setStyle(style === "streets" ? VIBRANT_STREET_STYLE : SATELLITE_HYBRID_STYLE);
  };

  useEffect(() => {
    const instance = mapRef.current;
    if (!instance) return;

    const renderMarkers = () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      const validProps = properties.filter(
        (p) =>
          Number.isFinite(p.lat) &&
          Number.isFinite(p.lng) &&
          !(p.lat === 0 && p.lng === 0) &&
          p.lat >= -90 &&
          p.lat <= 90 &&
          p.lng >= -180 &&
          p.lng <= 180
      );

      if (validProps.length === 0) return;

      const bounds = new LngLatBounds();

      for (const prop of validProps) {
        bounds.extend([prop.lng, prop.lat]);

        const el = buildMarkerElement(prop);
        el.addEventListener("click", () => {
          onSelectRef.current?.(prop);
        });

        const popupNode = buildPopupElement(prop);
        const popup = new Popup({
          offset: 24,
          closeButton: false,
        }).setDOMContent(popupNode);

        const marker = new Marker({ element: el })
          .setLngLat([prop.lng, prop.lat])
          .setPopup(popup)
          .addTo(instance);

        markersRef.current.push(marker);
      }

      if (validProps.length === 1) {
        instance.flyTo({
          center: [validProps[0].lng, validProps[0].lat],
          zoom: 14,
          duration: 800,
        });
      } else {
        instance.fitBounds(bounds, {
          padding: 64,
          maxZoom: 14,
          duration: 800,
        });
      }
    };

    if (instance.isStyleLoaded()) {
      renderMarkers();
    } else {
      instance.once("style.load", renderMarkers);
    }

    return () => {
      instance.off("style.load", renderMarkers);
    };
  }, [properties, mapStyleMode]);

  return (
    <div
      className={`w-full h-full min-h-[420px] rounded-xl overflow-hidden border border-border relative bg-[#101714] shadow-sm flex flex-col ${className}`}
    >
      <div className="absolute top-3 left-3 z-20 flex items-center bg-[#101714]/85 backdrop-blur-md p-1 rounded-xl border border-white/15 shadow-lg">
        <button
          type="button"
          onClick={() => toggleMapStyle("streets")}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
            mapStyleMode === "streets"
              ? "bg-[#D8B66A] text-[#101714]"
              : "text-[#F5F1E8]/80 hover:text-white hover:bg-white/10"
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Streets</span>
        </button>
        <button
          type="button"
          onClick={() => toggleMapStyle("satellite")}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
            mapStyleMode === "satellite"
              ? "bg-[#D8B66A] text-[#101714]"
              : "text-[#F5F1E8]/80 hover:text-white hover:bg-white/10"
          }`}
        >
          <Satellite className="w-3.5 h-3.5" />
          <span>Satellite</span>
        </button>
      </div>

      <div ref={mapContainer} className="w-full h-full min-h-[420px] flex-1" />
    </div>
  );
}
