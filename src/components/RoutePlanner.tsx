import { FormEvent, useState } from "react";
import {
  ArrowRight,
  BusFront,
  CircleDot,
  Clock3,
  Footprints,
  LoaderCircle,
  MapPinned,
  Route,
  Shield,
  ShieldCheck,
  TrainFront,
  TriangleAlert,
  TramFront
} from "lucide-react";
import { findTransitRoutes } from "../lib/api";
import {
  transportIconStyles,
  transportKind,
  transportLabels,
  transportStyles,
  TransportKind
} from "../lib/transit";
import { PlannedRoute } from "../types";

type RoutePlannerProps = {
  route: PlannedRoute | null;
  onRoute: (route: PlannedRoute) => void;
};

function TransportIcon({ kind, className = "h-4 w-4" }: { kind: TransportKind; className?: string }) {
  if (kind === "WALK") return <Footprints className={className} />;
  if (kind === "BUS") return <BusFront className={className} />;
  if (kind === "SUBWAY") return <CircleDot className={className} />;
  if (kind === "LIGHT_RAIL") return <TramFront className={className} />;
  return <TrainFront className={className} />;
}

export function RoutePlanner({ route, onRoute }: RoutePlannerProps) {
  const [origin, setOrigin] = useState("Stasiun Juanda");
  const [destination, setDestination] = useState("Stasiun Manggarai");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [routeOptions, setRouteOptions] = useState<PlannedRoute[]>([]);
  const routeModes = route
    ? [...new Set(route.steps.map((step) => transportKind(step.mode, step.vehicleType)))]
    : [];

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await findTransitRoutes(origin, destination);
      setRouteOptions(result.routes);
      onRoute(result.routes[0]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Rute transportasi umum gagal dihitung.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="section-title">
            <Route className="h-4 w-4" />
            Route Planner
          </h2>
          <p className="mt-1 text-sm text-slate-400">Transit-mode safety preview untuk perjalanan komuter.</p>
        </div>
        <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200">Google Transit Live</span>
      </div>

      <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={handleSubmit}>
        <label className="field-label">
          Origin
          <input className="input" value={origin} onChange={(event) => setOrigin(event.target.value)} />
        </label>
        <label className="field-label">
          Destination
          <input className="input" value={destination} onChange={(event) => setDestination(event.target.value)} />
        </label>
        <button className="btn-primary self-end" type="submit" disabled={loading}>
          {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MapPinned className="h-4 w-4" />}
          {loading ? "Finding..." : "Find Route"}
        </button>
      </form>

      {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}

      {routeOptions.length > 0 && (
        <div className="mt-4 grid gap-2 sm:grid-cols-3" aria-label="Route alternatives">
          {routeOptions.map((option) => {
            const selected = route?.id === option.id;
            const riskTone = option.riskLevel === "low"
              ? "text-emerald-300"
              : option.riskLevel === "medium"
                ? "text-amber-300"
                : "text-rose-300";
            return (
              <button
                className={`min-w-0 rounded-md border p-3 text-left transition ${
                  selected
                    ? "border-indigo-400 bg-indigo-500/10"
                    : "border-slate-700 bg-slate-950/60 hover:border-slate-500"
                }`}
                type="button"
                key={option.id}
                onClick={() => onRoute(option)}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  {option.recommendation.includes("Safest") ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                  ) : option.recommendation === "Fastest" ? (
                    <Clock3 className="h-3.5 w-3.5 text-indigo-300" />
                  ) : (
                    <Route className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  {option.recommendation}
                </span>
                <span className="mt-1 block truncate text-sm font-medium text-white">{option.line}</span>
                <span className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span>{option.duration}</span>
                  <span className={riskTone}>Risk {option.reportedRisk}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {route && (
        <div className="mt-4 rounded-lg border border-slate-700 bg-slate-900/70 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Clock3 className="h-4 w-4 text-indigo-300" />
                {route.duration} · {route.distance}
              </div>
              <p className="mt-1 text-sm text-slate-300">{route.line}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    route.riskLevel === "low"
                      ? "text-emerald-300"
                      : route.riskLevel === "medium"
                        ? "text-amber-300"
                        : "text-rose-300"
                  }`}
                >
                  {route.riskLevel === "high" ? (
                    <TriangleAlert className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  Reported risk {route.reportedRisk}/100
                </span>
                <span className="text-slate-500">{route.nearbyAlerts} laporan dekat rute</span>
              </div>
              {route.nearbyLocations.length > 0 && (
                <p className="mt-1 text-xs text-slate-500">Dekat: {route.nearbyLocations.join(", ")}</p>
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-100">
                <Shield className="h-4 w-4 text-emerald-300" />
                Safe Transit Tips
              </div>
              <p className="mt-1 text-sm text-slate-300">
                Pertimbangkan Kereta Khusus Wanita saat tersedia. Jam rawan: 18.00-21.00 di titik transit padat.
              </p>
            </div>
          </div>

          {route.steps.length > 0 && (
            <div className="mt-4 border-t border-slate-800 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Moda digunakan</p>
                {routeModes.map((kind) => (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${transportStyles[kind]}`}
                    key={kind}
                  >
                    <TransportIcon kind={kind} className="h-3.5 w-3.5" />
                    {transportLabels[kind]}
                  </span>
                ))}
              </div>

              <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">Transit Steps</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {route.steps.map((step, index) => (
                  <div className="flex min-w-0 items-start gap-2 text-sm text-slate-300" key={`${step.mode}-${index}`}>
                    <TransportIcon
                      kind={transportKind(step.mode, step.vehicleType)}
                      className={`mt-0.5 h-4 w-4 flex-none ${transportIconStyles[transportKind(step.mode, step.vehicleType)]}`}
                    />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-100">{step.line || step.instruction}</p>
                      {step.departureStop && step.arrivalStop && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                          <span className="truncate">{step.departureStop}</span>
                          <ArrowRight className="h-3 w-3 flex-none" />
                          <span className="truncate">{step.arrivalStop}</span>
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
