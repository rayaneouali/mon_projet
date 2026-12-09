import { clsx } from "clsx";

/**
 * La signature de l'auteur de l'application.
 *  - <Mention /> : « Designed by Rayane » en petit (menu du compte, pied de page sur grand écran) ;
 *  - la vraie signature manuscrite, animée et interactive, est <SignatureVivante />.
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
