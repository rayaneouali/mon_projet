import type { Origine, Role, Statut } from "./types";

export const STATUTS: { valeur: Statut; libelle: string; court: string; couleur: string }[] = [
  { valeur: "a_faire", libelle: "À faire", court: "À faire", couleur: "#bdbdbd" },
  { valeur: "en_cours", libelle: "En cours", court: "En cours", couleur: "var(--color-azur)" },
  { valeur: "terminee", libelle: "Terminée", court: "Terminée", couleur: "var(--color-menthe)" },
  { valeur: "annulee", libelle: "Annulée", court: "Annulée", couleur: "#6b6b73" },
];

export function libelleStatut(statut: Statut) {
  return STATUTS.find((s) => s.valeur === statut)?.libelle ?? statut;
}

export function couleurStatut(statut: Statut) {
  return STATUTS.find((s) => s.valeur === statut)?.couleur ?? "#bdbdbd";
}

export const ORIGINES: Record<Origine, { libelle: string; legende: string; couleur: string; hex: string }> = {
  encadrement: {
    libelle: "Encadrement",
    legende: "Ajoutée par l'admin ou un responsable",
    couleur: "var(--color-iris)",
    hex: "#8052ff",
  },
  employe: {
    libelle: "Employé",
    legende: "Ajoutée par un employé",
    couleur: "var(--color-safran)",
    hex: "#ffb829",
  },
};

export const ROLES: Record<Role, string> = {
  employe: "Employé",
  responsable: "Responsable",
};

export function nomAffiche(p: { nom: string | null; email: string } | null | undefined) {
  if (!p) return "—";
  return p.nom?.trim() || p.email.split("@")[0];
}

export function initiales(p: { nom: string | null; email: string } | null | undefined) {
  const n = nomAffiche(p);
  const morceaux = n.split(/[\s.\-_]+/).filter(Boolean);
  const lettres = morceaux.length >= 2 ? morceaux[0][0] + morceaux[1][0] : n.slice(0, 2);
  return lettres.toUpperCase();
}
