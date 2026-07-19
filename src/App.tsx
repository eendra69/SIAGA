import { useEffect, useState } from "react";
import { Footer } from "./components/Footer";
import { GuideModal } from "./components/GuideModal";
import { Header } from "./components/Header";
import { IncidentMap } from "./components/IncidentMap";
import { LiveAlerts } from "./components/LiveAlerts";
import { ReportFeed } from "./components/ReportFeed";
import { RoutePlanner } from "./components/RoutePlanner";
import { SosModal } from "./components/SosModal";
import { getReports, scanPublicNews, seedReports, submitReport, verifyReport } from "./lib/api";
import { defaultReports } from "./data/defaultReports";
import { PlannedRoute, Report, VerificationType } from "./types";

function jakartaClock() {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Jakarta",
    timeZoneName: "short"
  }).format(new Date());
}

const reportSnapshotKey = "siaga-report-snapshot-v1";

function initialReports() {
  try {
    const cached = JSON.parse(window.localStorage.getItem(reportSnapshotKey) || "[]") as Report[];
    if (Array.isArray(cached) && cached.length) return cached;
  } catch {
    // A corrupt browser snapshot should not block the safety map.
  }
  return defaultReports();
}

export default function App() {
  const [reports, setReports] = useState<Report[]>(initialReports);
  const [myReports, setMyReports] = useState<Report[]>([]);
  const [route, setRoute] = useState<PlannedRoute | null>(null);
  const [clock, setClock] = useState(jakartaClock());
  const [guideOpen, setGuideOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanSummary, setScanSummary] = useState("");

  useEffect(() => {
    getReports()
      .then((items) => {
        if (items.length) setReports(items);
        else return seedReports().then(setReports);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (reports.length) window.localStorage.setItem(reportSnapshotKey, JSON.stringify(reports));
  }, [reports]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(jakartaClock()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function handleSubmitReport(text: string) {
    const report = await submitReport(text);
    setReports((current) => [report, ...current]);
    setMyReports((current) => [report, ...current]);
  }

  async function handleVerifyReport(reportId: string, verificationType: VerificationType) {
    const summary = await verifyReport(reportId, verificationType);
    const applySummary = (items: Report[]) => items.map((report) =>
      report.id === reportId
        ? { ...report, incident_status: summary.status, verification_count: summary.total }
        : report
    );
    setReports(applySummary);
    setMyReports(applySummary);
    return summary;
  }

  async function handleScan() {
    setIsScanning(true);
    setScanSummary("");
    try {
      const result = await scanPublicNews();
      setReports(result.reports);
      const available = result.sources.filter((source) => !source.error).length;
      setScanSummary(`${result.inserted} berita baru dari ${available}/${result.sources.length} sumber`);
    } catch (error) {
      setScanSummary(error instanceof Error ? error.message : "Pemindaian gagal");
    } finally {
      setIsScanning(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header
        onOpenGuide={() => setGuideOpen(true)}
        onOpenSos={() => setSosOpen(true)}
        onScan={handleScan}
        isScanning={isScanning}
        scanSummary={scanSummary}
      />

      <main className="mx-auto flex max-w-[1500px] flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <LiveAlerts reports={reports} />
          <RoutePlanner route={route} onRoute={setRoute} />
          <IncidentMap reports={reports} route={route} />
        </div>
        <ReportFeed
          reports={reports}
          myReports={myReports}
          onSubmit={handleSubmitReport}
          onVerify={handleVerifyReport}
          onOpenGuide={() => setGuideOpen(true)}
        />
      </main>

      <Footer totalReports={reports.length} clock={clock} />
      <SosModal open={sosOpen} onClose={() => setSosOpen(false)} />
      <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
