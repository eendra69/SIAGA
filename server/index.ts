import cors from "cors";
import { createHash } from "node:crypto";
import path from "node:path";
import dotenv from "dotenv";
import express from "express";
import multer from "multer";
import {
  clearReports,
  getVerificationSummary,
  hasSourceUrl,
  insertReport,
  listReports,
  ReportRecord,
  updateReportLocation,
  upsertReportVerification,
  verificationTypes
} from "./db";
import { NewsItem, scanPublicNews } from "./newsScanner";
import { rankRoutesByReportedRisk } from "./routeRisk";
import { computeTransitRoutes } from "./routeService";
import { transcribeWithWhisper } from "./transcriptionService";
import { resolveReportLocation } from "./locationService";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 8787);
const production = process.env.NODE_ENV === "production";
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    callback(null, file.mimetype.startsWith("audio/"));
  }
});

app.use(cors());
app.use(express.json({ limit: "1mb" }));

const typeRules = [
  { type: "Pelecehan", severity: 5, words: ["pelecehan", "catcall", "diikuti", "mengikuti", "menguntit", "menyentuh"] },
  { type: "Copet", severity: 4, words: ["copet", "dompet", "hp", "tas", "dicuri"] },
  { type: "Keributan", severity: 3, words: ["ribut", "berkelahi", "dorong", "teriak"] },
  { type: "Penipuan", severity: 2, words: ["modus", "tipu", "paksa", "uang"] }
];

function inferTimeOfDay(date = new Date()) {
  const jakartaHour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta"
    }).format(date)
  );
  if (jakartaHour < 11) return "Pagi";
  if (jakartaHour < 16) return "Siang";
  if (jakartaHour < 19) return "Sore";
  return "Malam";
}

async function processReport(text: string): Promise<Omit<ReportRecord, "id" | "created_at">> {
  const normalized = text.toLowerCase();
  const matched = typeRules.find((rule) =>
    rule.words.some((word) => new RegExp(`\\b${word}\\b`, "i").test(normalized))
  );
  const place = await resolveReportLocation(text);
  const cleaned = text
    .replace(/\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)+\b/g, "seseorang")
    .replace(/\b08\d{7,12}\b/g, "[nomor disamarkan]")
    .trim();

  return {
    original_text: text,
    anonymized_story: cleaned || "Laporan anonim diterima dan sedang diverifikasi.",
    incident_type: matched?.type || "Keamanan Umum",
    severity: matched?.severity || 2,
    route: place.route,
    time_of_day: inferTimeOfDay(),
    lat: place.lat,
    lng: place.lng,
    location_verified: place.verified ? 1 : 0
  };
}

async function makeReport(input: string, createdAt = new Date()) {
  return {
    id: crypto.randomUUID(),
    ...await processReport(input),
    created_at: createdAt.toISOString()
  };
}

async function makeExternalReport(item: NewsItem): Promise<ReportRecord> {
  const report = await makeReport(`${item.title}. ${item.description}`, new Date(item.publishedAt));
  return {
    ...report,
    anonymized_story: item.title,
    source_type: item.sourceType,
    source_name: item.sourceName,
    source_url: item.sourceUrl,
    verification_status: "unverified"
  };
}

const seedTexts = [
  "Di Stasiun Manggarai ada seseorang mengikuti penumpang perempuan dari peron 6 sampai tangga keluar sekitar malam.",
  "HP teman saya hampir dicopet di Halte Bundaran HI ketika antre naik TransJakarta.",
  "Ada keributan kecil di Stasiun Tanah Abang, penumpang saling dorong dekat pintu kereta.",
  "Modus minta uang paksa terlihat di sekitar Halte Harmoni, targetnya komuter yang berjalan sendiri.",
  "Catcall terjadi di akses Stasiun Sudirman saat jam pulang kantor.",
  "Tas penumpang dibuka orang tidak dikenal di Terminal Kampung Melayu.",
  "Area Stasiun Juanda cukup padat dan ada orang memaksa menawarkan bantuan pembelian tiket.",
  "Di Stasiun Kota ada laporan pelecehan verbal di koridor menuju pintu keluar."
];

let defaultSeedInProgress: Promise<void> | null = null;

async function ensureDefaultReports() {
  const existing = await listReports();
  if (existing.length) return existing;

  if (!defaultSeedInProgress) {
    defaultSeedInProgress = (async () => {
      const now = Date.now();
      for (const [index, text] of seedTexts.entries()) {
        await insertReport(await makeReport(text, new Date(now - index * 3 * 60 * 60 * 1000)));
      }
    })().finally(() => {
      defaultSeedInProgress = null;
    });
  }
  await defaultSeedInProgress;
  return listReports();
}

async function repairLegacyReportLocations() {
  const reports = await listReports();
  const candidates = reports.filter((report) => {
    if (report.source_type) return false;
    const text = report.original_text.toLowerCase();
    const savedRoute = report.route.toLowerCase().replace(/^(stasiun|halte|terminal)\s+/, "");
    return /\b(?:di|dekat|sekitar|area|lokasi|kawasan|depan|belakang|seberang)\s+/i.test(report.original_text) && !text.includes(savedRoute);
  });

  for (const report of candidates) {
    const location = await resolveReportLocation(report.original_text);
    await updateReportLocation(report.id, {
      route: location.route,
      lat: location.lat,
      lng: location.lng,
      location_verified: location.verified ? 1 : 0
    });
  }
  if (candidates.length) console.log(`Reprocessed ${candidates.length} legacy report locations.`);
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "SIAGA API" });
});

app.get("/api/config", (_req, res) => {
  res.json({
    googleMapsApiKey: process.env.GOOGLE_MAPS_BROWSER_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || "",
    googleMapsMapId: process.env.GOOGLE_MAPS_MAP_ID || process.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID"
  });
});

app.get("/api/transcriptions/status", (_req, res) => {
  res.json({
    configured: Boolean(process.env.OPENAI_API_KEY),
    model: "whisper-1"
  });
});

app.post("/api/transcriptions", audioUpload.single("audio"), async (req, res) => {
  if (!process.env.OPENAI_API_KEY) {
    res.status(503).json({ error: "Whisper belum dikonfigurasi. Tambahkan OPENAI_API_KEY pada backend." });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: "Rekaman audio tidak ditemukan atau format tidak didukung." });
    return;
  }

  try {
    const text = await transcribeWithWhisper(req.file);
    res.json({ text, model: "whisper-1" });
  } catch (error) {
    res.status(502).json({ error: error instanceof Error ? error.message : "Transkripsi Whisper gagal." });
  }
});

app.get("/api/reports", async (_req, res, next) => {
  try {
    res.json(await ensureDefaultReports());
  } catch (error) {
    next(error);
  }
});

function verificationSessionHash(value: unknown) {
  const sessionId = String(value || "").trim();
  if (!/^[A-Za-z0-9-]{16,100}$/.test(sessionId)) return null;
  return createHash("sha256").update(sessionId).digest("hex");
}

app.get("/api/reports/:id/verifications", async (req, res, next) => {
  try {
    const sessionHash = verificationSessionHash(req.query.sessionId);
    if (!sessionHash) {
      res.status(400).json({ error: "Sesi verifikasi tidak valid." });
      return;
    }
    const summary = await getVerificationSummary(req.params.id, sessionHash);
    if (!summary) {
      res.status(404).json({ error: "Laporan tidak ditemukan." });
      return;
    }
    res.json(summary);
  } catch (error) {
    next(error);
  }
});

app.post("/api/reports/:id/verifications", async (req, res, next) => {
  try {
    const sessionHash = verificationSessionHash(req.body?.sessionId);
    const verificationType = String(req.body?.verificationType || "");
    if (!sessionHash || !verificationTypes.includes(verificationType as (typeof verificationTypes)[number])) {
      res.status(400).json({ error: "Pilihan verifikasi atau sesi tidak valid." });
      return;
    }
    const summary = await upsertReportVerification(
      req.params.id,
      sessionHash,
      verificationType as (typeof verificationTypes)[number]
    );
    if (!summary) {
      res.status(404).json({ error: "Laporan tidak ditemukan." });
      return;
    }
    res.json(summary);
  } catch (error) {
    next(error);
  }
});

app.post("/api/reports", async (req, res, next) => {
  try {
    const text = String(req.body?.text || "").trim();
    if (text.length < 12) {
      res.status(400).json({ error: "Laporan terlalu pendek untuk diproses." });
      return;
    }
    const report = await makeReport(text);
    await insertReport(report);
    res.status(201).json(report);
  } catch (error) {
    next(error);
  }
});

app.post("/api/seed", async (_req, res, next) => {
  try {
    await clearReports();
    const now = Date.now();
    for (const [index, text] of seedTexts.entries()) {
      await insertReport(await makeReport(text, new Date(now - index * 1000 * 60 * 60 * 3)));
    }
    res.status(201).json({ inserted: seedTexts.length, reports: await listReports() });
  } catch (error) {
    next(error);
  }
});

app.post("/api/news/scan", async (_req, res, next) => {
  try {
    const scan = await scanPublicNews();
    const newItems: NewsItem[] = [];
    for (const item of scan.items) {
      if (!await hasSourceUrl(item.sourceUrl)) newItems.push(item);
    }

    const preparedReports = await Promise.all(newItems.slice(0, 12).map(makeExternalReport));
    for (const report of preparedReports) await insertReport(report);

    res.status(201).json({
      inserted: preparedReports.length,
      matched: scan.items.length,
      sources: scan.sources.map(({ source, fetched, items, error }) => ({
        source,
        fetched,
        matched: items.length,
        error
      })),
      reports: await listReports()
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/routes", async (req, res) => {
  const origin = String(req.body?.origin || "").trim();
  const destination = String(req.body?.destination || "").trim();
  if (origin.length < 3 || destination.length < 3) {
    res.status(400).json({ error: "Origin dan destination wajib diisi." });
    return;
  }

  try {
    const routes = await computeTransitRoutes(origin, destination);
    res.json({ routes: rankRoutesByReportedRisk(routes, await listReports()) });
  } catch (error) {
    res.status(502).json({
      error: error instanceof Error ? error.message : "Rute transportasi umum gagal dihitung."
    });
  }
});

if (production) {
  const distPath = path.resolve(process.cwd(), "dist");
  app.use(express.static(distPath));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(path.join(distPath, "index.html"));
  });
}

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  res.status(500).json({ error: "SIAGA API mengalami gangguan." });
});

app.listen(port, () => {
  console.log(`SIAGA API running on http://localhost:${port}`);
  ensureDefaultReports()
    .then(() => repairLegacyReportLocations())
    .catch((error) => console.error("Report initialization failed:", error));
});
