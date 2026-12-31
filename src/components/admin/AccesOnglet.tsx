"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { ChevronDown } from "lucide-react";
import { ROLES } from "@/lib/domaine/libelles";
import { teinteOnglet } from "@/lib/domaine/onglets";
import type { Onglet, Role } from "@/lib/domaine/types";
import { SelecteurRole } from "./SelecteurRole";

/**
 * Accès d'une personne à un onglet principal.
 *  - Onglet sans sous-onglet (Rack, Commercial) : un seul sélecteur.
 *  - Onglet avec sous-onglets (Transport) : un sélecteur « tout Transport »
 *    qui donne le même rôle partout en 1 clic, et le détail par sous-onglet.
 */
export function AccesOnglet({
  principal,
  enfants,
  onglets,
  valeurs,
  libelle,
  enCours,
  onChange,
}: {
  principal: Onglet;
  /** Sous-onglets de l'onglet principal (vide pour Rack, Commercial…). */
  enfants: Onglet[];
  /** Tous les onglets (pour les couleurs). */
  onglets: Onglet[];
  /** id d'onglet → rôle actuel. */
  valeurs: Record<string, Role | null | undefined>;
  /** « Rôle de Lucas » : complété par le nom de l'onglet. */
  libelle: string;
  enCours: (ongletId: string) => boolean;
  /** Sur l'onglet principal : s'applique à tous ses sous-onglets. */
  onChange: (ongletId: string, role: Role | null) => void;
}) {
  const roles = enfants.map((e) => valeurs[e.id] ?? null);
  const mixte = roles.some((r) => r !== roles[0]);
  const [ouvert, setOuvert] = useState(false);

  if (enfants.length === 0) {
    return (
      <SelecteurRole
        libelle={`${libelle} dans ${principal.nom}`}
        valeur={valeurs[principal.id] ?? null}
        enCours={enCours(principal.id)}
        onChange={(r) => onChange(principal.id, r)}
      />
    );
  }

  const groupeEnCours = enCours(principal.id);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <div className="min-w-0 flex-1">
          <SelecteurRole
            libelle={`${libelle} dans tout ${principal.nom}`}
            valeur={mixte ? null : roles[0]}
            mixte={mixte}
            enCours={groupeEnCours}
            onChange={(r) => onChange(principal.id, r)}
          />
        </div>
        <button
          type="button"
          onClick={() => setOuvert((o) => !o)}
          aria-expanded={ouvert}
          aria-label={`Détail par sous-onglet de ${principal.nom}`}
          title="Détail par sous-onglet"
          className={clsx(
            "flex size-9 shrink-0 items-center justify-center rounded-full border transition",
            ouvert ? "border-white/25 bg-white/[0.06] text-white" : "border-white/[0.07] text-cendre hover:text-white",
          )}
        >
          <ChevronDown className={clsx("size-4 transition-transform duration-300", ouvert && "rotate-180")} />
        </button>
      </div>
      {mixte && !ouvert && (
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 pl-3 text-[0.7rem] text-cendre">
          {enfants.map((e) => (
            <span key={e.id} className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full" style={{ background: teinteOnglet(onglets, e) }} />
              {e.nom} : <span className="text-brume">{valeurs[e.id] ? ROLES[valeurs[e.id]!] : "aucun accès"}</span>
            </span>
          ))}
        </p>
      )}
      {ouvert && (
        <div className="space-y-2 border-l border-white/[0.08] pl-3 pt-0.5 animate-fondu">
          {enfants.map((e) => (
            <div key={e.id}>
              <span className="mb-1 flex items-center gap-1.5 text-[0.72rem] text-cendre">
                <span className="size-1.5 shrink-0 rounded-full" style={{ background: teinteOnglet(onglets, e) }} />
                {e.nom}
              </span>
              <SelecteurRole
                libelle={`${libelle} dans ${principal.nom} · ${e.nom}`}
                valeur={valeurs[e.id] ?? null}
                enCours={groupeEnCours || enCours(e.id)}
                onChange={(r) => onChange(e.id, r)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
