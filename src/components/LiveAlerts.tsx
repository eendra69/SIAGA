import { AlertTriangle } from "lucide-react";
import { Report } from "../types";

type LiveAlertsProps = {
  reports: Report[];
};

export function LiveAlerts({ reports }: LiveAlertsProps) {
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const alerts = reports.filter((report) => report.severity >= 4 && new Date(report.created_at).getTime() > oneDayAgo);

  if (alerts.length === 0) {
    return (
      <section className="panel border-emerald-500/25 bg-emerald-950/30">
        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-100">
          <AlertTriangle className="h-4 w-4" />
          Live Alerts
        </div>
        <p className="mt-2 text-sm text-emerald-50/70">Tidak ada laporan severity tinggi dalam 24 jam terakhir.</p>
      </section>
    );
  }

  return (
    <section className="panel border-rose-500/35 bg-rose-950/45">
      <div className="flex items-center gap-2 text-sm font-semibold text-rose-100">
        <AlertTriangle className="h-4 w-4" />
        Live Alerts
      </div>
      <div className="mt-3 grid gap-2">
        {alerts.slice(0, 3).map((alert) => (
          <article key={alert.id} className="rounded-md border border-rose-400/20 bg-rose-500/10 p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium text-white">{alert.incident_type}</p>
              <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-semibold text-white">
                Severity {alert.severity}
              </span>
            </div>
            <p className="mt-1 text-sm text-rose-50/78">{alert.route}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
