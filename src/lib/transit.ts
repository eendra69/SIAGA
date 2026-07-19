export type TransportKind = "WALK" | "BUS" | "SUBWAY" | "LIGHT_RAIL" | "TRAIN" | "TRANSIT";

export function transportKind(mode: string, vehicleType?: string): TransportKind {
  if (mode === "WALK") return "WALK";
  if (["BUS", "INTERCITY_BUS", "TROLLEYBUS"].includes(vehicleType || "")) return "BUS";
  if (vehicleType === "SUBWAY") return "SUBWAY";
  if (["LIGHT_RAIL", "TRAM"].includes(vehicleType || "")) return "LIGHT_RAIL";
  if (["RAIL", "TRAIN", "COMMUTER_TRAIN", "HEAVY_RAIL", "HIGH_SPEED_TRAIN", "MONORAIL"].includes(vehicleType || "")) {
    return "TRAIN";
  }
  return "TRANSIT";
}

export const transportLabels: Record<TransportKind, string> = {
  WALK: "Jalan kaki",
  BUS: "Bus",
  SUBWAY: "MRT / Subway",
  LIGHT_RAIL: "LRT / Tram",
  TRAIN: "Kereta / KRL",
  TRANSIT: "Transportasi umum"
};

export const transportColors: Record<TransportKind, string> = {
  WALK: "#475569",
  BUS: "#059669",
  SUBWAY: "#0284c7",
  LIGHT_RAIL: "#d97706",
  TRAIN: "#4f46e5",
  TRANSIT: "#7c3aed"
};

export const transportStyles: Record<TransportKind, string> = {
  WALK: "border-slate-600 bg-slate-800 text-slate-200",
  BUS: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  SUBWAY: "border-sky-500/40 bg-sky-500/10 text-sky-200",
  LIGHT_RAIL: "border-amber-500/40 bg-amber-500/10 text-amber-200",
  TRAIN: "border-indigo-500/40 bg-indigo-500/10 text-indigo-200",
  TRANSIT: "border-violet-500/40 bg-violet-500/10 text-violet-200"
};

export const transportIconStyles: Record<TransportKind, string> = {
  WALK: "text-slate-400",
  BUS: "text-emerald-300",
  SUBWAY: "text-sky-300",
  LIGHT_RAIL: "text-amber-300",
  TRAIN: "text-indigo-300",
  TRANSIT: "text-violet-300"
};
