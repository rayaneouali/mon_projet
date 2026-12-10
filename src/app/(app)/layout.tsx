import { chargerContexte } from "@/lib/contexte";
import { FournisseurContexte } from "@/components/fournisseurs/FournisseurContexte";
import { FournisseurNotifications } from "@/components/fournisseurs/Notifications";
import { FournisseurEditeurTache } from "@/components/taches/EditeurTache";
import { BoutonNouvelleTache } from "@/components/taches/BoutonNouvelleTache";
import { EnTete } from "@/components/coquille/EnTete";
import { BarreMobile } from "@/components/coquille/BarreMobile";
import { Credit, CreditCoin, FiligraneRayn } from "@/components/marque/RaynStudio";

export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const contexte = await chargerContexte();

  return (
    <FournisseurContexte valeur={contexte}>
      <FournisseurNotifications>
        <FournisseurEditeurTache>
          <div className="relative isolate min-h-dvh">
            {/* « designed by RAYN STUDIO » en fond d'écran, derrière toute l'interface (tous les écrans). */}
            <FiligraneRayn className="-z-10" />
            {/* Grand écran : le même crédit, en petit, dans le coin en bas. */}
            <CreditCoin className="fixed bottom-6 right-10 -z-10 hidden lg:block" />
            <EnTete actionPrincipale={<BoutonNouvelleTache />} />
            <main className="mx-auto w-full max-w-[1280px] px-4 pb-36 pt-4 md:px-10 md:pb-16 md:pt-8">
              {children}
              {/* Téléphone et tablette : le crédit en pied de page (sur grand écran, celui du coin suffit). */}
              <footer className="mt-20 flex justify-center md:mt-28 lg:hidden">
                <Credit className="rayn-entree text-[0.9rem] text-cendre" />
              </footer>
            </main>
            <BarreMobile actionFlottante={<BoutonNouvelleTache flottant />} />
          </div>
        </FournisseurEditeurTache>
      </FournisseurNotifications>
    </FournisseurContexte>
  );
}
