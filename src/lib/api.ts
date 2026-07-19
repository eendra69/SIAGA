import { NewsScanResult, Report, RouteSearchResult, VerificationSummary, VerificationType } from "../types";

function verificationSessionId() {
  const key = "siaga-verification-session";
  let sessionId = window.sessionStorage.getItem(key);
  if (!sessionId) {
    sessionId = window.crypto.randomUUID();
    window.sessionStorage.setItem(key, sessionId);
  }
  return sessionId;
}

export async function getReports(): Promise<Report[]> {
  const response = await fetch("/api/reports");
  if (!response.ok) throw new Error("Gagal mengambil laporan");
  return response.json();
}

export async function getRuntimeConfig(): Promise<{ googleMapsApiKey: string; googleMapsMapId: string }> {
  const response = await fetch("/api/config");
  if (!response.ok) throw new Error("Konfigurasi aplikasi tidak tersedia.");
  return response.json();
}

export async function submitReport(text: string): Promise<Report> {
  const response = await fetch("/api/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text })
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "Gagal mengirim laporan");
  }
  return response.json();
}

export async function getReportVerifications(reportId: string): Promise<VerificationSummary> {
  const query = new URLSearchParams({ sessionId: verificationSessionId() });
  const response = await fetch(`/api/reports/${encodeURIComponent(reportId)}/verifications?${query}`);
  if (!response.ok) throw new Error("Status verifikasi tidak tersedia.");
  return response.json();
}

export async function verifyReport(reportId: string, verificationType: VerificationType): Promise<VerificationSummary> {
  const response = await fetch(`/api/reports/${encodeURIComponent(reportId)}/verifications`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId: verificationSessionId(), verificationType })
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "Verifikasi komunitas gagal disimpan.");
  }
  return response.json();
}

export async function seedReports(): Promise<Report[]> {
  const response = await fetch("/api/seed", { method: "POST" });
  if (!response.ok) throw new Error("Gagal membuat data demo");
  const payload = await response.json();
  return payload.reports;
}

export async function scanPublicNews(): Promise<NewsScanResult> {
  const response = await fetch("/api/news/scan", { method: "POST" });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "Pemindaian berita gagal");
  }
  return response.json();
}

export async function findTransitRoutes(origin: string, destination: string): Promise<RouteSearchResult> {
  const response = await fetch("/api/routes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ origin, destination })
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "Rute transportasi umum gagal dihitung.");
  }
  return response.json();
}

export async function getWhisperStatus(): Promise<{ configured: boolean; model: string }> {
  const response = await fetch("/api/transcriptions/status");
  if (!response.ok) throw new Error("Status Whisper tidak tersedia.");
  return response.json();
}

export async function transcribeAudio(audio: Blob): Promise<string> {
  const formData = new FormData();
  const extension = audio.type.includes("ogg") ? "ogg" : "webm";
  formData.append("audio", audio, `siaga-recording.${extension}`);
  const response = await fetch("/api/transcriptions", { method: "POST", body: formData });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "Transkripsi Whisper gagal.");
  }
  const payload = await response.json();
  return payload.text;
}
