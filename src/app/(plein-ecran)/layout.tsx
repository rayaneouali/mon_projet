import { ChampParticules } from "@/components/decor/ChampParticules";
import { Logo } from "@/components/marque/Logo";
import { SignatureVivante } from "@/components/marque/SignatureVivante";

/** Mise en page plein écran des pages hors application (connexion, mot de passe…). */
export default function LayoutPleinEcran({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-vide">
      <ChampParticules
        className="absolute inset-0 -z-10 h-full w-full"
        centre={{ x: 0.74, y: 0.45 }}
        rayon={0.27}
        centreMobile={{ x: 0.62, y: 0.17 }}
        rayonMobile={0.3}
      />
      {/* Voile pour garder le texte lisible par-dessus les particules */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_0%,rgb(0_0_0/0.55)_26%,#000_44%)] md:bg-[linear-gradient(90deg,#000_0%,rgb(0_0_0/0.9)_38%,transparent_62%)]" />

      <header className="mx-auto flex max-w-[1280px] items-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] md:px-10">
        <Logo />
      </header>

      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] max-w-[1280px] items-end px-6 pb-10 pt-[20vh] md:items-center md:px-10 md:pt-10">
        <div className="w-full max-w-[600px]">
          {children}
          {/* Téléphone : sous le formulaire. */}
          <div className="mt-12 flex justify-center md:hidden">
            <SignatureVivante legende encre={0.7} delai={500} className="w-[230px]" />
          </div>
        </div>
      </main>

      {/* Grand écran : la signature s'écrit dans le coin, sous la planète de particules. */}
      <div className="absolute bottom-6 right-8 hidden md:block">
        <SignatureVivante legende encre={0.7} delai={1500} className="w-[clamp(280px,27vw,430px)]" />
      </div>
    </div>
  );
}
