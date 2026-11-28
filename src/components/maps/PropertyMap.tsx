"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, ExternalLink } from "lucide-react";

interface PropertyMapProps {
  latitude: number | null;
  longitude: number | null;
  title: string;
  address: string;
}

export function PropertyMap({ latitude, longitude, title, address }: PropertyMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    if (!latitude || !longitude || !containerRef.current) return;
    let mapInstance: import("leaflet").Map | null = null;
    let cancelled = false;

    (async () => {
      try {
        const L = await import("leaflet");
        if (cancelled || !containerRef.current) return;

        mapInstance = L.map(containerRef.current, {
          center: [latitude, longitude],
          zoom: 14,
          scrollWheelZoom: false,
        });

        const tileLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        });
        tileLayer.on("tileerror", () => {
          setTileError(true);
        });
        tileLayer.addTo(mapInstance);

        L.circleMarker([latitude, longitude], {
          radius: 10,
          color: "#154630",
          fillColor: "#24704C",
          fillOpacity: 0.85,
          weight: 2,
        })
          .addTo(mapInstance)
          .bindPopup(`<strong>${title}</strong><br/>${address}`);
      } catch {
        setTileError(true);
      }
    })();

    return () => {
      cancelled = true;
      mapInstance?.remove();
    };
  }, [latitude, longitude, title, address]);

  if (!latitude || !longitude) {
    return (
      <div className="rounded-lg border bg-muted/50 p-6 text-center text-sm text-muted-foreground">
        <MapPin className="mx-auto mb-2 h-6 w-6 text-bhumi-600" />
        Exact GPS coordinates not published yet for this listing. Request a site visit for
        guided navigation.
      </div>
    );
  }

  const osmUrl = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=15/${latitude}/${longitude}`;

  return (
    <div className="space-y-2">
      <link
        rel="stylesheet"
        href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
        crossOrigin=""
      />
      <div
        ref={containerRef}
        className="h-64 w-full rounded-lg border bg-bhumi-50 overflow-hidden relative z-0"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          OpenStreetMap Coordinates: {latitude.toFixed(5)}, {longitude.toFixed(5)}
          {tileError ? " (Offline tile preview fallback)" : ""}
        </span>
        <a
          href={osmUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-bhumi-700 font-medium hover:underline"
        >
          Open in OpenStreetMap <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
