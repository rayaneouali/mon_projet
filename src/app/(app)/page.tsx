import { chargerContexte } from "@/lib/contexte";
import { supabaseServeur } from "@/lib/supabase/serveur";
import { tachesAccueil } from "@/lib/domaine/requetes";
import { nomAffiche } from "@/lib/domaine/libelles";
import { TableauAccueil } from "@/components/accueil/TableauAccueil";
import { ChampParticules } from "@/components/decor/ChampParticules";

export default async function PageAccueil() {
  const ctx = await chargerContexte();
  // Les règles RLS filtrent : chacun ne reçoit que les tâches de son périmètre.
  const accueil = await tachesAccueil(await supabaseServeur());
  const prenom = nomAffiche(ctx.moi).split(" ")[0];

  return (
    <div className="relative isolate">
      {/* Décor : poids lourd interactif sur ordinateur, dérive discrète sur téléphone. */}
      <ChampParticules
        variante="camion"
        centre={{ x: 0.79, y: 0.42 }}
        rayon={0.205}
        densite={1.6}
        className="pointer-events-none absolute -top-28 left-1/2 -z-10 hidden h-[700px] w-screen -translate-x-1/2 [mask-image:linear-gradient(180deg,transparent_6%,#000_20%,#000_64%,transparent_86%)] md:block"
      />
      <ChampParticules
        variante="ambiant"
        densite={0.6}
        className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-[620px] w-screen -translate-x-1/2 opacity-70 [mask-image:linear-gradient(180deg,#000_40%,transparent)] md:hidden"
      />
      <TableauAccueil initial={accueil} prenom={prenom} />
    </div>
  );
}
