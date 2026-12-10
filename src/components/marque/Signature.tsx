import { clsx } from "clsx";

/**
 * La signature de l'auteur de l'application.
 *  - <FiligraneFond /> : « Designed by Rayane » en grand, en fond d'écran derrière l'interface ;
 *  - <MentionFond /> : « Designed by Rayane » léger, dans le coin en bas des pages (grand écran) ;
 *  - <Mention />     : la même mention, en petit, dans le menu du compte ;
 *  - la signature manuscrite animée est <SignatureVivante /> (connexion, pied de page sur téléphone).
 */
export const AUTEUR = "Rayane";

export function Mention({ className }: { className?: string }) {
  return (
    <p
      className={clsx(
        "inline-flex select-none items-baseline gap-2 text-[0.6rem] font-medium uppercase tracking-[0.28em] text-[#45454c] transition-colors duration-700 hover:text-cendre",
        className,
      )}
    >
      Designed by
      <span className="font-signature text-[1.65rem] normal-case leading-none tracking-normal text-[#5f5f66]">{AUTEUR}</span>
    </p>
  );
}

/** « Designed by Rayane » posé dans le fond : derrière le contenu, discret, jamais cliquable. */
export function MentionFond({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={clsx("pointer-events-none select-none", className)}>
      <p className="flex items-baseline gap-3 text-[0.62rem] font-medium uppercase tracking-[0.32em] text-white/[0.17]">
        Designed by
        <span className="font-signature text-[2.5rem] normal-case leading-none tracking-normal text-white/[0.22]">{AUTEUR}</span>
      </p>
    </div>
  );
}

/**
 * « Designed by Rayane » en grand, comme un fond d'écran : fixé derrière toute
 * l'interface, discret mais visible. Il transparaît entre les cartes et à
 * travers les panneaux translucides, sans jamais gêner la lecture ni les clics.
 */
export function FiligraneFond({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={clsx("pointer-events-none fixed inset-0 select-none overflow-hidden", className)}>
      <div className="absolute left-1/2 top-[60%] flex w-max -translate-x-1/2 -translate-y-1/2 -rotate-[7deg] flex-col items-center">
        <span className="pl-[0.7em] text-[clamp(0.7rem,1vw,1rem)] font-medium uppercase tracking-[0.7em] text-white/[0.09]">Designed by</span>
        <span className="font-signature text-[clamp(8rem,20vw,20rem)] leading-[0.95] text-white/[0.07]">{AUTEUR}</span>
      </div>
    </div>
  );
}
