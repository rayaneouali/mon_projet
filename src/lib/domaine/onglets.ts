import type { Onglet } from "./types";

/**
 * Onglets et sous-onglets.
 *
 * Un onglet « principal » (parent_id vide) peut contenir des sous-onglets
 * (un seul niveau). Les tâches et les accès vivent toujours dans un onglet
 * « final » : un sous-onglet, ou un onglet principal sans sous-onglet.
 * La base l'impose ; ces fonctions servent seulement à l'affichage.
 *
 * Les listes reçues sont déjà filtrées par les règles RLS : chacun ne voit que
 * les sous-onglets auxquels il a accès (et leur onglet parent).
 */
export type NoeudOnglet = Pick<Onglet, "id" | "slug" | "nom" | "ordre" | "parent_id">;

/** Les onglets de premier niveau (ceux de la navigation), dans l'ordre reçu. */
export function ongletsPrincipaux<T extends NoeudOnglet>(onglets: T[]): T[] {
  return onglets.filter((o) => o.parent_id === null);
}

/** Les sous-onglets (visibles) d'un onglet, dans l'ordre reçu. */
export function sousOnglets<T extends NoeudOnglet>(onglets: T[], parentId: string): T[] {
  return onglets.filter((o) => o.parent_id === parentId);
}

export function ongletParent<T extends NoeudOnglet>(onglets: T[], onglet: NoeudOnglet): T | undefined {
  return onglet.parent_id ? onglets.find((o) => o.id === onglet.parent_id) : undefined;
}

/** Vrai si l'onglet ne contient aucun sous-onglet : c'est là que vivent tâches et accès. */
export function estOngletFinal(onglets: NoeudOnglet[], id: string) {
  return !onglets.some((o) => o.parent_id === id);
}

/**
 * Les onglets qui portent des tâches, dans l'ordre d'affichage :
 * Rack, Poids lourd, Poids léger, TP, Commercial (chaque parent est remplacé par ses sous-onglets).
 */
export function ongletsFinaux<T extends NoeudOnglet>(onglets: T[]): T[] {
  return ongletsPrincipaux(onglets).flatMap((p) => {
    const enfants = sousOnglets(onglets, p.id);
    return enfants.length > 0 ? enfants : [p];
  });
}

/** « Transport · Poids lourd » pour un sous-onglet, « Rack » pour un onglet principal. */
export function nomComplet(onglets: NoeudOnglet[], onglet: NoeudOnglet | null | undefined) {
  if (!onglet) return "";
  const parent = ongletParent(onglets, onglet);
  return parent ? `${parent.nom} · ${onglet.nom}` : onglet.nom;
}

/**
 * Couleur d'identité de chaque onglet, pour les repères visuels.
 * Volontairement différente du violet (encadrement), de l'ambre (employé) et du
 * corail (urgent), pour ne jamais se confondre avec le code couleur des tâches.
 */
const TEINTES_ONGLETS = ["#3ddcab", "#5aa9ff", "#ff5fd2", "#ff8a4c", "#c4b1ff", "#e8e26a"];

/** Nuances des sous-onglets : > 0 éclaircit, < 0 assombrit la couleur du parent. */
const NUANCES_SOUS_ONGLETS = [0.5, -0.32, 0.78, -0.55, 0.25];

function nuancer(hex: string, facteur: number) {
  const cible = facteur > 0 ? 255 : 0;
  const f = Math.abs(facteur);
  const canaux = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${canaux.map((c) => Math.round(c + (cible - c) * f).toString(16).padStart(2, "0")).join("")}`;
}

function rang(ordre: number, n: number) {
  return (((ordre - 1) % n) + n) % n;
}

/**
 * La couleur dépend de l'ordre FIXE de l'onglet (colonne « ordre » en base), pas
 * de sa position dans la liste de la personne : Transport a donc la même couleur
 * pour l'admin (qui voit tous les onglets) et pour un employé (qui n'en voit qu'un).
 * Un sous-onglet prend une nuance de la couleur de son parent (selon son ordre).
 */
export function teinteOnglet(onglets: NoeudOnglet[], onglet: NoeudOnglet | null | undefined): string | undefined {
  if (!onglet) return undefined;
  const parent = ongletParent(onglets, onglet);
  if (!parent) return TEINTES_ONGLETS[rang(onglet.ordre, TEINTES_ONGLETS.length)];
  const base = TEINTES_ONGLETS[rang(parent.ordre, TEINTES_ONGLETS.length)];
  return nuancer(base, NUANCES_SOUS_ONGLETS[rang(onglet.ordre, NUANCES_SOUS_ONGLETS.length)]);
}
