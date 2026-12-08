import { chargerContexte } from "@/lib/contexte";
import { FournisseurContexte } from "@/components/fournisseurs/FournisseurContexte";
import { FournisseurNotifications } from "@/components/fournisseurs/Notifications";
import { EnTete } from "@/components/coquille/EnTete";
import { BarreMobile } from "@/components/coquille/BarreMobile";

export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const contexte = await chargerContexte();

  return (
    <FournisseurContexte valeur={contexte}>
      <FournisseurNotifications>
        <div className="relative min-h-dvh">
          <EnTete />
          <main className="mx-auto w-full max-w-[1280px] px-4 pb-36 pt-4 md:px-10 md:pb-24 md:pt-8">{children}</main>
          <BarreMobile />
        </div>
      </FournisseurNotifications>
    </FournisseurContexte>
  );
}
