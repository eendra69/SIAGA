import { BookOpen, Newspaper, ShieldCheck, Siren } from "lucide-react";

type HeaderProps = {
  onOpenGuide: () => void;
  onOpenSos: () => void;
  onScan: () => void;
  isScanning: boolean;
  scanSummary: string;
};

export function Header({ onOpenGuide, onOpenSos, onScan, isScanning, scanSummary }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/92 backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-500 text-white shadow-glow">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold tracking-wide text-white">SIAGA</h1>
              <span className="rounded-full border border-indigo-400/40 px-2 py-0.5 text-xs font-medium text-indigo-100">
                Jakarta Safety Network
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-sm text-emerald-200">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.9)]" />
              Active Monitoring
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-secondary" type="button" onClick={onOpenGuide}>
            <BookOpen className="h-4 w-4" />
            Bystander Guide
          </button>
          <div className="flex flex-col items-start gap-1">
            <button className="btn-secondary" type="button" onClick={onScan} disabled={isScanning}>
              <Newspaper className={`h-4 w-4 ${isScanning ? "animate-pulse" : ""}`} />
              {isScanning ? "Scanning 3 Sources..." : "Scan Public News"}
            </button>
            {scanSummary && <span className="max-w-56 text-xs text-slate-400">{scanSummary}</span>}
          </div>
          <button className="btn-danger" type="button" onClick={onOpenSos}>
            <Siren className="h-4 w-4" />
            SOS
          </button>
        </div>
      </div>
    </header>
  );
}
