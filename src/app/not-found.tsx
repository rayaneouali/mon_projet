import Link from "next/link";
import { ChampParticules } from "@/components/decor/ChampParticules";

export default function PageIntrouvable() {
  return (
    <main className="relative isolate flex min-h-dvh items-center overflow-hidden px-6 md:px-10">
      <ChampParticules variante="ambiant" className="absolute inset-0 -z-10 h-full w-full" />
      <div className="mx-auto w-full max-w-[1280px]">
        <p className="etiquette text-safran">Erreur 404</p>
        <h1 className="mt-5 text-display titre-lumineux">Page introuvable.</h1>
        <p className="mt-6 max-w-md text-lg text-brume">Cette page n&apos;existe pas, ou vous n&apos;y avez pas accès.</p>
        <Link href="/" className="bouton-principal mt-10">
          Retour à l&apos;accueil
        </Link>
      </div>
    </main>
  );
}
