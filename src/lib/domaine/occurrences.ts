import { champsDeLOnglet, detailsAEnregistrer, type DetailsSaisis } from "./champs";
import { depuisChamps } from "./dates";
import type { Onglet, SaisieTache, Statut } from "./types";

/**
 * Une même tâche posée sur plusieurs jours et/ou plusieurs onglets.
 *
 * La base reçoit une « occurrence » par jour et par onglet, reliées par le même
 * groupe_id. Chaque occurrence a son statut et sa personne assignée, et suit les
 * règles d'accès de son onglet (voir la migration « tâches liées »).
 */

export type OngletOccurrence = Pick<Onglet, "id" | "champs"> & {
  /** Personne assignée dans cet onglet (null : personne). */
  assigneeId: string | null;
};

export type PlanOccurrences = {
  /** Jours (aaaa-mm-jj). Le premier est celui choisi dans le formulaire. */
  dates: string[];
  heureDebut: string;
  /** Durée de la tâche en minutes (null : pas d'heure de fin). */
  dureeMinutes: number | null;
  onglets: OngletOccurrence[];
  titre: string;
  statut: Statut;
  urgente: boolean;
  details: DetailsSaisis;
  /** Identifiant commun des occurrences (null s'il n'y a qu'une occurrence). */
  groupeId: string | null;
};

/** Jours distincts, le premier en tête puis les autres dans l'ordre chronologique. */
export function joursDistincts(premier: string, autres: string[]): string[] {
  const suite = [...new Set(autres.filter((d) => d && d !== premier))].sort();
  return [premier, ...suite];
}

/** Les occurrences à créer. null si un jour ou l'heure n'est pas valable. */
export function planifierOccurrences(p: PlanOccurrences): SaisieTache[] | null {
  const saisies: SaisieTache[] = [];
  for (const onglet of p.onglets) {
    const details = detailsAEnregistrer(champsDeLOnglet(onglet), p.details);
    for (const date of p.dates) {
      const debut = depuisChamps(date, p.heureDebut);
      if (!debut) return null;
      const fin = p.dureeMinutes === null ? null : new Date(new Date(debut).getTime() + p.dureeMinutes * 60_000).toISOString();
      saisies.push({
        onglet_id: onglet.id,
        titre: p.titre,
        debut,
        fin,
        ...details,
        statut: p.statut,
        urgente: p.urgente,
        assignee_id: onglet.assigneeId,
        groupe_id: p.groupeId,
      });
    }
  }
  return saisies;
}

/** « 3 jours » × « 2 secteurs » → texte d'explication du formulaire. */
export function resumeOccurrences(nbJours: number, nbOnglets: number): string {
  const jours = `${nbJours} jour${nbJours > 1 ? "s" : ""}`;
  const secteurs = `${nbOnglets} secteur${nbOnglets > 1 ? "s" : ""}`;
  const total = nbJours * nbOnglets;
  const ou = nbJours > 1 && nbOnglets > 1 ? `${jours} dans ${secteurs}` : nbJours > 1 ? jours : secteurs;
  return `Cette tâche sera créée sur ${ou} : ${total} occurrences liées, chacune avec son propre statut et sa propre personne assignée.`;
}
