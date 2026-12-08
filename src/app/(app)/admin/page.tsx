import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccesRefuse } from "@/lib/admin/garde";
import { chargerEquipe, type Equipe } from "@/lib/admin/equipe";
import { EspaceEquipe } from "@/components/admin/EspaceEquipe";

export const metadata: Metadata = { title: "Équipe" };

export default async function PageAdmin() {
  let equipe: Equipe;
  try {
    // Vérifie côté serveur que la personne est l'admin, avant toute lecture.
    equipe = await chargerEquipe();
  } catch (e) {
    // Pour tout autre profil, cette page n'existe pas.
    if (e instanceof AccesRefuse) notFound();
    throw e;
  }
  return <EspaceEquipe equipe={equipe} />;
}
