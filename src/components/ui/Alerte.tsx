import { clsx } from "clsx";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

type Ton = "erreur" | "succes" | "info";

const STYLES: Record<Ton, string> = {
  erreur: "border-corail/30 bg-corail/10 text-[#ffb3bb]",
  succes: "border-menthe/30 bg-menthe/10 text-[#a8f0d9]",
  info: "border-white/10 bg-white/[0.04] text-brume",
};

const ICONES = { erreur: AlertTriangle, succes: CheckCircle2, info: Info };

export function Alerte({ ton = "info", children, className }: { ton?: Ton; children: React.ReactNode; className?: string }) {
  const Icone = ICONES[ton];
  return (
    <div
      role={ton === "erreur" ? "alert" : "status"}
      className={clsx("flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm leading-relaxed animate-fondu", STYLES[ton], className)}
    >
      <Icone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="font-normal">{children}</div>
    </div>
  );
}
