import { real, sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

export const reports = sqliteTable("reports", {
  id: text("id").primaryKey(),
  originalText: text("original_text").notNull(),
  anonymizedStory: text("anonymized_story").notNull(),
  incidentType: text("incident_type").notNull(),
  severity: integer("severity").notNull(),
  route: text("route").notNull(),
  timeOfDay: text("time_of_day").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  sourceType: text("source_type"),
  sourceName: text("source_name"),
  sourceUrl: text("source_url").unique(),
  verificationStatus: text("verification_status"),
  incidentStatus: text("incident_status").notNull().default("unverified"),
  verificationCount: integer("verification_count").notNull().default(0)
});

export const reportVerifications = sqliteTable("report_verifications", {
  id: text("id").primaryKey(),
  reportId: text("report_id").notNull(),
  sessionHash: text("session_hash").notNull(),
  verificationType: text("verification_type").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull()
});
