import { describe, expect, it } from "vitest";
import { detailsVides } from "./champs";
import { joursDistincts, planifierOccurrences, resumeOccurrences } from "./occurrences";

const RACK = { id: "rack", champs: ["vehicule", "client", "adresse", "chef_equipe"], assigneeId: "thomas" };
const PL = { id: "pl", champs: ["immatriculation", "client", "adresse", "adresse_chargement", "adresse_livraison", "observations"], assigneeId: null };

const base = {
  heureDebut: "08:00",
  titre: "Installation chez Durand",
  statut: "a_faire" as const,
  urgente: true,
  details: { ...detailsVides(), client: "Durand", chef_equipe: "Thomas", adresse_livraison: "Ivry", vehicule: "FG-482-KL" },
  groupeId: "g1",
};

describe("une tâche sur plusieurs jours et plusieurs secteurs", () => {
  it("jours distincts : le jour du formulaire d'abord, puis les autres dans l'ordre", () => {
    expect(joursDistincts("2026-12-21", ["2026-12-23", "2026-12-22", "2026-12-21", "", "2026-12-23"])).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
    ]);
  });

  it("une occurrence par jour et par secteur, heure de Paris, même durée", () => {
    const occ = planifierOccurrences({ ...base, dates: ["2026-12-21", "2026-12-23"], dureeMinutes: 90, onglets: [RACK, PL] })!;
    expect(occ).toHaveLength(4);
    expect(occ.map((o) => [o.onglet_id, o.debut, o.fin])).toEqual([
      ["rack", "2026-12-21T07:00:00.000Z", "2026-12-21T08:30:00.000Z"],
      ["rack", "2026-12-23T07:00:00.000Z", "2026-12-23T08:30:00.000Z"],
      ["pl", "2026-12-21T07:00:00.000Z", "2026-12-21T08:30:00.000Z"],
      ["pl", "2026-12-23T07:00:00.000Z", "2026-12-23T08:30:00.000Z"],
    ]);
    expect(new Set(occ.map((o) => o.groupe_id))).toEqual(new Set(["g1"]));
  });

  it("chaque occurrence garde les cases de son onglet et sa personne assignée", () => {
    const [rack, pl] = planifierOccurrences({ ...base, dates: ["2026-12-21"], dureeMinutes: null, onglets: [RACK, PL] })!;
    expect(rack).toMatchObject({ chef_equipe: "Thomas", adresse_livraison: null, vehicule: "FG-482-KL", assignee_id: "thomas", fin: null });
    expect(pl).toMatchObject({ chef_equipe: null, adresse_livraison: "Ivry", vehicule: "FG-482-KL", assignee_id: null });
  });

  it("un jour invalide : rien n'est créé", () => {
    expect(planifierOccurrences({ ...base, dates: ["2026-12-21", "pas-une-date"], dureeMinutes: null, onglets: [RACK] })).toBeNull();
  });

  it("texte d'explication", () => {
    expect(resumeOccurrences(3, 2)).toContain("3 jours dans 2 secteurs : 6 occurrences liées");
    expect(resumeOccurrences(2, 1)).toContain("2 jours : 2 occurrences");
    expect(resumeOccurrences(1, 3)).toContain("3 secteurs : 3 occurrences");
  });
});
