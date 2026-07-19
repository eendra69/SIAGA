export type ResolvedLocation = {
  route: string;
  lat: number;
  lng: number;
  verified: boolean;
};

const jakartaCenter = { route: "Lokasi belum terverifikasi", lat: -6.2, lng: 106.8272 };

const knownPlaces: Array<ResolvedLocation & { aliases: string[] }> = [
  { route: "Stasiun Manggarai", lat: -6.2098, lng: 106.8501, verified: true, aliases: ["stasiun manggarai", "manggarai"] },
  { route: "Halte Bundaran HI", lat: -6.1944, lng: 106.8229, verified: true, aliases: ["halte bundaran hi", "bundaran hi"] },
  { route: "Stasiun Tanah Abang", lat: -6.1857, lng: 106.8106, verified: true, aliases: ["stasiun tanah abang", "tanah abang"] },
  { route: "Stasiun Sudirman", lat: -6.2023, lng: 106.823, verified: true, aliases: ["stasiun sudirman", "sudirman"] },
  { route: "Halte Harmoni", lat: -6.1646, lng: 106.8205, verified: true, aliases: ["halte harmoni", "harmoni"] },
  { route: "Stasiun Juanda", lat: -6.1666, lng: 106.8306, verified: true, aliases: ["stasiun juanda", "juanda"] },
  { route: "Terminal Kampung Melayu", lat: -6.2243, lng: 106.8667, verified: true, aliases: ["terminal kampung melayu", "kampung melayu"] },
  { route: "Stasiun Dukuh Atas", lat: -6.2008, lng: 106.8229, verified: true, aliases: ["stasiun dukuh atas", "dukuh atas"] },
  { route: "Halte Tosari", lat: -6.1986, lng: 106.8235, verified: true, aliases: ["halte tosari", "tosari"] },
  { route: "Stasiun Kota", lat: -6.1375, lng: 106.8147, verified: true, aliases: ["stasiun kota", "jakarta kota"] },
  { route: "Stasiun Tanjung Priok", lat: -6.1101, lng: 106.8815, verified: true, aliases: ["stasiun tanjung priok", "tanjung priok"] }
];

function locationQuery(text: string) {
  const matches = [...text.matchAll(/\b(?:di|dekat|sekitar|area|lokasi|kawasan|depan|belakang|seberang)\s+([^,.!?;\n]{3,100})/gi)];
  const jakartaClause = text.match(/(?:^|[,.!?;]\s*)([^,.!?;\n]{3,100}\bjakarta(?:\s+(?:timur|barat|utara|selatan|pusat))?)/i)?.[1];
  const candidate = (matches.at(-1)?.[1] || jakartaClause)
    ?.split(/\b(?:ketika|saat|tadi|kemarin|pukul|ada|terjadi|saya|kami|seorang|lalu|namun)\b/i)[0]
    .replace(/\s+/g, " ")
    .trim();
  return candidate && candidate.length >= 3 ? `${candidate}, Jakarta, Indonesia` : null;
}

function inGreaterJakarta(lat: number, lng: number) {
  return lat >= -6.45 && lat <= -5.85 && lng >= 106.6 && lng <= 107.15;
}

function searchGooglePlaces(apiKey: string, body: string): Promise<{
  places?: Array<{ displayName?: { text?: string }; location?: { latitude?: number; longitude?: number } }>;
}> {
  return new Promise((resolve, reject) => {
    const request = https.request(
      "https://places.googleapis.com/v1/places:searchText",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          "User-Agent": "SIAGA-Jakarta-Safety-Network/0.1",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "places.displayName,places.location"
        },
        rejectUnauthorized:
          (process.env.GOOGLE_TLS_REJECT_UNAUTHORIZED || process.env.NEWS_TLS_REJECT_UNAUTHORIZED) !== "false",
        timeout: 5_000
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        response.on("end", () => {
          const raw = Buffer.concat(chunks).toString("utf8");
          let payload: { places?: Array<{ displayName?: { text?: string }; location?: { latitude?: number; longitude?: number } }>; error?: { message?: string } } = {};
          try {
            payload = JSON.parse(raw);
          } catch {
            reject(new Error("Places API mengembalikan respons yang tidak valid."));
            return;
          }
          if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
            reject(new Error(payload.error?.message || `Places API ${response.statusCode || 500}`));
            return;
          }
          resolve(payload);
        });
      }
    );
    request.on("timeout", () => request.destroy(new Error("Places API timeout")));
    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

export async function resolveReportLocation(text: string): Promise<ResolvedLocation> {
  const normalized = text.toLowerCase();
  const known = knownPlaces.find((place) => place.aliases.some((alias) => normalized.includes(alias)));
  if (known) return { route: known.route, lat: known.lat, lng: known.lng, verified: true };

  const query = locationQuery(text);
  const apiKey = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_ROUTES_API_KEY;
  if (!query || !apiKey) return { ...jakartaCenter, verified: false };

  try {
    const payload = await searchGooglePlaces(
      apiKey,
      JSON.stringify({ textQuery: query, languageCode: "id", regionCode: "ID", maxResultCount: 1 })
    );
    const place = payload.places?.[0];
    const lat = place?.location?.latitude;
    const lng = place?.location?.longitude;
    if (typeof lat !== "number" || typeof lng !== "number" || !inGreaterJakarta(lat, lng)) {
      return { ...jakartaCenter, verified: false };
    }

    return { route: place?.displayName?.text || query.split(",")[0], lat, lng, verified: true };
  } catch (error) {
    console.warn("Location resolution failed:", error instanceof Error ? error.message : error);
    return { ...jakartaCenter, verified: false };
  }
}
import https from "node:https";
