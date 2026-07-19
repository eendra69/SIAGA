import { CheckCircle2, HandHeart, X } from "lucide-react";

type GuideModalProps = {
  open: boolean;
  onClose: () => void;
};

const fiveD = [
  ["Direct", "Tegur pelaku secara singkat dan jelas jika situasi cukup aman."],
  ["Distract", "Alihkan perhatian dengan bertanya arah, jam, atau bantuan kecil."],
  ["Delegate", "Minta petugas stasiun, satpam, kondektur, atau penumpang lain membantu."],
  ["Document", "Catat waktu, lokasi, ciri, dan bukti tanpa menyebarkan wajah korban."],
  ["Delay", "Setelah kejadian, cek kondisi korban dan tawarkan bantuan praktis."]
];

const victimGuide = [
  "Pindah ke area terang, dekat petugas, atau kerumunan yang aman.",
  "Hubungi kontak tepercaya dan bagikan lokasi real-time.",
  "Simpan bukti, nomor kereta/koridor, waktu, dan deskripsi pelaku.",
  "Laporkan ke petugas operator atau layanan pendampingan bila siap."
];

export function GuideModal({ open, onClose }: GuideModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <div className="modal-panel max-w-3xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="guide-title" className="flex items-center gap-2 text-xl font-semibold text-white">
              <HandHeart className="h-5 w-5 text-indigo-300" />
              Bystander Intervention 5D
            </h2>
            <p className="mt-2 text-sm text-slate-300">Panduan tindakan aman untuk membantu tanpa memperbesar risiko.</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close guide modal">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-5">
          {fiveD.map(([title, detail]) => (
            <div key={title} className="rounded-lg border border-slate-800 bg-slate-900/80 p-4">
              <p className="font-semibold text-indigo-100">{title}</p>
              <p className="mt-2 text-sm leading-6 text-slate-300">{detail}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-lg border border-emerald-500/25 bg-emerald-950/20 p-4">
          <h3 className="font-semibold text-emerald-100">If You Are a Victim</h3>
          <div className="mt-3 grid gap-2">
            {victimGuide.map((item) => (
              <div key={item} className="flex gap-2 text-sm text-slate-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none text-emerald-300" />
                {item}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
