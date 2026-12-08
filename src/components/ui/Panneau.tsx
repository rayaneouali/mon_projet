"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { X } from "lucide-react";

type ApiPanneau = {
  /** Ferme le panneau (avec confirmation si des modifications ne sont pas enregistrées, sauf `forcer`). */
  fermer: (forcer?: boolean) => void;
  /** Indique s'il y a des modifications non enregistrées. */
  marquerSale: (sale: boolean) => void;
};

/**
 * Panneau modal (<dialog> natif) : feuille qui monte du bas sur téléphone,
 * tiroir à droite sur ordinateur. Échap, clic sur le fond et « Fermer » le ferment.
 */
export function Panneau({
  fermer,
  focusPanneau = false,
  children,
}: {
  fermer: () => void;
  /** Donne le focus au panneau lui-même plutôt qu'au premier bouton (pas d'anneau sur « Fermer »). */
  focusPanneau?: boolean;
  children: (api: ApiPanneau) => React.ReactNode;
}) {
  const refDialogue = useRef<HTMLDialogElement>(null);
  const [sale, setSale] = useState(false);
  const [fermeture, setFermeture] = useState(false);

  useEffect(() => {
    const d = refDialogue.current;
    if (d && !d.open) {
      d.showModal();
      if (focusPanneau) d.focus();
    }
    document.documentElement.classList.add("overflow-hidden");
    return () => document.documentElement.classList.remove("overflow-hidden");
  }, [focusPanneau]);

  const demanderFermeture = useCallback(
    (forcer = false) => {
      if (!forcer && sale && !window.confirm("Abandonner les modifications non enregistrées ?")) return;
      setFermeture(true);
      window.setTimeout(fermer, 220);
    },
    [fermer, sale],
  );

  return (
    <dialog
      ref={refDialogue}
      tabIndex={-1}
      aria-labelledby="titre-panneau"
      onCancel={(e) => {
        e.preventDefault();
        demanderFermeture();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) demanderFermeture();
      }}
      className={clsx(
        "panneau-tache fixed m-0 flex max-h-none max-w-none flex-col overflow-hidden border-white/10 bg-nuit-1 p-0 text-white shadow-[0_0_120px_-20px_rgb(128_82_255/0.35)] outline-none",
        "inset-x-0 bottom-0 top-auto h-[min(94dvh,920px)] w-full rounded-t-[28px] border-t",
        "md:inset-y-0 md:left-auto md:right-0 md:h-dvh md:w-[min(600px,100vw)] md:rounded-none md:rounded-l-[28px] md:border-l md:border-t-0",
        fermeture ? "panneau-sortie" : "panneau-entree",
      )}
    >
      {children({ fermer: demanderFermeture, marquerSale: setSale })}
    </dialog>
  );
}

export function EnTetePanneau({
  surtitre,
  teinte,
  fermer,
  children,
}: {
  surtitre: string;
  teinte?: string;
  fermer: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="relative flex items-center justify-between gap-3 px-5 pb-2 pt-4 md:px-8 md:pt-7">
      <div aria-hidden="true" className="absolute inset-x-0 top-2 mx-auto h-1 w-10 rounded-full bg-white/15 md:hidden" />
      <div className="flex min-w-0 items-center gap-2.5">
        {teinte && <span className="size-2 shrink-0 rounded-full" style={{ background: teinte }} />}
        <span id="titre-panneau" className="etiquette truncate text-cendre">
          {surtitre}
        </span>
        {children}
      </div>
      <button type="button" onClick={fermer} aria-label="Fermer" className="rounded-full p-2.5 text-cendre transition hover:bg-white/5 hover:text-white">
        <X className="size-5" />
      </button>
    </div>
  );
}
