import type { Onglet, TacheLigne } from "./types";

/**
 * Champs d'une tâche propres à chaque onglet (en plus du titre, des heures, du
 * statut, de l'urgence et de la personne assignée).
 *
 * La liste de chaque onglet est rangée en base (`onglets.champs`, dans l'ordre
 * d'affichage) : Rack, Poids léger, Poids lourd et TP ont chacun la leur.
 * Ici, seulement la façon de présenter chaque champ.
 */

/** Colonnes de la table `taches` qui contiennent ces champs. */
export const COLONNES_DETAILS = [
  "vehicule",
  "client",
  "adresse",
  "chauffeur",
  "code_tournee",
  "chef_equipe",
  "adresse_chargement",
  "adresse_livraison",
  "observations",
  "lieu",
  "commercial",
  "responsable_site",
] as const;

export type ColonneDetail = (typeof COLONNES_DETAILS)[number];

/** Nature d'un champ : une ligne de texte, une adresse (avec lien itinéraire) ou un grand texte. */
export type NatureChamp = "texte" | "adresse" | "long";

export type DefinitionChamp = {
  colonne: ColonneDetail;
  libelle: string;
  exemple: string;
  nature: NatureChamp;
  /** Nom de l'icône (voir IconeChamp). */
  icone: "vehicule" | "personne" | "adresse" | "chargement" | "livraison" | "code" | "equipe" | "note" | "commercial";
  longueurMax: number;
};

export const CHAMPS = {
  vehicule: { colonne: "vehicule", libelle: "Véhicule", exemple: "Fourgon 20 m³", nature: "texte", icone: "vehicule", longueurMax: 120 },
  immatriculation: {
    colonne: "vehicule",
    libelle: "Véhicule (immatriculation)",
    exemple: "AB-123-CD",
    nature: "texte",
    icone: "vehicule",
    longueurMax: 120,
  },
  client: { colonne: "client", libelle: "Client", exemple: "Nom du client", nature: "texte", icone: "personne", longueurMax: 160 },
  adresse: { colonne: "adresse", libelle: "Adresse", exemple: "Adresse du client ou du chantier", nature: "adresse", icone: "adresse", longueurMax: 300 },
  chauffeur: { colonne: "chauffeur", libelle: "Nom du chauffeur", exemple: "Prénom Nom", nature: "texte", icone: "personne", longueurMax: 120 },
  code_tournee: { colonne: "code_tournee", libelle: "Code tournée", exemple: "Ex. VL-RUN-01", nature: "texte", icone: "code", longueurMax: 60 },
  chef_equipe: { colonne: "chef_equipe", libelle: "Chef d'équipe", exemple: "Prénom Nom", nature: "texte", icone: "equipe", longueurMax: 120 },
  adresse_chargement: {
    colonne: "adresse_chargement",
    libelle: "Adresse de chargement",
    exemple: "Où charger",
    nature: "adresse",
    icone: "chargement",
    longueurMax: 300,
  },
  adresse_livraison: {
    colonne: "adresse_livraison",
    libelle: "Adresse de livraison",
    exemple: "Où livrer",
    nature: "adresse",
    icone: "livraison",
    longueurMax: 300,
  },
  lieu: { colonne: "lieu", libelle: "Lieu", exemple: "Lieu du rendez-vous", nature: "adresse", icone: "adresse", longueurMax: 300 },
  commercial: { colonne: "commercial", libelle: "Nom du commercial", exemple: "Prénom Nom", nature: "texte", icone: "commercial", longueurMax: 120 },
  responsable_site: {
    colonne: "responsable_site",
    libelle: "Responsable de site",
    exemple: "Prénom Nom",
    nature: "texte",
    icone: "equipe",
    longueurMax: 120,
  },
  observations: {
    colonne: "observations",
    libelle: "Observations",
    exemple: "Consignes, accès, contacts, remarques…",
    nature: "long",
    icone: "note",
    longueurMax: 4000,
  },
} as const satisfies Record<string, DefinitionChamp>;

export type CleChamp = keyof typeof CHAMPS;

/** Champs par défaut d'un onglet dont la liste serait vide ou inconnue. */
export const CHAMPS_PAR_DEFAUT: CleChamp[] = ["vehicule", "client", "adresse", "observations"];

function estCleChamp(c: string): c is CleChamp {
  return c in CHAMPS;
}

/** Les champs à remplir pour une tâche de cet onglet, dans l'ordre d'affichage. */
export function champsDeLOnglet(onglet: Pick<Onglet, "champs"> | null | undefined): DefinitionChamp[] {
  const cles = (onglet?.champs ?? []).filter(estCleChamp);
  return (cles.length ? cles : CHAMPS_PAR_DEFAUT).map((c) => CHAMPS[c]);
}

/** Valeurs de tous les champs, en texte (pour le formulaire). */
export type DetailsSaisis = Record<ColonneDetail, string>;

export function detailsVides(): DetailsSaisis {
  return Object.fromEntries(COLONNES_DETAILS.map((c) => [c, ""])) as DetailsSaisis;
}

export function detailsDe(t: Pick<TacheLigne, ColonneDetail>): DetailsSaisis {
  return Object.fromEntries(COLONNES_DETAILS.map((c) => [c, t[c] ?? ""])) as DetailsSaisis;
}

/**
 * Ce qui part en base à l'enregistrement : les champs de l'onglet, nettoyés
 * (vide = rien) ; les champs qui n'appartiennent pas à l'onglet sont vidés,
 * pour qu'aucune ancienne valeur invisible ne reste attachée à la tâche.
 */
export function detailsAEnregistrer(champs: DefinitionChamp[], valeurs: DetailsSaisis): Record<ColonneDetail, string | null> {
  const garder = new Set(champs.map((c) => c.colonne));
  return Object.fromEntries(
    COLONNES_DETAILS.map((c) => {
      const v = valeurs[c].trim();
      return [c, garder.has(c) && v ? v : null];
    }),
  ) as Record<ColonneDetail, string | null>;
}

/** Les champs remplis d'une tâche, pour l'affichage (cartes, calendrier, fiche). */
export function detailsRemplis(onglet: Pick<Onglet, "champs"> | null | undefined, t: Pick<TacheLigne, ColonneDetail>) {
  return champsDeLOnglet(onglet)
    .map((champ) => ({ champ, valeur: t[champ.colonne]?.trim() ?? "" }))
    .filter((d) => d.valeur);
}
