import { chargerContexte } from "@/lib/contexte";
import { FournisseurContexte } from "@/components/fournisseurs/FournisseurContexte";
import { FournisseurNotifications } from "@/components/fournisseurs/Notifications";
import { FournisseurEditeurTache } from "@/components/taches/EditeurTache";
import { BoutonNouvelleTache } from "@/components/taches/BoutonNouvelleTache";
import { EnTete } from "@/components/coquille/EnTete";
import { BarreMobile } from "@/components/coquille/BarreMobile";

export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const contexte = await chargerContexte();

  return (
    <FournisseurContexte valeur={contexte}>
      <FournisseurNotifications>
        <FournisseurEditeurTache>
          <div className="relative min-h-dvh">
            <EnTete actionPrincipale={<BoutonNouvelleTache />} />
            <main className="mx-auto w-full max-w-[1280px] px-4 pb-36 pt-4 md:px-10 md:pb-24 md:pt-8">{children}</main>
            <BarreMobile actionFlottante={<BoutonNouvelleTache flottant />} />
          </div>
        </FournisseurEditeurTache>
      </FournisseurNotifications>
    </FournisseurContexte>
  );
}
