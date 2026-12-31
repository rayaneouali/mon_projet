import { describe, expect, it } from "vitest";
import { estOngletFinal, nomComplet, ongletsFinaux, ongletsPrincipaux, sousOnglets, teinteOnglet } from "./onglets";
import { ongletParDefaut, ongletsCreables, peutCreerDans } from "./regles";
import type { Contexte, Onglet } from "./types";

function onglet(id: string, nom: string, ordre: number, parent_id: string | null = null): Onglet {
  return { id, slug: id, nom, ordre, parent_id, entreprise_id: "e", cree_le: "", champs: ["vehicule", "client", "adresse"] };
}

// Ordre reçu de la base : « order by ordre, nom » (parents et enfants mélangés).
const lourd = onglet("poids-lourd", "Poids lourd", 1, "transport");
const rack = onglet("rack", "Rack", 1);
const leger = onglet("poids-leger", "Poids léger", 2, "transport");
const transport = onglet("transport", "Transport", 2);
const tp = onglet("tp", "TP", 3, "transport");
const commercial = onglet("commercial", "Commercial", 4);
const tous = [lourd, rack, leger, transport, tp, commercial];

function contexte(onglets: Onglet[], mesRoles: Contexte["mesRoles"], admin = false): Contexte {
  return { moi: { id: "moi", email: "", nom: null, est_admin: admin }, onglets, mesRoles, personnes: [], acces: [] };
}

describe("arbre des onglets", () => {
  it("la navigation ne montre que les onglets principaux, dans l'ordre", () => {
    expect(ongletsPrincipaux(tous).map((o) => o.nom)).toEqual(["Rack", "Transport", "Commercial"]);
  });

  it("Transport contient Poids lourd, Poids léger puis TP", () => {
    expect(sousOnglets(tous, "transport").map((o) => o.nom)).toEqual(["Poids lourd", "Poids léger", "TP"]);
  });

  it("les tâches se rangent dans Rack, Poids lourd, Poids léger, TP, Commercial (jamais dans Transport)", () => {
    expect(ongletsFinaux(tous).map((o) => o.nom)).toEqual(["Rack", "Poids lourd", "Poids léger", "TP", "Commercial"]);
    expect(estOngletFinal(tous, "transport")).toBe(false);
    expect(estOngletFinal(tous, "rack")).toBe(true);
  });

  it("un sous-onglet porte le nom de son parent", () => {
    expect(nomComplet(tous, lourd)).toBe("Transport · Poids lourd");
    expect(nomComplet(tous, tp)).toBe("Transport · TP");
    expect(nomComplet(tous, rack)).toBe("Rack");
    expect(nomComplet(tous, undefined)).toBe("");
  });

  it("un nouveau sous-onglet ajouté en base apparaît sans changer le code", () => {
    const frigo = onglet("frigo", "Frigorifique", 4, "transport");
    expect(ongletsFinaux([...tous, frigo]).map((o) => o.nom)).toEqual([
      "Rack", "Poids lourd", "Poids léger", "TP", "Frigorifique", "Commercial",
    ]);
  });
});

describe("teinteOnglet", () => {
  it("donne la même couleur à un onglet quelle que soit la liste de la personne", () => {
    const vueAdmin = teinteOnglet(tous, transport);
    const vueEmploye = teinteOnglet([lourd, transport], transport);
    expect(vueAdmin).toBe(vueEmploye);
    expect(teinteOnglet(tous, lourd)).toBe(teinteOnglet([lourd, transport], lourd));
  });

  it("donne des couleurs différentes aux onglets principaux et aux sous-onglets d'un même parent", () => {
    expect(teinteOnglet(tous, rack)).not.toBe(teinteOnglet(tous, transport));
    const teintes = [transport, lourd, leger, tp].map((o) => teinteOnglet(tous, o));
    expect(new Set(teintes).size).toBe(4);
  });

  it("reste une couleur valide pour un ordre nul, négatif ou très grand", () => {
    for (const ordre of [0, -3, 1000]) {
      expect(teinteOnglet(tous, onglet("x", "X", ordre))).toMatch(/^#[0-9a-f]{6}$/);
      expect(teinteOnglet(tous, onglet("y", "Y", ordre, "transport"))).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("ne renvoie rien sans onglet", () => {
    expect(teinteOnglet(tous, undefined)).toBeUndefined();
  });
});

describe("création de tâche et sous-onglets", () => {
  it("même l'admin ne crée pas de tâche directement dans Transport", () => {
    const ctx = contexte(tous, {}, true);
    expect(peutCreerDans(ctx, "transport")).toBe(false);
    expect(ongletsCreables(ctx).map((o) => o.nom)).toEqual(["Rack", "Poids lourd", "Poids léger", "TP", "Commercial"]);
  });

  it("sur la page Transport, propose le sous-onglet filtré, sinon le premier possible", () => {
    const ctx = contexte([lourd, leger, transport], { "poids-lourd": "responsable", "poids-leger": "responsable" });
    expect(ongletParDefaut(ctx, "transport", "poids-leger")).toBe("poids-leger");
    expect(ongletParDefaut(ctx, "transport", null)).toBe("poids-lourd");
    expect(ongletParDefaut(ctx, "transport", "inconnu")).toBe("poids-lourd");
  });

  it("un employé Poids léger crée par défaut dans Poids léger", () => {
    const ctx = contexte([leger, transport], { "poids-leger": "employe" });
    expect(ongletParDefaut(ctx, "transport", null)).toBe("poids-leger");
    expect(ongletsCreables(ctx).map((o) => o.id)).toEqual(["poids-leger"]);
  });

  it("hors d'une page d'onglet, pas d'onglet imposé", () => {
    expect(ongletParDefaut(contexte(tous, {}, true), null, null)).toBeNull();
    expect(ongletParDefaut(contexte(tous, {}, true), "rack", null)).toBe("rack");
  });
});
