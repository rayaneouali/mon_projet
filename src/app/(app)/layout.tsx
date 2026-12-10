import { chargerContexte } from "@/lib/contexte";
import { FournisseurContexte } from "@/components/fournisseurs/FournisseurContexte";
import { FournisseurNotifications } from "@/components/fournisseurs/Notifications";
import { FournisseurEditeurTache } from "@/components/taches/EditeurTache";
import { BoutonNouvelleTache } from "@/components/taches/BoutonNouvelleTache";
import { EnTete } from "@/components/coquille/EnTete";
import { BarreMobile } from "@/components/coquille/BarreMobile";
import { FiligraneFond, MentionFond } from "@/components/marque/Signature";
import { SignatureVivante } from "@/components/marque/SignatureVivante";

export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const contexte = await chargerContexte();

  return (
    <FournisseurContexte valeur={contexte}>
      <FournisseurNotifications>
        <FournisseurEditeurTache>
          <div className="relative isolate min-h-dvh">
            {/* « Designed by Rayane » en fond d'écran, derrière toute l'interface (tous les écrans). */}
            <FiligraneFond className="-z-10" />
            {/* Grand écran : la même mention, en petit, dans le coin en bas. */}
            <MentionFond className="fixed bottom-6 right-10 -z-10 hidden lg:block" />
            <EnTete actionPrincipale={<BoutonNouvelleTache />} />
            <main className="mx-auto w-full max-w-[1280px] px-4 pb-36 pt-4 md:px-10 md:pb-16 md:pt-8">
              {children}
              {/* Téléphone et tablette : la signature animée en pied de page (sur grand écran, la mention du fond suffit). */}
              <footer className="mt-20 flex justify-center md:mt-28 lg:hidden">
                <SignatureVivante legende encre={0.65} className="w-[220px]" />
              </footer>
            </main>
            <BarreMobile actionFlottante={<BoutonNouvelleTache flottant />} />
          </div>
        </FournisseurEditeurTache>
      </FournisseurNotifications>
    </FournisseurContexte>
  );
}
