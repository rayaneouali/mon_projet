import { chargerContexte } from "@/lib/contexte";
import { FournisseurContexte } from "@/components/fournisseurs/FournisseurContexte";
import { FournisseurNotifications } from "@/components/fournisseurs/Notifications";
import { FournisseurEditeurTache } from "@/components/taches/EditeurTache";
import { BoutonNouvelleTache } from "@/components/taches/BoutonNouvelleTache";
import { EnTete } from "@/components/coquille/EnTete";
import { BarreMobile } from "@/components/coquille/BarreMobile";
import { Filigrane, Mention } from "@/components/marque/Signature";

export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const contexte = await chargerContexte();

  return (
    <FournisseurContexte valeur={contexte}>
      <FournisseurNotifications>
        <FournisseurEditeurTache>
          <div className="relative isolate min-h-dvh">
            {/* Signature en filigrane dans le coin, derrière tout le contenu (grand écran uniquement). */}
            <Filigrane className="fixed bottom-6 right-10 -z-10 hidden text-[8.5rem] lg:block" />
            <EnTete actionPrincipale={<BoutonNouvelleTache />} />
            <main className="mx-auto w-full max-w-[1280px] px-4 pb-36 pt-4 md:px-10 md:pb-16 md:pt-8">
              {children}
              <footer className="mt-20 flex justify-center md:mt-28">
                <Mention />
              </footer>
            </main>
            <BarreMobile actionFlottante={<BoutonNouvelleTache flottant />} />
          </div>
        </FournisseurEditeurTache>
      </FournisseurNotifications>
    </FournisseurContexte>
  );
}
