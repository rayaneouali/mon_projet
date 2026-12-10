import Link from "next/link";
import { clsx } from "clsx";
import { STUDIO } from "./RaynStudio";

/** Le nom de l'application, et son nom complet avec celui du studio qui l'a conçue. */
export const NOM_APPLI = "TEAMLINK";
export const NOM_COMPLET = `${NOM_APPLI} by ${STUDIO}`;

/** Le symbole : un « A » triangulaire, dégradé violet → vert, étincelle ambre. */
export function Symbole({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="symbole-degrade" x1="0.2" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#a084ff" />
          <stop offset="0.55" stopColor="#8052ff" />
          <stop offset="1" stopColor="#15846e" />
        </linearGradient>
      </defs>
      <path d="M32 6 L59 56 H42 L32 37 L22 56 H5 Z" fill="url(#symbole-degrade)" />
      <path d="M32 44 L37 53.5 H27 Z" fill="#ffb829" />
    </svg>
  );
}

export function Logo({ className, lien = true }: { className?: string; lien?: boolean }) {
  const contenu = (
    <span className={clsx("group inline-flex items-center gap-2.5", className)}>
      <Symbole className="size-7 transition-transform duration-500 ease-[var(--ease-ressort)] group-hover:rotate-[-8deg] group-hover:scale-110" />
      {/* « TEAM » affirmé, « LINK » léger : la même grammaire que RAYN STUDIO. */}
      <span className="text-[1rem] tracking-[0.12em] text-white">
        <span className="font-[750]">TEAM</span>
        <span className="font-light text-white/70">LINK</span>
      </span>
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
