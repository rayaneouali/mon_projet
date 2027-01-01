import { describe, expect, it } from "vitest";
import { accesManquants, assignablesDans, peutVoirEquipe, qualiteDans } from "./regles";
import type { Contexte, Onglet, Personne, Role } from "./types";

const onglet = (id: string, nom: string): Onglet => ({ id, slug: id, nom, ordre: 1, parent_id: null, entreprise_id: "e", cree_le: "", champs: [] });
const personne = (id: string, plus: Partial<Personne> = {}): Personne => ({ id, nom: id, email: `${id}@agenda.test`, est_admin: false, actif: true, ...plus });
const acces = (profil_id: string, onglet_id: string, role: Role) => ({ profil_id, onglet_id, role });

/** Deux admins, une responsable du Rack, un responsable de TP, des employés, un responsable désactivé. */
const personnes = [
  personne("admin2", { est_admin: true }),
  personne("emp-rack"),
  personne("emp-tp"),
  personne("moi", { est_admin: true }),
  personne("parti", { actif: false }),
  personne("resp-rack"),
  personne("resp-tp"),
];
const tousLesAcces = [
  acces("emp-rack", "rack", "employe"),
  acces("resp-rack", "rack", "responsable"),
  acces("parti", "rack", "responsable"),
  acces("emp-tp", "tp", "employe"),
  acces("resp-tp", "tp", "responsable"),
];

function contexte(admin: boolean, mesRoles: Contexte["mesRoles"] = {}): Contexte {
  return {
    moi: { id: "moi", email: "", nom: null, est_admin: admin },
    onglets: [onglet("rack", "Rack"), onglet("tp", "TP")],
    mesRoles,
    personnes: admin ? personnes : personnes.map((p) => (p.id === "moi" ? { ...p, est_admin: false } : p)),
    acces: admin ? tousLesAcces : [...tousLesAcces.filter((a) => a.onglet_id === "rack"), acces("moi", "rack", mesRoles.rack)],
  };
}
const ids = (l: Personne[]) => l.map((p) => p.id);

describe("à qui confier une tâche", () => {
  it("un admin : lui, l'onglet, les autres admins et les responsables d'ailleurs ; jamais un compte désactivé", () => {
    expect(ids(assignablesDans(contexte(true), "rack"))).toEqual(["moi", "emp-rack", "resp-rack", "admin2", "resp-tp"]);
  });

  it("un responsable : les membres de son onglet seulement", () => {
    expect(ids(assignablesDans(contexte(false, { rack: "responsable" }), "rack"))).toEqual(["moi", "emp-rack", "resp-rack"]);
  });

  it("un employé : lui-même seulement", () => {
    expect(ids(assignablesDans(contexte(false, { rack: "employe" }), "rack"))).toEqual(["moi"]);
  });

  it("un responsable d'ailleurs doit d'abord entrer dans l'onglet ; un admin ou un membre, jamais", () => {
    const ctx = contexte(true);
    expect(accesManquants(ctx, "resp-tp", ["rack", "tp"])).toEqual(["rack"]);
    expect(accesManquants(ctx, "admin2", ["rack", "tp"])).toEqual([]);
    expect(accesManquants(ctx, "emp-rack", ["rack"])).toEqual([]);
    expect(accesManquants(contexte(false, { rack: "responsable" }), "resp-tp", ["rack"])).toEqual([]);
  });

  it("dit qui est qui", () => {
    const ctx = contexte(true);
    const q = (id: string) => qualiteDans(ctx, personnes.find((p) => p.id === id)!, "rack");
    expect([q("admin2"), q("emp-rack"), q("resp-rack"), q("resp-tp")]).toEqual(["Admin", "Employé", "Responsable", "Responsable · TP"]);
  });
});

describe("espace Équipe", () => {
  it("visible par l'admin et les responsables, pas par un employé", () => {
    expect(peutVoirEquipe(contexte(true))).toBe(true);
    expect(peutVoirEquipe(contexte(false, { rack: "responsable" }))).toBe(true);
    expect(peutVoirEquipe(contexte(false, { rack: "employe" }))).toBe(false);
  });
});
