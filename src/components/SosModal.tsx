import { Phone, Shield, X } from "lucide-react";

type SosModalProps = {
  open: boolean;
  onClose: () => void;
};

const contacts = [
  { name: "KAI Commuter", number: "121", detail: "Layanan bantuan perjalanan KRL" },
  { name: "TransJakarta", number: "1500-102", detail: "Pusat informasi dan pengaduan koridor" },
  { name: "SAPA 129", number: "129", detail: "Layanan Perempuan & Anak" }
];

export function SosModal({ open, onClose }: SosModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sos-title">
      <div className="modal-panel border-rose-500/30">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="sos-title" className="flex items-center gap-2 text-xl font-semibold text-white">
              <Shield className="h-5 w-5 text-rose-300" />
              Emergency Hub
            </h2>
            <p className="mt-2 text-sm text-slate-300">Pilih kontak darurat atau gunakan simulasi panggilan untuk keluar dari situasi tidak aman.</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close SOS modal">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 grid gap-3">
          {contacts.map((contact) => (
            <a key={contact.number} className="contact-card" href={`tel:${contact.number}`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-500/15 text-rose-200">
                <Phone className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-white">{contact.name}</span>
                <span className="block text-sm text-slate-400">{contact.detail}</span>
              </span>
              <span className="ml-auto font-mono text-sm font-semibold text-rose-100">{contact.number}</span>
            </a>
          ))}
        </div>

        <button className="mt-5 flex w-full animate-pulse items-center justify-center gap-2 rounded-lg bg-black px-4 py-3 font-semibold text-white ring-1 ring-white/10" type="button">
          <Phone className="h-4 w-4" />
          Simulate Fake Call
        </button>
      </div>
    </div>
  );
}
