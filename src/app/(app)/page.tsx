import { chargerContexte } from "@/lib/contexte";
import { nomAffiche } from "@/lib/domaine/libelles";

export default async function PageAccueil() {
  const ctx = await chargerContexte();
  return (
    <div className="py-10">
      <p className="etiquette text-safran">Accueil</p>
      <h1 className="mt-5 text-titre-xl titre-lumineux">Bonjour, {nomAffiche(ctx.moi).split(" ")[0]}.</h1>
    </div>
  );
}
