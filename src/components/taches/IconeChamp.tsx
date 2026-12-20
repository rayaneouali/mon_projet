import { BriefcaseBusiness, Car, Hash, HardHat, MapPin, NotebookPen, PackageCheck, PackagePlus, UserRound } from "lucide-react";
import type { DefinitionChamp } from "@/lib/domaine/champs";

/** L'icône d'un champ de tâche (véhicule, client, adresse, chargement…). */
export function IconeChamp({ nom, className = "size-4" }: { nom: DefinitionChamp["icone"]; className?: string }) {
  const Icone = {
    vehicule: Car,
    personne: UserRound,
    adresse: MapPin,
    chargement: PackagePlus,
    livraison: PackageCheck,
    code: Hash,
    equipe: HardHat,
    note: NotebookPen,
    commercial: BriefcaseBusiness,
  }[nom];
  return <Icone className={className} aria-hidden="true" />;
}
