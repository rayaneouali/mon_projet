"use client";

import { useEffect, useState } from "react";
import { clsx } from "clsx";
import { Link2 } from "lucide-react";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { Avatar } from "@/components/ui/Avatar";
import { PastilleStatut } from "./Marqueurs";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { ecouterChangements } from "@/lib/domaine/mutations";
import { jourCourt, plageHoraire } from "@/lib/domaine/dates";
import { nomComplet, teinteOnglet } from "@/lib/domaine/onglets";
import { SELECTION_TACHE, type Tache } from "@/lib/domaine/types";

/**
 * Les occurrences d'une tâche posée sur plusieurs jours ou plusieurs secteurs
 * (même groupe_id). Les règles RLS ne renvoient que celles que je peux voir.
 */
export function useOccurrences(tache: Pick<Tache, "id" | "groupe_id"> | null): Tache[] {
  const groupe = tache?.groupe_id ?? null;
  const [occurrences, setOccurrences] = useState<{ groupe: string; liste: Tache[] } | null>(null);

  useEffect(() => {
    if (!groupe) return;
    let actif = true;
    const charger = async () => {
      const { data } = await supabaseNavigateur().from("taches").select(SELECTION_TACHE).eq("groupe_id", groupe).order("debut").order("onglet_id");
      if (actif) setOccurrences({ groupe, liste: (data ?? []) as unknown as Tache[] });
    };
    void charger();
    const arreter = ecouterChangements(() => void charger());
    return () => {
      actif = false;
      arreter();
    };
  }, [groupe]);

  return groupe && occurrences?.groupe === groupe ? occurrences.liste : [];
}

/** Liste cliquable des occurrences liées (celle affichée est mise en avant). */
export function OccurrencesLiees({ occurrences, actuelle, ouvrir }: { occurrences: Tache[]; actuelle: string; ouvrir: (t: Tache) => void }) {
  const ctx = useContexte();
  if (occurrences.length < 2) return null;
  return (
    <div>
      <p className="mb-2.5 flex items-center gap-2 text-xs text-cendre">
        <Link2 className="size-3.5" />
        Tâche posée sur plusieurs jours ou secteurs : {occurrences.length} occurrences visibles
      </p>
      <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-[18px] border border-white/[0.07] bg-white/[0.02]">
        {occurrences.map((o) => {
          const onglet = ctx.onglets.find((x) => x.id === o.onglet_id);
          const ici = o.id === actuelle;
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={ici}
                onClick={() => ouvrir(o)}
                className={clsx("flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition", ici ? "bg-white/[0.05]" : "hover:bg-white/[0.04]")}
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: teinteOnglet(ctx.onglets, onglet) }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate first-letter:uppercase">
                    {jourCourt(o.debut)} · <span className="tabular-nums">{plageHoraire(o.debut, o.fin)}</span>
                  </span>
                  <span className="block truncate text-xs text-cendre">{nomComplet(ctx.onglets, onglet) || o.onglet?.nom}</span>
                </span>
                <PastilleStatut statut={o.statut} className="shrink-0" />
                <Avatar personne={o.assignee} taille="xs" />
                {ici && <span className="text-[0.66rem] uppercase tracking-[0.12em] text-cendre">ici</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
