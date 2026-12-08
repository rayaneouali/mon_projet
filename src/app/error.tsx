"use client";

import { RotateCcw } from "lucide-react";

export default function Erreur({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-[70dvh] items-center px-6 md:px-10">
      <div className="mx-auto w-full max-w-[1280px]">
        <p className="etiquette text-corail">Oups</p>
        <h1 className="mt-5 text-titre-xl titre-lumineux">Quelque chose s&apos;est mal passé.</h1>
        <p className="mt-6 max-w-md text-lg text-brume">
          Vérifiez votre connexion internet puis réessayez. Si le problème continue, prévenez l&apos;administrateur.
        </p>
        <button onClick={reset} className="bouton-principal mt-10">
          <RotateCcw className="size-4" /> Réessayer
        </button>
      </div>
    </main>
  );
}
