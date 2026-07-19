import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  BadgeCheck,
  Bot,
  BookOpen,
  CircleCheck,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  LoaderCircle,
  MapPin,
  Mic,
  Radio,
  Send,
  ShieldCheck,
  ShieldAlert,
  Square,
  UserRoundCheck
} from "lucide-react";
import { getReportVerifications, getWhisperStatus, transcribeAudio } from "../lib/api";
import { IncidentStatus, Report, VerificationSummary, VerificationType } from "../types";

type ReportFeedProps = {
  reports: Report[];
  myReports: Report[];
  onSubmit: (text: string) => Promise<void>;
  onVerify: (reportId: string, verificationType: VerificationType) => Promise<VerificationSummary>;
  onOpenGuide: () => void;
};

const verificationActions: Array<{
  type: VerificationType;
  label: string;
  description: string;
  icon: typeof Eye;
}> = [
  { type: "similar_seen", label: "Melihat hal serupa", description: "Kejadian serupa terlihat di lokasi", icon: Eye },
  { type: "official_present", label: "Petugas di lokasi", description: "Petugas sudah hadir atau merespons", icon: ShieldCheck },
  { type: "ongoing", label: "Masih berlangsung", description: "Situasi masih terjadi saat ini", icon: Radio },
  { type: "deescalated", label: "Situasi mereda", description: "Ketegangan mulai berkurang", icon: BadgeCheck },
  { type: "resolved_safe", label: "Lokasi kembali aman", description: "Insiden selesai dan area terkendali", icon: CircleCheck },
  { type: "inaccurate", label: "Kurang tepat", description: "Informasi tidak sesuai pengamatan", icon: Flag }
];

const incidentStatuses: Record<IncidentStatus, { label: string; className: string }> = {
  unverified: { label: "Unverified", className: "border-slate-600 bg-slate-800 text-slate-300" },
  community_confirmed: { label: "Community Confirmed", className: "border-amber-400/30 bg-amber-500/10 text-amber-200" },
  response_in_progress: { label: "Petugas Hadir", className: "border-sky-400/30 bg-sky-500/10 text-sky-200" },
  deescalated: { label: "Mereda", className: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" },
  resolved: { label: "Resolved", className: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" }
};

function relativeJakartaTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta"
  }).format(new Date(value));
}

export function ReportFeed({ reports, myReports, onSubmit, onVerify, onOpenGuide }: ReportFeedProps) {
  const [activeTab, setActiveTab] = useState<"assistant" | "mine">("assistant");
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [whisperConfigured, setWhisperConfigured] = useState<boolean | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [verificationOpen, setVerificationOpen] = useState<string | null>(null);
  const [verificationSummaries, setVerificationSummaries] = useState<Record<string, VerificationSummary>>({});
  const [verifying, setVerifying] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const currentReports = activeTab === "assistant" ? reports : myReports;

  const severitySummary = useMemo(() => {
    const high = reports.filter((report) => report.severity >= 4).length;
    return `${high} high-priority / ${reports.length} total`;
  }, [reports]);

  useEffect(() => {
    getWhisperStatus()
      .then((status) => setWhisperConfigured(status.configured))
      .catch(() => setWhisperConfigured(false));

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (stopTimeoutRef.current) window.clearTimeout(stopTimeoutRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function clearRecordingTimers() {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (stopTimeoutRef.current) window.clearTimeout(stopTimeoutRef.current);
    timerRef.current = null;
    stopTimeoutRef.current = null;
  }

  async function processRecording(blob: Blob) {
    if (blob.size < 800) {
      setError("Rekaman terlalu singkat. Coba rekam kembali.");
      return;
    }
    setTranscribing(true);
    try {
      const transcript = await transcribeAudio(blob);
      setText((current) => (current.trim() ? `${current.trim()}\n${transcript}` : transcript));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Transkripsi Whisper gagal.");
    } finally {
      setTranscribing(false);
    }
  }

  async function startRecording() {
    setError("");
    if (!whisperConfigured) {
      setError("Whisper belum dikonfigurasi. Tambahkan OPENAI_API_KEY pada backend.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("Browser ini tidak mendukung perekaman audio.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        clearRecordingTimers();
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        chunksRef.current = [];
        void processRecording(blob);
      };
      recorder.start(250);
      setRecordingSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => setRecordingSeconds((seconds) => seconds + 1), 1000);
      stopTimeoutRef.current = window.setTimeout(() => recorder.stop(), 60_000);
    } catch (caught) {
      setError(caught instanceof Error && caught.name === "NotAllowedError"
        ? "Izin mikrofon ditolak oleh browser."
        : "Mikrofon tidak dapat diakses.");
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await onSubmit(text);
      setText("");
      setActiveTab("mine");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Laporan gagal dikirim.");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleVerification(reportId: string) {
    if (verificationOpen === reportId) {
      setVerificationOpen(null);
      return;
    }
    setVerificationOpen(reportId);
    setVerificationError("");
    if (verificationSummaries[reportId]) return;
    try {
      const summary = await getReportVerifications(reportId);
      setVerificationSummaries((current) => ({ ...current, [reportId]: summary }));
    } catch (caught) {
      setVerificationError(caught instanceof Error ? caught.message : "Status verifikasi gagal dimuat.");
    }
  }

  async function handleVerification(reportId: string, verificationType: VerificationType) {
    setVerificationError("");
    setVerifying(`${reportId}:${verificationType}`);
    try {
      const summary = await onVerify(reportId, verificationType);
      setVerificationSummaries((current) => ({ ...current, [reportId]: summary }));
    } catch (caught) {
      setVerificationError(caught instanceof Error ? caught.message : "Verifikasi komunitas gagal disimpan.");
    } finally {
      setVerifying("");
    }
  }

  return (
    <aside className="panel flex min-h-[720px] flex-col lg:w-[420px] xl:w-[470px]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="section-title">
            <Bot className="h-4 w-4" />
            AI Assistant
          </h2>
          <p className="mt-1 text-sm text-slate-400">{severitySummary}</p>
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-medium ${
            whisperConfigured
              ? "border-emerald-400/25 text-emerald-200"
              : "border-amber-400/25 text-amber-200"
          }`}
        >
          {whisperConfigured === null ? "Checking Whisper" : whisperConfigured ? "Whisper Ready" : "Whisper Offline"}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-2 rounded-lg border border-slate-800 bg-slate-950 p-1">
        <button
          className={`tab-button ${activeTab === "assistant" ? "tab-button-active" : ""}`}
          type="button"
          onClick={() => setActiveTab("assistant")}
        >
          <ShieldAlert className="h-4 w-4" />
          AI Assistant
        </button>
        <button
          className={`tab-button ${activeTab === "mine" ? "tab-button-active" : ""}`}
          type="button"
          onClick={() => setActiveTab("mine")}
        >
          <FileText className="h-4 w-4" />
          My Reports
        </button>
      </div>

      <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
        {currentReports.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
            Belum ada laporan pada tab ini.
          </div>
        ) : (
          currentReports.map((report) => {
            const summary = verificationSummaries[report.id];
            const status = incidentStatuses[summary?.status || report.incident_status || "unverified"];
            const selected = summary?.userSelection;
            const verificationCount = summary?.total ?? report.verification_count ?? 0;
            const isOpen = verificationOpen === report.id;

            return (
              <article key={report.id} className="rounded-lg border border-slate-800 bg-slate-900/80 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <MapPin className="h-4 w-4 flex-none text-indigo-300" />
                      <span className="truncate">{report.route}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{report.incident_type} · {report.time_of_day}</p>
                  </div>
                  <span className={`severity-badge severity-${Math.min(report.severity, 5)}`}>
                    {report.severity}/5
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-200">{report.anonymized_story}</p>
                {report.source_url && (
                  <a
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
                    href={report.source_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {report.source_name || "Sumber publik"} · Belum terverifikasi
                  </a>
                )}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    {relativeJakartaTime(report.created_at)}
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${status.className}`}>
                    {status.label}
                  </span>
                </div>

                <button
                  className="mt-3 flex w-full items-center justify-between border-t border-slate-800 pt-3 text-left text-xs font-medium text-slate-300 hover:text-white"
                  type="button"
                  onClick={() => void toggleVerification(report.id)}
                  aria-expanded={isOpen}
                >
                  <span className="inline-flex items-center gap-2">
                    <UserRoundCheck className="h-4 w-4 text-indigo-300" />
                    Community verification
                  </span>
                  <span className="text-slate-500">{verificationCount} respons</span>
                </button>

                {isOpen && (
                  <div className="mt-3 border-t border-slate-800 pt-3">
                    <p className="text-xs leading-5 text-slate-400">
                      Pilih yang Anda amati langsung. Satu respons per sesi dan tanpa identitas atau lokasi perangkat.
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {verificationActions.map((action) => {
                        const Icon = action.icon;
                        const isSelected = selected === action.type;
                        const isSaving = verifying === `${report.id}:${action.type}`;
                        return (
                          <button
                            key={action.type}
                            className={`min-h-[72px] border p-2.5 text-left transition ${isSelected ? "border-indigo-400 bg-indigo-500/15 text-white" : "border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-600"}`}
                            type="button"
                            onClick={() => void handleVerification(report.id, action.type)}
                            disabled={Boolean(verifying)}
                            title={action.description}
                          >
                            <span className="flex items-center gap-2 text-xs font-semibold">
                              {isSaving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4 text-indigo-300" />}
                              {action.label}
                            </span>
                            <span className="mt-1 block text-[11px] leading-4 text-slate-500">
                              {summary?.counts[action.type] || 0} respons
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {verificationError && <p className="mt-2 text-xs text-rose-300">{verificationError}</p>}
                    <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-800 pt-3">
                      <p className="text-xs leading-5 text-slate-400">
                        Utamakan <span className="text-slate-200">Delegate, Distract, Delay</span>. Jangan berkonfrontasi bila tidak aman.
                      </p>
                      <button
                        className="icon-button h-9 w-9 flex-none"
                        type="button"
                        onClick={onOpenGuide}
                        title="Buka panduan intervensi 5D"
                      >
                        <BookOpen className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      <form className="mt-5 border-t border-slate-800 pt-4" onSubmit={handleSubmit}>
        <label className="field-label">
          Ceritakan kejadian
          <textarea
            className="input min-h-32 resize-none"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Contoh: Di Stasiun Manggarai ada orang mengikuti saya dari peron ke pintu keluar..."
          />
        </label>
        <div className="mt-2 flex items-start gap-2 rounded-lg border border-indigo-400/20 bg-indigo-500/10 p-3 text-xs leading-5 text-indigo-100">
          <AudioLines className={`mt-0.5 h-4 w-4 flex-none ${recording ? "animate-pulse text-rose-300" : ""}`} />
          <div className="flex-1">
            <p>
              {recording
                ? `Merekam suara · ${recordingSeconds}s / 60s`
                : transcribing
                  ? "Whisper sedang mentranskripsi rekaman..."
                  : "Rekaman diproses sementara dan tidak disimpan setelah transkripsi."}
            </p>
          </div>
          <button
            className={recording ? "btn-danger min-h-9 px-3 py-1.5" : "btn-secondary min-h-9 px-3 py-1.5"}
            type="button"
            onClick={recording ? stopRecording : startRecording}
            disabled={transcribing || whisperConfigured !== true}
            title={recording ? "Stop recording" : "Record voice report"}
          >
            {transcribing ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : recording ? (
              <Square className="h-4 w-4 fill-current" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
            {recording ? "Stop" : "Record"}
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
        <button className="btn-primary mt-3 w-full justify-center" type="submit" disabled={submitting}>
          {submitting ? <UserRoundCheck className="h-4 w-4 animate-pulse" /> : <Send className="h-4 w-4" />}
          {submitting ? "Memproses Laporan..." : "Submit Anonymous Report"}
        </button>
      </form>
    </aside>
  );
}
