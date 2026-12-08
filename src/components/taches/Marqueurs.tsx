import { clsx } from "clsx";
import { ORIGINES, STATUTS } from "@/lib/domaine/libelles";
import type { Origine, Statut } from "@/lib/domaine/types";

/** Badge « URGENT » : rouge corail, avec un point qui pulse. */
export function BadgeUrgent({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-corail font-bold uppercase text-white",
        compact ? "px-1.5 py-[1px] text-[0.58rem] tracking-[0.08em]" : "px-2 py-0.5 text-[0.62rem] tracking-[0.12em]",
        className,
      )}
    >
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full rounded-full bg-white animate-pulsation" />
        <span className="relative inline-flex size-1.5 rounded-full bg-white" />
      </span>
      Urgent
    </span>
  );
}

export function BadgeManquee({ className }: { className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center rounded-full border border-corail/50 px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#ff8f9a]",
        className,
      )}
    >
      Manquée
    </span>
  );
}

export function PastilleStatut({ statut, className }: { statut: Statut; className?: string }) {
  const s = STATUTS.find((x) => x.valeur === statut)!;
  return (
    <span className={clsx("inline-flex items-center gap-1.5 text-xs text-brume", className)}>
      <span className="size-1.5 rounded-full" style={{ background: s.couleur }} />
      {s.libelle}
    </span>
  );
}

/** Petit repère de couleur indiquant qui a créé la tâche. */
export function PuceOrigine({ origine, className }: { origine: Origine; className?: string }) {
  return (
    <span
      title={ORIGINES[origine].legende}
      className={clsx("inline-block size-2.5 shrink-0 rounded-[3px] rotate-45", className)}
      style={{ background: ORIGINES[origine].couleur }}
    />
  );
}

/** Légende du code couleur, affichée sur le calendrier et l'accueil. */
export function Legende({ className }: { className?: string }) {
  return (
    <div className={clsx("flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-cendre", className)}>
      {(["encadrement", "employe"] as const).map((o) => (
        <span key={o} className="inline-flex items-center gap-2">
          <PuceOrigine origine={o} />
          {ORIGINES[o].legende}
        </span>
      ))}
      <span className="inline-flex items-center gap-2">
        <BadgeUrgent compact />
        Tâche urgente
      </span>
    </div>
  );
}
