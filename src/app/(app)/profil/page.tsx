import type { Metadata } from "next";
import { chargerContexte } from "@/lib/contexte";
import { supabaseServeur } from "@/lib/supabase/serveur";
import { ROLES } from "@/lib/domaine/libelles";
import { nomComplet, ongletsFinaux, teinteOnglet } from "@/lib/domaine/onglets";
import { FormulairesProfil } from "./FormulairesProfil";

export const metadata: Metadata = { title: "Mon profil" };

export default async function PageProfil() {
  const ctx = await chargerContexte();
  // Mon numéro pour les rappels SMS (lisible par moi et l'admin seulement : règles RLS).
  const { data: coordonnees } = await (await supabaseServeur())
    .from("coordonnees")
    .select("telephone, sms_actifs")
    .eq("profil_id", ctx.moi.id)
    .maybeSingle();

  return (
    <div className="grid gap-12 py-6 md:grid-cols-[1fr_1.1fr] md:gap-20 md:py-12">
      <div>
        <p className="etiquette text-safran animate-apparition">Mon profil</p>
        <h1 className="mt-5 text-titre-xl titre-lumineux animate-apparition [animation-delay:60ms]">
          Vous, en quelques lignes.
        </h1>
        <p className="mt-6 max-w-md text-lg leading-relaxed text-brume animate-apparition [animation-delay:120ms]">
          Votre nom apparaît sur les tâches que vous créez ou qui vous sont confiées. Vos accès sont gérés par l&apos;administrateur.
        </p>

        <div className="mt-10 space-y-3 animate-apparition [animation-delay:180ms]">
          <p className="etiquette text-cendre">Mes accès</p>
          {ctx.moi.est_admin ? (
            <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] px-4 py-3">
              <span>Tous les onglets</span>
              <span className="etiquette text-iris-vif">Administrateur</span>
            </div>
          ) : (
            ongletsFinaux(ctx.onglets).map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded-2xl border border-white/[0.07] px-4 py-3">
                <span className="flex items-center gap-3">
                  <span className="size-2 rounded-full" style={{ background: teinteOnglet(ctx.onglets, o) }} />
                  {nomComplet(ctx.onglets, o)}
                </span>
                <span className="etiquette text-brume">{ROLES[ctx.mesRoles[o.id]]}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <FormulairesProfil
        nomInitial={ctx.moi.nom ?? ""}
        email={ctx.moi.email}
        uid={ctx.moi.id}
        telephoneInitial={coordonnees?.telephone ?? null}
        smsActifsInitial={coordonnees?.sms_actifs ?? true}
      />
    </div>
  );
}
