export type VerificationType =
  | "similar_seen"
  | "official_present"
  | "ongoing"
  | "deescalated"
  | "resolved_safe"
  | "inaccurate";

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

export type Report = {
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

export type NewsScanResult = {
  inserted: number;
  matched: number;
  sources: Array<{
    source: string;
    fetched: number;
    matched: number;
    error?: string;
  }>;
  reports: Report[];
};

export type PlannedRoute = {
  id: string;
  origin: string;
  destination: string;
  duration: string;
  durationSeconds: number;
  distance: string;
  line: string;
  reportedRisk: number;
  riskLevel: "low" | "medium" | "high";
  nearbyAlerts: number;
  highSeverityAlerts: number;
  nearbyLocations: string[];
  recommendation: "Safest" | "Fastest" | "Alternative" | "Safest & Fastest";
  points: Array<{ lat: number; lng: number }>;
  steps: Array<{
    instruction: string;
    mode: string;
    line?: string;
    departureStop?: string;
    arrivalStop?: string;
    vehicleType?: string;
    vehicleName?: string;
    points: Array<{ lat: number; lng: number }>;
  }>;
};

export type RouteSearchResult = {
  routes: PlannedRoute[];
};
