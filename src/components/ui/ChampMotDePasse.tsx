"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { libelle: string };

export function ChampMotDePasse({ libelle, id, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const autoId = useId();
  const champId = id ?? autoId;
  return (
    <div>
      <label htmlFor={champId} className="mb-2 block text-sm text-brume">
        {libelle}
      </label>
      <div className="relative">
        <input id={champId} type={visible ? "text" : "password"} className="champ pr-12" {...props} />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-1.5 my-auto flex size-10 items-center justify-center rounded-full text-cendre transition hover:bg-white/5 hover:text-white"
          aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        >
          {visible ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
        </button>
      </div>
    </div>
  );
}

/** Indicateur de robustesse : 0 à 4. */
export function robustesse(mdp: string) {
  let score = 0;
  if (mdp.length >= 8) score++;
  if (mdp.length >= 12) score++;
  if (/[A-Z]/.test(mdp) && /[a-z]/.test(mdp)) score++;
  if (/\d/.test(mdp) && /[^A-Za-z0-9]/.test(mdp)) score++;
  return score;
}

export function JaugeMotDePasse({ mdp }: { mdp: string }) {
  const score = robustesse(mdp);
  const libelles = ["Trop court", "Faible", "Correct", "Bon", "Excellent"];
  const couleurs = ["#ff4d5e", "#ff4d5e", "#ffb829", "#a084ff", "#3ddcab"];
  if (!mdp) return null;
  return (
    <div className="mt-3 flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className="h-1 flex-1 rounded-full transition-colors duration-300"
            style={{ background: i < score ? couleurs[score] : "rgb(255 255 255 / 0.08)" }}
          />
        ))}
      </div>
      <span className="w-20 text-right text-xs" style={{ color: couleurs[score] }}>
        {mdp.length < 8 ? libelles[0] : libelles[score]}
      </span>
    </div>
  );
}
