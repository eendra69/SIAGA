import { useEffect, useMemo, useState } from "react";
import { APIProvider, AdvancedMarker, Map, Pin, useMap } from "@vis.gl/react-google-maps";
import { Flame, Layers, Map as MapIcon } from "lucide-react";
import { getRuntimeConfig } from "../lib/api";
import { transportColors, transportKind, transportLabels } from "../lib/transit";
import { PlannedRoute, Report } from "../types";

const center = { lat: -6.2, lng: 106.8272 };

function severityColor(severity: number) {
  if (severity >= 5) return "#e11d48";
  if (severity >= 4) return "#fb7185";
  if (severity >= 3) return "#f59e0b";
  return "#10b981";
}

function RoutePolyline({ route }: { route: PlannedRoute | null }) {
  const map = useMap();

  useEffect(() => {
    if (!map || !route || !window.google?.maps) return undefined;
    const segmentPolylines = route.steps
      .filter((step) => step.points.length > 1)
      .map((step) => {
        const kind = transportKind(step.mode, step.vehicleType);
        const polyline = new window.google.maps.Polyline({
          path: step.points,
          geodesic: true,
          strokeColor: transportColors[kind],
          strokeOpacity: kind === "WALK" ? 0.78 : 0.96,
          strokeWeight: kind === "WALK" ? 4 : 6,
          zIndex: kind === "WALK" ? 1 : 2
        });
        polyline.setMap(map);
        return polyline;
      });

    if (!segmentPolylines.length) {
      const fallbackPolyline = new window.google.maps.Polyline({
        path: route.points,
        geodesic: true,
        strokeColor: transportColors.TRANSIT,
        strokeOpacity: 0.95,
        strokeWeight: 5
      });
      fallbackPolyline.setMap(map);
      segmentPolylines.push(fallbackPolyline);
    }

    if (route.points.length > 1) {
      const bounds = new window.google.maps.LatLngBounds();
      route.points.forEach((point) => bounds.extend(point));
      map.fitBounds(bounds, 56);
    }
    return () => segmentPolylines.forEach((polyline) => polyline.setMap(null));
  }, [map, route]);

  return null;
}

function HeatmapOverlay({ reports, enabled }: { reports: Report[]; enabled: boolean }) {
  const map = useMap();

  useEffect(() => {
    const googleMaps = window.google?.maps;
    if (!map || !enabled || !googleMaps) return undefined;

    const circles = reports.map((report) => {
      const color = severityColor(report.severity);
      const radius = 160 + report.severity * 95;
      return new googleMaps.Circle({
        center: { lat: report.lat, lng: report.lng },
        clickable: false,
        fillColor: color,
        fillOpacity: 0.12 + report.severity * 0.025,
        map,
        radius,
        strokeColor: color,
        strokeOpacity: 0.18,
        strokeWeight: 1
      });
    });

    return () => circles.forEach((circle) => circle.setMap(null));
  }, [enabled, map, reports]);

  return null;
}

function GoogleIncidentMap({
  reports,
  route,
  heatmap,
  mapId
}: {
  reports: Report[];
  route: PlannedRoute | null;
  heatmap: boolean;
  mapId: string;
}) {
  return (
    <Map
      defaultCenter={center}
      defaultZoom={12}
      mapId={mapId}
      gestureHandling="greedy"
      disableDefaultUI
      className="h-[500px] w-full lg:h-[560px]"
    >
      {reports.map((report) => (
        <AdvancedMarker key={report.id} position={{ lat: report.lat, lng: report.lng }} title={report.route}>
          <Pin background={severityColor(report.severity)} borderColor="#f8fafc" glyphColor="#ffffff" />
        </AdvancedMarker>
      ))}
      <HeatmapOverlay reports={reports} enabled={heatmap} />
      <RoutePolyline route={route} />
    </Map>
  );
}

function FallbackMap({ reports, route, heatmap }: { reports: Report[]; route: PlannedRoute | null; heatmap: boolean }) {
  return (
    <div className="relative h-full min-h-[500px] overflow-hidden rounded-lg bg-slate-900">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(148,163,184,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.08)_1px,transparent_1px)] bg-[size:48px_48px]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_45%_52%,rgba(99,102,241,0.24),transparent_30%),radial-gradient(circle_at_58%_42%,rgba(16,185,129,0.13),transparent_24%)]" />
      {heatmap && reports.map((report) => (
        <span
          key={`heat-${report.id}`}
          className="absolute h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full blur-xl"
          style={{
            left: `${30 + (report.lng - 106.78) * 280}%`,
            top: `${76 - (report.lat + 6.24) * 520}%`,
            background: severityColor(report.severity),
            opacity: 0.16 + report.severity * 0.035
          }}
        />
      ))}
      {route && (
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline
            points="24,28 36,42 48,50 64,64"
            fill="none"
            stroke="#818cf8"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeDasharray="4 3"
          />
        </svg>
      )}
      {reports.map((report) => (
        <div
          key={report.id}
          className="group absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${30 + (report.lng - 106.78) * 280}%`,
            top: `${76 - (report.lat + 6.24) * 520}%`
          }}
        >
          <span
            className="block h-4 w-4 rounded-full ring-4 ring-white/20"
            style={{ backgroundColor: severityColor(report.severity) }}
          />
          <div className="pointer-events-none absolute bottom-6 left-1/2 hidden w-56 -translate-x-1/2 rounded-md border border-slate-700 bg-slate-950/95 p-3 text-xs shadow-xl group-hover:block">
            <p className="font-semibold text-white">{report.incident_type}</p>
            <p className="mt-1 text-slate-300">{report.route}</p>
            <p className="mt-1 text-slate-400">Severity {report.severity}</p>
          </div>
        </div>
      ))}
      <div className="absolute bottom-4 left-4 rounded-md border border-slate-700 bg-slate-950/88 px-3 py-2 text-sm text-slate-300">
        Jakarta prototype map. Tambahkan `VITE_GOOGLE_MAPS_API_KEY` untuk Google Maps.
      </div>
    </div>
  );
}

type IncidentMapProps = {
  reports: Report[];
  route: PlannedRoute | null;
};

export function IncidentMap({ reports, route }: IncidentMapProps) {
  const mappedReports = useMemo(() => reports.filter((report) => report.location_verified !== 0), [reports]);
  const [heatmap, setHeatmap] = useState(true);
  const [mapConfig, setMapConfig] = useState(() => ({
    apiKey: (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || "",
    mapId: (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || "DEMO_MAP_ID"
  }));
  const apiKey = mapConfig.apiKey;
  const mapId = mapConfig.mapId;
  const routeModes = route
    ? [...new Set(route.steps.map((step) => transportKind(step.mode, step.vehicleType)))]
    : [];

  useEffect(() => {
    getRuntimeConfig()
      .then((config) => setMapConfig((current) => ({
        apiKey: config.googleMapsApiKey || current.apiKey,
        mapId: config.googleMapsMapId || current.mapId
      })))
      .catch(() => undefined);
  }, []);

  return (
    <section className="panel flex min-h-[560px] flex-1 flex-col">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">
            <MapIcon className="h-4 w-4" />
            Incident Map
          </h2>
          <p className="mt-1 text-sm text-slate-400">Severity markers, heatmap mode, dan route overlay Jakarta.</p>
        </div>
        <button
          className={heatmap ? "btn-primary" : "btn-secondary"}
          type="button"
          onClick={() => setHeatmap((value) => !value)}
        >
          {heatmap ? <Flame className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
          Heatmap
        </button>
      </div>
      <div className="relative h-[500px] shrink-0 overflow-hidden rounded-lg border border-slate-800 lg:h-[560px]">
        {apiKey ? (
          <APIProvider apiKey={apiKey}>
            <GoogleIncidentMap reports={mappedReports} route={route} heatmap={heatmap} mapId={mapId} />
          </APIProvider>
        ) : (
          <FallbackMap reports={mappedReports} route={route} heatmap={heatmap} />
        )}
        {routeModes.length > 0 && (
          <div className="pointer-events-none absolute bottom-8 right-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-wrap justify-end gap-2 rounded-md border border-slate-700 bg-slate-950/92 p-2 shadow-xl backdrop-blur-sm">
            {routeModes.map((kind) => (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100" key={kind}>
                <span className="h-2.5 w-5 rounded-sm" style={{ backgroundColor: transportColors[kind] }} />
                {transportLabels[kind]}
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
