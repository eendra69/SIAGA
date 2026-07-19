import { ReportRecord } from "./db";
import { ComputedTransitRoute, RankedTransitRoute } from "./routeService";

function distanceToSegmentMeters(
  point: { lat: number; lng: number },
  start: { lat: number; lng: number },
  end: { lat: number; lng: number }
) {
  const latitudeRadians = (point.lat * Math.PI) / 180;
  const xScale = 111_320 * Math.cos(latitudeRadians);
  const yScale = 110_540;
  const ax = (start.lng - point.lng) * xScale;
  const ay = (start.lat - point.lat) * yScale;
  const bx = (end.lng - point.lng) * xScale;
  const by = (end.lat - point.lat) * yScale;
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const ratio = lengthSquared ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared)) : 0;
  return Math.hypot(ax + ratio * dx, ay + ratio * dy);
}

function nearestRouteDistance(report: ReportRecord, route: ComputedTransitRoute) {
  if (route.points.length < 2) return Number.POSITIVE_INFINITY;
  let nearest = Number.POSITIVE_INFINITY;
  for (let index = 1; index < route.points.length; index += 1) {
    nearest = Math.min(nearest, distanceToSegmentMeters(report, route.points[index - 1], route.points[index]));
  }
  return nearest;
}

function scoreRoute(route: ComputedTransitRoute, reports: ReportRecord[]) {
  let score = 0;
  const nearbyLocations = new Set<string>();
  let nearbyAlerts = 0;
  let highSeverityAlerts = 0;
  const now = Date.now();

  reports.forEach((report) => {
    if (report.location_verified === 0) return;
    const ageHours = Math.max(0, (now - new Date(report.created_at).getTime()) / 3_600_000);
    if (ageHours > 24 * 7) return;
    const radius = 200 + report.severity * 90;
    const distance = nearestRouteDistance(report, route);
    if (distance > radius) return;

    const proximity = 1 - distance / radius;
    const recency = Math.exp(-ageHours / 72);
    score += report.severity * report.severity * 3 * proximity * recency;
    nearbyAlerts += 1;
    nearbyLocations.add(report.route);
    if (report.severity >= 4 && ageHours <= 24) highSeverityAlerts += 1;
  });

  const reportedRisk = Math.min(100, Math.round(score));
  const riskLevel = reportedRisk <= 15 ? "low" : reportedRisk <= 40 ? "medium" : "high";
  return {
    ...route,
    reportedRisk,
    riskLevel,
    nearbyAlerts,
    highSeverityAlerts,
    nearbyLocations: [...nearbyLocations].slice(0, 3)
  } as Omit<RankedTransitRoute, "recommendation">;
}

export function rankRoutesByReportedRisk(routes: ComputedTransitRoute[], reports: ReportRecord[]): RankedTransitRoute[] {
  const scored = routes.map((route) => scoreRoute(route, reports));
  const safest = [...scored].sort((a, b) => a.reportedRisk - b.reportedRisk || a.durationSeconds - b.durationSeconds)[0];
  const fastest = [...scored].sort((a, b) => a.durationSeconds - b.durationSeconds)[0];

  return scored
    .map((route): RankedTransitRoute => ({
      ...route,
      recommendation:
        route.id === safest.id && route.id === fastest.id
          ? "Safest & Fastest"
          : route.id === safest.id
            ? "Safest"
            : route.id === fastest.id
              ? "Fastest"
              : "Alternative"
    }))
    .sort((a, b) => {
      const priority = (route: RankedTransitRoute) => route.recommendation.includes("Safest") ? 0 : route.recommendation === "Fastest" ? 1 : 2;
      return priority(a) - priority(b) || a.reportedRisk - b.reportedRisk || a.durationSeconds - b.durationSeconds;
    })
    .slice(0, 3);
}
