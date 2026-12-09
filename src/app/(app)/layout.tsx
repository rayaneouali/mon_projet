import { chargerContexte } from "@/lib/contexte";
import { FournisseurContexte } from "@/components/fournisseurs/FournisseurContexte";
import { FournisseurNotifications } from "@/components/fournisseurs/Notifications";
import { FournisseurEditeurTache } from "@/components/taches/EditeurTache";
import { BoutonNouvelleTache } from "@/components/taches/BoutonNouvelleTache";
import { EnTete } from "@/components/coquille/EnTete";
import { BarreMobile } from "@/components/coquille/BarreMobile";
import { Mention } from "@/components/marque/Signature";
import { SignatureVivante } from "@/components/marque/SignatureVivante";

export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const contexte = await chargerContexte();

  return (
    <FournisseurContexte valeur={contexte}>
      <FournisseurNotifications>
        <FournisseurEditeurTache>
          <div className="relative isolate min-h-dvh">
            {/* Grand écran : la signature s'écrit dans le coin, derrière tout le contenu, et s'allume sous le pointeur. */}
            <SignatureVivante
              mode="fond"
              encre={0.28}
              lumiere={0.9}
              delai={900}
              className="fixed bottom-5 right-8 -z-10 hidden w-[clamp(380px,34vw,620px)] lg:block"
            />
            <EnTete actionPrincipale={<BoutonNouvelleTache />} />
            <main className="mx-auto w-full max-w-[1280px] px-4 pb-36 pt-4 md:px-10 md:pb-16 md:pt-8">
              {children}
              <footer className="mt-20 flex justify-center md:mt-28">
                {/* Téléphone et tablette : la signature vivante ; grand écran : elle est déjà dans le fond. */}
                <SignatureVivante legende encre={0.65} className="w-[220px] lg:hidden" />
                <div className="hidden lg:block">
                  <Mention />
                </div>
              </footer>
            </main>
            <BarreMobile actionFlottante={<BoutonNouvelleTache flottant />} />
          </div>
        </FournisseurEditeurTache>
      </FournisseurNotifications>
    </FournisseurContexte>
  );
}
