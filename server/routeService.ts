import https from "node:https";

type TransitStep = {
  instruction: string;
  mode: string;
  line?: string;
  departureStop?: string;
  arrivalStop?: string;
  vehicleType?: string;
  vehicleName?: string;
  points: Array<{ lat: number; lng: number }>;
};

export type ComputedTransitRoute = {
  id: string;
  origin: string;
  destination: string;
  duration: string;
  durationSeconds: number;
  distance: string;
  line: string;
  points: Array<{ lat: number; lng: number }>;
  steps: TransitStep[];
};

export type RankedTransitRoute = ComputedTransitRoute & {
  reportedRisk: number;
  riskLevel: "low" | "medium" | "high";
  nearbyAlerts: number;
  highSeverityAlerts: number;
  nearbyLocations: string[];
  recommendation: "Safest" | "Fastest" | "Alternative" | "Safest & Fastest";
};

type GoogleRouteStep = {
  travelMode?: string;
  navigationInstruction?: { instructions?: string };
  transitDetails?: {
    headsign?: string;
    stopDetails?: {
      departureStop?: { name?: string };
      arrivalStop?: { name?: string };
    };
    transitLine?: {
      name?: string;
      nameShort?: string;
      vehicle?: { name?: { text?: string }; type?: string };
    };
  };
  polyline?: { encodedPolyline?: string };
};

type GoogleRoute = {
  duration?: string;
  distanceMeters?: number;
  localizedValues?: {
    duration?: { text?: string };
    distance?: { text?: string };
  };
  polyline?: { encodedPolyline?: string };
  legs?: Array<{ steps?: GoogleRouteStep[] }>;
};

function requestRoutes(url: string, apiKey: string, body: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          "User-Agent": "SIAGA-Jakarta-Safety-Network/0.1",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": [
            "routes.duration",
            "routes.distanceMeters",
            "routes.localizedValues",
            "routes.polyline.encodedPolyline",
            "routes.legs.steps.travelMode",
            "routes.legs.steps.navigationInstruction",
            "routes.legs.steps.transitDetails",
            "routes.legs.steps.polyline.encodedPolyline"
          ].join(",")
        },
        rejectUnauthorized: process.env.NEWS_TLS_REJECT_UNAUTHORIZED !== "false",
        timeout: 15_000
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let payload: Record<string, unknown> = {};
          try {
            payload = JSON.parse(text) as Record<string, unknown>;
          } catch {
            reject(new Error("Google Routes mengembalikan respons yang tidak valid."));
            return;
          }

          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
            const apiError = payload.error as { message?: string } | undefined;
            reject(new Error(apiError?.message || `Google Routes HTTP ${response.statusCode || 500}`));
            return;
          }
          resolve(payload);
        });
      }
    );
    request.on("timeout", () => request.destroy(new Error("Google Routes timeout.")));
    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

function decodePolyline(encoded: string) {
  const points: Array<{ lat: number; lng: number }> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    result = 0;
    shift = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

function routeStep(step: GoogleRouteStep): TransitStep {
  const details = step.transitDetails;
  const transitLine = details?.transitLine;
  const line = transitLine?.nameShort || transitLine?.name;
  const departureStop = details?.stopDetails?.departureStop?.name;
  const arrivalStop = details?.stopDetails?.arrivalStop?.name;
  const mode = step.travelMode || "WALK";
  const vehicleType = transitLine?.vehicle?.type;
  const vehicleName = transitLine?.vehicle?.name?.text;
  const encodedPolyline = step.polyline?.encodedPolyline || "";
  const instruction =
    step.navigationInstruction?.instructions ||
    (departureStop && arrivalStop ? `${departureStop} ke ${arrivalStop}` : mode === "WALK" ? "Jalan kaki" : "Naik transportasi umum");

  return {
    instruction,
    mode,
    line,
    departureStop,
    arrivalStop,
    vehicleType,
    vehicleName,
    points: encodedPolyline ? decodePolyline(encodedPolyline) : []
  };
}

export async function computeTransitRoutes(origin: string, destination: string): Promise<ComputedTransitRoute[]> {
  const apiKey = process.env.GOOGLE_ROUTES_API_KEY;
  if (!apiKey) throw new Error("GOOGLE_ROUTES_API_KEY belum dikonfigurasi di backend.");

  const body = JSON.stringify({
    origin: { address: `${origin}, Jakarta, Indonesia` },
    destination: { address: `${destination}, Jakarta, Indonesia` },
    travelMode: "TRANSIT",
    computeAlternativeRoutes: true,
    languageCode: "id",
    units: "METRIC",
    departureTime: new Date(Date.now() + 60_000).toISOString(),
    transitPreferences: {
      allowedTravelModes: ["BUS", "SUBWAY", "TRAIN", "LIGHT_RAIL", "RAIL"],
      routingPreference: "FEWER_TRANSFERS"
    }
  });

  const payload = (await requestRoutes(
    "https://routes.googleapis.com/directions/v2:computeRoutes",
    apiKey,
    body
  )) as { routes?: GoogleRoute[] };
  const routes = payload.routes || [];
  if (!routes.length) throw new Error("Tidak ada rute transportasi umum yang ditemukan untuk perjalanan ini.");

  return routes.map((route, index) => {
    const steps = (route.legs || []).flatMap((leg) => leg.steps || []).map(routeStep);
    const transitLines = [...new Set(steps.map((step) => step.line).filter((line): line is string => Boolean(line)))];
    const durationSeconds = Number.parseInt(route.duration || "0", 10);
    const encodedPolyline = route.polyline?.encodedPolyline || "";
    return {
      id: `route-${index + 1}`,
      origin,
      destination,
      duration: route.localizedValues?.duration?.text || `${Math.max(1, Math.round(durationSeconds / 60))} menit`,
      durationSeconds,
      distance: route.localizedValues?.distance?.text || `${((route.distanceMeters || 0) / 1000).toFixed(1)} km`,
      line: transitLines.length ? transitLines.join(" + ") : "Transportasi umum",
      points: encodedPolyline ? decodePolyline(encodedPolyline) : [],
      steps
    };
  });
}
