import { Report } from "../types";

const baseline = [
  ["Stasiun Manggarai", "Pelecehan", 5, -6.2098, 106.8501, "Seorang penumpang merasa diikuti dari peron menuju tangga keluar."],
  ["Halte Bundaran HI", "Copet", 4, -6.1944, 106.8229, "Percobaan pencopetan dilaporkan saat antre naik TransJakarta."],
  ["Stasiun Tanah Abang", "Keributan", 3, -6.1857, 106.8106, "Keributan dan saling dorong terjadi dekat pintu kereta."],
  ["Halte Harmoni", "Penipuan", 2, -6.1646, 106.8205, "Modus meminta uang secara paksa terlihat di sekitar halte."],
  ["Stasiun Sudirman", "Pelecehan", 5, -6.2023, 106.823, "Pelecehan verbal dilaporkan pada akses stasiun saat jam pulang."],
  ["Terminal Kampung Melayu", "Copet", 4, -6.2243, 106.8667, "Tas penumpang dibuka oleh orang tidak dikenal."],
  ["Stasiun Juanda", "Penipuan", 2, -6.1666, 106.8306, "Seseorang memaksa menawarkan bantuan pembelian tiket."],
  ["Stasiun Kota", "Pelecehan", 5, -6.1375, 106.8147, "Pelecehan verbal dilaporkan di koridor menuju pintu keluar."]
] as const;

export function defaultReports(): Report[] {
  const now = Date.now();
  return baseline.map(([route, incidentType, severity, lat, lng, story], index) => ({
    id: `baseline-${index + 1}`,
    original_text: story,
    anonymized_story: story,
    incident_type: incidentType,
    severity,
    route,
    time_of_day: index < 3 ? "Malam" : "Sore",
    lat,
    lng,
    location_verified: 1,
    created_at: new Date(now - index * 3 * 60 * 60 * 1000).toISOString(),
    incident_status: "unverified",
    verification_count: 0
  }));
}
