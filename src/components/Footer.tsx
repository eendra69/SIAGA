import { Activity, Clock3 } from "lucide-react";

type FooterProps = {
  totalReports: number;
  clock: string;
};

export function Footer({ totalReports, clock }: FooterProps) {
  return (
    <footer className="border-t border-slate-800 bg-slate-950">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-3 px-4 py-4 text-sm text-slate-400 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-indigo-300" />
          Total laporan masuk: <span className="font-semibold text-white">{totalReports}</span>
        </div>
        <div className="flex items-center gap-2">
          <Clock3 className="h-4 w-4 text-emerald-300" />
          Jam Sistem Jakarta: <span className="font-mono font-semibold text-white">{clock}</span>
        </div>
      </div>
    </footer>
  );
}
