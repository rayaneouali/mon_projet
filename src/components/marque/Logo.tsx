import Link from "next/link";
import { clsx } from "clsx";
import { CABINE, CADRE, COULEUR_TRAIT, DEGRADE, RAYON_ROUE, REMORQUE, ROUES, TRAIT } from "./marque-hyphen.mjs";
import { STUDIO } from "./RaynStudio";

/** Le nom de l'application, et son nom complet avec celui du studio qui l'a conçue. */
export const NOM_APPLI = "HYPHEN";
export const NOM_COMPLET = `${NOM_APPLI} by ${STUDIO}`;

/** Le symbole : un camion qui se lit aussi comme un H ; le trait d'union ambre relie la remorque à la cabine. */
export function Symbole({ className }: { className?: string }) {
  return (
    <svg viewBox={CADRE} className={className} aria-hidden="true">
      <defs>
        <linearGradient id="symbole-degrade" gradientUnits="userSpaceOnUse" x1="6" y1="10" x2="60" y2="54">
          {DEGRADE.map(([position, couleur]) => (
            <stop key={position} offset={position} stopColor={couleur} />
          ))}
        </linearGradient>
      </defs>
      <g fill="url(#symbole-degrade)" fillRule="evenodd">
        <path d={REMORQUE} />
        <path d={CABINE} />
        {ROUES.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r={RAYON_ROUE} />
        ))}
      </g>
      <rect {...TRAIT} fill={COULEUR_TRAIT} />
    </svg>
  );
}

export function Logo({ className, lien = true }: { className?: string; lien?: boolean }) {
  const contenu = (
    <span className={clsx("group inline-flex items-center gap-2.5", className)}>
      {/* Au survol, le camion avance. */}
      <Symbole className="h-[1.55rem] w-auto shrink-0 transition-transform duration-500 ease-[var(--ease-ressort)] group-hover:translate-x-1" />
      <span className="text-[1rem] font-[750] tracking-[0.12em] text-white">{NOM_APPLI}</span>
    </span>
  );
  return lien ? (
    <Link href="/" aria-label={`${NOM_APPLI} — accueil`} className="rounded-full">
      {contenu}
    </Link>
  ) : (
    contenu
  );
}
