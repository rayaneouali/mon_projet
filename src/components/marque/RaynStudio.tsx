import { useId } from "react";
import { clsx } from "clsx";

/**
 * RAYN STUDIO, le studio qui signe l'application : son monogramme, son logo
 * et le crédit « designed by RAYN STUDIO » posé dans l'interface.
 *  - <FiligraneRayn /> : en grand, en fond d'écran derrière l'interface ;
 *  - <Credit />        : la ligne « designed by RAYN STUDIO », immobile (menu du compte) ;
 *  - la version vivante, qui se dessine et réagit au pointeur, est <LogoVivant /> (bas des pages).
 * Les tailles sont en em : chaque crédit suit la taille de texte qu'on lui donne.
 */
export const STUDIO = "RAYN STUDIO";

/** Le tracé du monogramme (repère 48 × 48), partagé par le logo immobile et le logo vivant. */
export const TRACE_RAYN = {
  /** Le R : fût et panse, contre-forme en pixel carré (règle de remplissage evenodd). */
  r: "M9 7H20a10.5 10.5 0 0 1 0 21H16V41H9Z M16 14V21H23V14Z",
  /** La jambe, en rayon de lumière. */
  rayon: "M19 28H26.5L35 41H27.5Z",
  /** Le pixel ambre, en point final. */
  pixel: { x: 37, y: 37, cote: 4 },
} as const;

/** Le dégradé du rayon : du violet au vert de l'application. */
export const DEGRADE_RAYON = ["#a084ff", "#3ddcab"] as const;

/**
 * Le monogramme : un R géométrique (contre-forme en pixel carré), sa jambe en
 * rayon de lumière, du violet au vert de l'application, et un pixel ambre en
 * point final. Le R prend la couleur du texte (currentColor).
 */
export function SymboleRayn({ className }: { className?: string }) {
  // Un dégradé par logo : un logo masqué (display: none) ne doit pas priver les autres du leur.
  const id = "rayn" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={clsx("rayn-symbole shrink-0", className)}>
      <defs>
        <linearGradient id={`${id}-rayon`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={DEGRADE_RAYON[0]} />
          <stop offset="1" stopColor={DEGRADE_RAYON[1]} />
        </linearGradient>
      </defs>
      <path fill="currentColor" fillRule="evenodd" d={TRACE_RAYN.r} />
      <path className="rayn-rayon" fill={`url(#${id}-rayon)`} d={TRACE_RAYN.rayon} />
      <rect className="rayn-pixel" x={TRACE_RAYN.pixel.x} y={TRACE_RAYN.pixel.y} width={TRACE_RAYN.pixel.cote} height={TRACE_RAYN.pixel.cote} fill="#ffb829" />
    </svg>
  );
}

/** Le nom : « RAYN » affirmé, « STUDIO » léger et espacé. */
export function NomRayn({ className }: { className?: string }) {
  return (
    <span className={clsx("inline-flex items-baseline gap-[0.42em] whitespace-nowrap", className)}>
      <span className="font-[750] tracking-[0.06em]">RAYN</span>
      <span className="-mr-[0.34em] text-[0.8em] font-normal tracking-[0.34em] opacity-75">STUDIO</span>
    </span>
  );
}

/** Le logo complet : monogramme + nom. */
export function LogoRayn({ className }: { className?: string }) {
  return (
    <span className={clsx("rayn-logo inline-flex items-center gap-[0.45em] whitespace-nowrap", className)}>
      <SymboleRayn className="h-[1.4em] w-[1.4em]" />
      <NomRayn />
    </span>
  );
}

/** « designed by RAYN STUDIO » : la ligne de crédit, avec le logo. */
export function Credit({ className }: { className?: string }) {
  return (
    <p className={clsx("rayn-credit inline-flex select-none items-center gap-[0.65em] whitespace-nowrap leading-none", className)}>
      <span className="font-normal opacity-60">designed by</span>
      <LogoRayn />
    </p>
  );
}

/**
 * Le crédit en grand, comme un fond d'écran : le monogramme et, dessous,
 * « designed by RAYN STUDIO ». Fixé derrière toute l'interface, discret mais
 * visible : il transparaît entre les cartes et à travers les panneaux.
 */
export function FiligraneRayn({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={clsx("pointer-events-none fixed inset-0 select-none overflow-hidden", className)}>
      <div className="absolute left-1/2 top-[58%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[clamp(1rem,2.2vw,2rem)] text-white opacity-[0.075]">
        <SymboleRayn className="h-[clamp(9rem,19vw,17rem)] w-[clamp(9rem,19vw,17rem)]" />
        {/* Sous le grand écran, le slogan est déjà en pied de page : seul le monogramme reste en fond. */}
        <p className="hidden items-baseline gap-[0.6em] whitespace-nowrap text-[clamp(1.1rem,2.3vw,2.4rem)] leading-none lg:flex">
          <span className="font-normal opacity-70">designed by</span>
          <NomRayn />
        </p>
      </div>
    </div>
  );
}
