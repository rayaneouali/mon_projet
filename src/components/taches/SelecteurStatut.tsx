"use client";

import { clsx } from "clsx";
import { Check } from "lucide-react";
import { STATUTS } from "@/lib/domaine/libelles";
import type { Statut } from "@/lib/domaine/types";

/** Choix du statut en un clic (contrôle segmenté). */
export function SelecteurStatut({
  valeur,
  onChange,
  disabled,
  taille = "md",
  sansAnnulee = false,
  libelle = "Statut",
}: {
  valeur: Statut;
  onChange: (s: Statut) => void;
  disabled?: boolean;
  taille?: "sm" | "md";
  sansAnnulee?: boolean;
  libelle?: string;
}) {
  const options = sansAnnulee ? STATUTS.filter((s) => s.valeur !== "annulee") : STATUTS;
  return (
    <div
      role="radiogroup"
      aria-label={libelle}
      className={clsx(
        "inline-flex w-full items-stretch gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1",
        taille === "sm" && "w-auto",
      )}
    >
      {options.map((s) => {
        const actif = s.valeur === valeur;
        return (
          <button
            key={s.valeur}
            type="button"
            role="radio"
            aria-checked={actif}
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              if (!actif) onChange(s.valeur);
            }}
            className={clsx(
              "relative flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full font-medium transition-all duration-300 disabled:cursor-not-allowed",
              taille === "md" ? "min-h-10 px-2 text-[0.8rem] sm:px-3" : "min-h-8 px-2.5 text-[0.72rem]",
              actif ? "text-black shadow-[0_4px_16px_-6px_rgb(0_0_0/0.6)]" : "text-cendre hover:bg-white/5 hover:text-white",
            )}
            style={actif ? { background: s.valeur === "a_faire" ? "#ececec" : s.couleur } : undefined}
          >
            {actif && <Check className={taille === "md" ? "size-3.5" : "size-3"} strokeWidth={2.5} />}
            {s.court}
          </button>
        );
      })}
    </div>
  );
}
