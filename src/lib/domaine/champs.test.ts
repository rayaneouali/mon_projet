import { describe, expect, it } from "vitest";
import { champsDeLOnglet, detailsAEnregistrer, detailsDe, detailsRemplis, detailsVides } from "./champs";

const PL = { champs: ["immatriculation", "client", "adresse", "adresse_chargement", "adresse_livraison", "observations"] };
const VL = { champs: ["vehicule", "chauffeur", "code_tournee", "responsable_site", "observations"] };
const TP = { champs: ["immatriculation", "chauffeur", "client", "adresse", "adresse_chargement", "adresse_livraison", "observations"] };
const RACK = { champs: ["vehicule", "client", "adresse", "chef_equipe", "observations"] };

const tacheVide = {
  vehicule: null,
  client: null,
  adresse: null,
  chauffeur: null,
  code_tournee: null,
  chef_equipe: null,
  adresse_chargement: null,
  adresse_livraison: null,
  observations: null,
  lieu: null,
  commercial: null,
  responsable_site: null,
};

describe("champs propres à chaque onglet", () => {
  it("chaque onglet propose ses champs, dans l'ordre de la base", () => {
    expect(champsDeLOnglet(VL).map((c) => c.libelle)).toEqual(["Véhicule", "Nom du chauffeur", "Code tournée", "Responsable de site", "Observations"]);
    expect(champsDeLOnglet(RACK).map((c) => c.libelle)).toEqual(["Véhicule", "Client", "Adresse", "Chef d'équipe", "Observations"]);
    expect(champsDeLOnglet(TP).map((c) => c.libelle).slice(0, 3)).toEqual(["Véhicule (immatriculation)", "Nom du chauffeur", "Client"]);
    expect(champsDeLOnglet(PL).map((c) => c.libelle)).toEqual([
      "Véhicule (immatriculation)",
      "Client",
      "Adresse",
      "Adresse de chargement",
      "Adresse de livraison",
      "Observations",
    ]);
  });

  it("Commercial : client, lieu, nom du commercial, observations", () => {
    expect(champsDeLOnglet({ champs: ["client", "lieu", "commercial", "observations"] }).map((c) => c.libelle)).toEqual([
      "Client",
      "Lieu",
      "Nom du commercial",
      "Observations",
    ]);
  });

  it("l'immatriculation est rangée dans la colonne véhicule", () => {
    expect(champsDeLOnglet(PL)[0].colonne).toBe("vehicule");
  });

  it("onglet sans liste (ou avec des noms inconnus) : véhicule, client, adresse, observations", () => {
    expect(champsDeLOnglet({ champs: [] }).map((c) => c.colonne)).toEqual(["vehicule", "client", "adresse", "observations"]);
    expect(champsDeLOnglet({ champs: ["inconnu"] }).map((c) => c.colonne)).toEqual(["vehicule", "client", "adresse", "observations"]);
    expect(champsDeLOnglet(null).map((c) => c.colonne)).toEqual(["vehicule", "client", "adresse", "observations"]);
  });

  it("à l'enregistrement : champs de l'onglet nettoyés, les autres vidés", () => {
    const saisie = { ...detailsVides(), vehicule: "  Fourgon  ", chauffeur: "Nadia", client: "Ancien client", observations: "   " };
    expect(detailsAEnregistrer(champsDeLOnglet(VL), saisie)).toEqual({
      ...tacheVide,
      vehicule: "Fourgon",
      chauffeur: "Nadia",
      // client n'existe pas en Poids léger : vidé ; observations vides : rien.
    });
  });

  it("affichage : seulement les champs remplis de l'onglet, dans l'ordre", () => {
    const t = { ...tacheVide, adresse_livraison: "Lyon", vehicule: "FG-482-KL", chauffeur: "Invisible en PL" };
    expect(detailsRemplis(PL, t).map((d) => [d.champ.libelle, d.valeur])).toEqual([
      ["Véhicule (immatriculation)", "FG-482-KL"],
      ["Adresse de livraison", "Lyon"],
    ]);
  });

  it("le formulaire reprend les valeurs d'une tâche existante", () => {
    expect(detailsDe({ ...tacheVide, observations: "Note" }).observations).toBe("Note");
    expect(detailsDe(tacheVide).client).toBe("");
  });
});
