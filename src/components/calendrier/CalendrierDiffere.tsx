"use client";

import dynamic from "next/dynamic";

/**
 * Le calendrier ne s'affiche que dans le navigateur : il dépend de la taille de
 * l'écran et de la dernière vue choisie (mémorisée sur l'appareil).
 */
export const CalendrierDiffere = dynamic(() => import("./Calendrier").then((m) => m.Calendrier), {
  ssr: false,
  loading: () => (
    <div aria-busy="true" aria-label="Chargement du calendrier">
      <div className="flex items-center justify-between gap-3">
        <div className="h-10 w-72 animate-pulse rounded-full bg-white/[0.04]" />
        <div className="hidden h-11 w-80 animate-pulse rounded-full bg-white/[0.04] md:block" />
      </div>
      <div className="mt-5 h-[560px] animate-pulse rounded-[24px] border border-white/[0.07] bg-white/[0.02]" />
    </div>
  ),
});
