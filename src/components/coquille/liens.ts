import type { Contexte } from "@/lib/domaine/types";
import { ongletsPrincipaux, teinteOnglet } from "@/lib/domaine/onglets";
import { peutVoirEquipe } from "@/lib/domaine/regles";

export type LienNavigation = {
  href: string;
  libelle: string;
  type: "accueil" | "onglet" | "admin";
  teinte?: string;
};

export function liensNavigation(ctx: Contexte): LienNavigation[] {
  return [
    { href: "/", libelle: "Accueil", type: "accueil" },
    // Seuls les onglets principaux : « Transport » regroupe Poids lourd, Poids léger et TP.
    ...ongletsPrincipaux(ctx.onglets).map((o) => ({
      href: `/onglet/${o.slug}`,
      libelle: o.nom,
      type: "onglet" as const,
      teinte: teinteOnglet(ctx.onglets, o),
    })),
    ...(peutVoirEquipe(ctx) ? [{ href: "/admin", libelle: "Équipe", type: "admin" as const }] : []),
  ];
}

export function estActif(chemin: string, href: string) {
  return href === "/" ? chemin === "/" : chemin === href || chemin.startsWith(`${href}/`);
}
