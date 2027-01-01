import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccesRefuse, exigerGestionEquipe, type GardeEquipe } from "@/lib/admin/garde";
import { chargerEquipe, chargerEquipeResponsable } from "@/lib/admin/equipe";
import { EspaceEquipe } from "@/components/admin/EspaceEquipe";
import { EspaceEquipeResponsable } from "@/components/admin/EspaceEquipeResponsable";

export const metadata: Metadata = { title: "Équipe" };

export default async function PageEquipe() {
  let garde: GardeEquipe;
  try {
    // Vérifie côté serveur que la personne est admin ou responsable, avant toute lecture.
    garde = await exigerGestionEquipe();
  } catch (e) {
    // Pour tout autre profil, cette page n'existe pas.
    if (e instanceof AccesRefuse) notFound();
    throw e;
  }
  // L'admin gère tout ; un responsable voit ses onglets et peut y ajouter quelqu'un.
  if (garde.estAdmin) return <EspaceEquipe equipe={await chargerEquipe()} />;
  return <EspaceEquipeResponsable equipe={await chargerEquipeResponsable(garde)} />;
}
