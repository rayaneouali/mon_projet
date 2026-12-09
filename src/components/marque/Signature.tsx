import { clsx } from "clsx";

/**
 * La signature de l'auteur de l'application, posée discrètement :
 *  - <Mention />   : « Designed by Rayane » en petit, en bas des pages ;
 *  - <Filigrane /> : la signature manuscrite, très pâle, en fond d'écran.
 * Purement décoratif : jamais cliquable, jamais devant le contenu.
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

export function Filigrane({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "pointer-events-none select-none font-signature leading-none text-white opacity-[0.03] [transform:rotate(-9deg)]",
        className,
      )}
    >
      {AUTEUR}
    </span>
  );
}
