import fs from "node:fs";
import path from "node:path";
import initSqlJs, { Database, SqlJsStatic } from "sql.js";

export type ReportRecord = {
  id: string;
  original_text: string;
  anonymized_story: string;
  incident_type: string;
  severity: number;
  route: string;
  time_of_day: string;
  lat: number;
  lng: number;
  location_verified?: number | null;
  created_at: string;
  source_type?: string | null;
  source_name?: string | null;
  source_url?: string | null;
  verification_status?: string | null;
  incident_status?: IncidentStatus | null;
  verification_count?: number | null;
};

export const verificationTypes = [
  "similar_seen",
  "official_present",
  "ongoing",
  "deescalated",
  "resolved_safe",
  "inaccurate"
] as const;

export type VerificationType = (typeof verificationTypes)[number];
export type IncidentStatus =
  | "unverified"
  | "community_confirmed"
  | "response_in_progress"
  | "deescalated"
  | "resolved";

export type VerificationSummary = {
  reportId: string;
  status: IncidentStatus;
  total: number;
  counts: Record<VerificationType, number>;
  userSelection: VerificationType | null;
};

let SQL: SqlJsStatic | undefined;
let db: Database | undefined;
const dataDir = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
const dbPath = path.join(dataDir, "siaga.sqlite");

export async function getDb() {
  if (!SQL) {
    SQL = await initSqlJs();
  }

  if (!db) {
    fs.mkdirSync(dataDir, { recursive: true });
    const existing = fs.existsSync(dbPath) ? fs.readFileSync(dbPath) : undefined;
    db = existing ? new SQL.Database(existing) : new SQL.Database();
    db.run(`
      CREATE TABLE IF NOT EXISTS reports (
        id TEXT PRIMARY KEY,
        original_text TEXT NOT NULL,
        anonymized_story TEXT NOT NULL,
        incident_type TEXT NOT NULL,
        severity INTEGER NOT NULL,
        route TEXT NOT NULL,
        time_of_day TEXT NOT NULL,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
    const columns = new Set(
      (db.exec("PRAGMA table_info(reports)")[0]?.values || []).map((row) => String(row[1]))
    );
    const migrations = [
      ["source_type", "TEXT"],
      ["source_name", "TEXT"],
      ["source_url", "TEXT"],
      ["verification_status", "TEXT"],
      ["incident_status", "TEXT NOT NULL DEFAULT 'unverified'"],
      ["verification_count", "INTEGER NOT NULL DEFAULT 0"],
      ["location_verified", "INTEGER NOT NULL DEFAULT 1"]
    ];
    migrations.forEach(([name, type]) => {
      if (!columns.has(name)) db?.run(`ALTER TABLE reports ADD COLUMN ${name} ${type}`);
    });
    db.run("CREATE UNIQUE INDEX IF NOT EXISTS reports_source_url_unique ON reports(source_url) WHERE source_url IS NOT NULL");
    db.run(`
      CREATE TABLE IF NOT EXISTS report_verifications (
        id TEXT PRIMARY KEY,
        report_id TEXT NOT NULL,
        session_hash TEXT NOT NULL,
        verification_type TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(report_id, session_hash),
        FOREIGN KEY(report_id) REFERENCES reports(id) ON DELETE CASCADE
      )
    `);
    db.run("CREATE INDEX IF NOT EXISTS report_verifications_report_id_idx ON report_verifications(report_id)");
    persistDb();
  }

  return db;
}

export function persistDb() {
  if (!db) return;
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(dbPath, Buffer.from(db.export()));
}

export async function listReports(limit = 80): Promise<ReportRecord[]> {
  const database = await getDb();
  const stmt = database.prepare(`
    SELECT * FROM reports
    ORDER BY datetime(created_at) DESC
    LIMIT $limit
  `);
  stmt.bind({ $limit: limit });
  const rows: ReportRecord[] = [];
  while (stmt.step()) rows.push(stmt.getAsObject() as ReportRecord);
  stmt.free();
  return rows;
}

export async function insertReport(report: ReportRecord) {
  const database = await getDb();
  database.run(
    `INSERT OR IGNORE INTO reports (
      id, original_text, anonymized_story, incident_type, severity, route,
      time_of_day, lat, lng, created_at, source_type, source_name, source_url,
      verification_status, incident_status, verification_count, location_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      report.id,
      report.original_text,
      report.anonymized_story,
      report.incident_type,
      report.severity,
      report.route,
      report.time_of_day,
      report.lat,
      report.lng,
      report.created_at,
      report.source_type || null,
      report.source_name || null,
      report.source_url || null,
      report.verification_status || null,
      report.incident_status || "unverified",
      report.verification_count || 0,
      report.location_verified ?? 1
    ]
  );
  persistDb();
}

export async function updateReportLocation(
  id: string,
  location: Pick<ReportRecord, "route" | "lat" | "lng" | "location_verified">
) {
  const database = await getDb();
  database.run(
    "UPDATE reports SET route = ?, lat = ?, lng = ?, location_verified = ? WHERE id = ?",
    [location.route, location.lat, location.lng, location.location_verified ?? 0, id]
  );
  persistDb();
}

export async function hasSourceUrl(sourceUrl: string) {
  const database = await getDb();
  const stmt = database.prepare("SELECT 1 FROM reports WHERE source_url = ? LIMIT 1");
  stmt.bind([sourceUrl]);
  const found = stmt.step();
  stmt.free();
  return found;
}

export async function clearReports() {
  const database = await getDb();
  database.run("DELETE FROM report_verifications");
  database.run("DELETE FROM reports");
  persistDb();
}

function emptyVerificationCounts(): Record<VerificationType, number> {
  return Object.fromEntries(verificationTypes.map((type) => [type, 0])) as Record<VerificationType, number>;
}

function deriveIncidentStatus(counts: Record<VerificationType, number>, latest: VerificationType | null): IncidentStatus {
  if (counts.resolved_safe >= 2 && latest === "resolved_safe") return "resolved";
  if (counts.deescalated >= 2 && (latest === "deescalated" || latest === "resolved_safe")) return "deescalated";
  if (counts.official_present >= 1 && latest !== "deescalated" && latest !== "resolved_safe") {
    return "response_in_progress";
  }
  if (counts.similar_seen + counts.ongoing >= 2) return "community_confirmed";
  return "unverified";
}

export async function getVerificationSummary(reportId: string, sessionHash?: string): Promise<VerificationSummary | null> {
  const database = await getDb();
  const reportStmt = database.prepare("SELECT 1 FROM reports WHERE id = ? LIMIT 1");
  reportStmt.bind([reportId]);
  if (!reportStmt.step()) {
    reportStmt.free();
    return null;
  }
  reportStmt.free();

  const counts = emptyVerificationCounts();
  const countStmt = database.prepare(`
    SELECT verification_type, COUNT(*) AS count
    FROM report_verifications
    WHERE report_id = ?
    GROUP BY verification_type
  `);
  countStmt.bind([reportId]);
  while (countStmt.step()) {
    const row = countStmt.getAsObject() as { verification_type: VerificationType; count: number };
    if (verificationTypes.includes(row.verification_type)) counts[row.verification_type] = Number(row.count);
  }
  countStmt.free();

  const latestStmt = database.prepare(`
    SELECT verification_type FROM report_verifications
    WHERE report_id = ? ORDER BY datetime(created_at) DESC, rowid DESC LIMIT 1
  `);
  latestStmt.bind([reportId]);
  const latest = latestStmt.step()
    ? (latestStmt.getAsObject().verification_type as VerificationType)
    : null;
  latestStmt.free();

  let userSelection: VerificationType | null = null;
  if (sessionHash) {
    const userStmt = database.prepare(`
      SELECT verification_type FROM report_verifications WHERE report_id = ? AND session_hash = ? LIMIT 1
    `);
    userStmt.bind([reportId, sessionHash]);
    if (userStmt.step()) userSelection = userStmt.getAsObject().verification_type as VerificationType;
    userStmt.free();
  }

  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return { reportId, status: deriveIncidentStatus(counts, latest), total, counts, userSelection };
}

export async function upsertReportVerification(
  reportId: string,
  sessionHash: string,
  verificationType: VerificationType
): Promise<VerificationSummary | null> {
  const database = await getDb();
  if (!(await getVerificationSummary(reportId, sessionHash))) return null;

  database.run(
    `INSERT INTO report_verifications (id, report_id, session_hash, verification_type, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(report_id, session_hash) DO UPDATE SET
       verification_type = excluded.verification_type,
       created_at = excluded.created_at`,
    [crypto.randomUUID(), reportId, sessionHash, verificationType, new Date().toISOString()]
  );

  const summary = await getVerificationSummary(reportId, sessionHash);
  if (!summary) return null;
  database.run(
    "UPDATE reports SET incident_status = ?, verification_count = ? WHERE id = ?",
    [summary.status, summary.total, reportId]
  );
  persistDb();
  return summary;
}
