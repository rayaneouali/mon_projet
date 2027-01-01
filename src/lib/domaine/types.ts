import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];
type Enums = Database["public"]["Enums"];

export type Role = Enums["role_onglet"];
export type Statut = Enums["statut_tache"];
export type Origine = Enums["origine_tache"];

export type Onglet = Tables["onglets"]["Row"];
export type Profil = Tables["profils"]["Row"];
export type Acces = Tables["acces_onglets"]["Row"];
export type TacheLigne = Tables["taches"]["Row"];

/** Une personne telle qu'affichée (nom ou, à défaut, email). */
export type PersonneResume = Pick<Profil, "id" | "nom" | "email">;

/** Une personne à qui on peut assigner : on sait aussi si elle est admin et si son compte est actif. */
export type Personne = PersonneResume & Pick<Profil, "est_admin" | "actif">;

/** Une tâche avec son onglet, son assigné et son créateur. */
export type Tache = TacheLigne & {
  /** Avec sa liste de champs (voir champs.ts). */
  onglet: Pick<Onglet, "id" | "nom" | "slug" | "champs"> | null;
  assignee: PersonneResume | null;
  createur: PersonneResume | null;
};

/** Tout ce que l'interface doit savoir sur la personne connectée. */
export type Contexte = {
  moi: Pick<Profil, "id" | "email" | "nom" | "est_admin">;
  /** Onglets visibles, dans l'ordre d'affichage. */
  onglets: Onglet[];
  /** Mon rôle dans chaque onglet (id d'onglet → rôle). Vide pour l'admin. */
  mesRoles: Record<string, Role>;
  /** Les personnes que je peux voir (pour afficher les noms et assigner). */
  personnes: Personne[];
  /** Les accès que je peux voir (pour savoir qui est membre de quel onglet). */
  acces: Pick<Acces, "profil_id" | "onglet_id" | "role">[];
};

/** Champs saisis dans le formulaire d'une tâche. */
export type SaisieTache = {
  onglet_id: string;
  titre: string;
  debut: string; // ISO
  fin: string | null; // ISO
  vehicule: string | null;
  client: string | null;
  adresse: string | null;
  chauffeur: string | null;
  code_tournee: string | null;
  chef_equipe: string | null;
  adresse_chargement: string | null;
  adresse_livraison: string | null;
  observations: string | null;
  lieu: string | null;
  commercial: string | null;
  responsable_site: string | null;
  /** Occurrences d'une même tâche (plusieurs jours / secteurs) : même valeur. Fixé à la création. */
  groupe_id?: string | null;
  statut: Statut;
  urgente: boolean;
  assignee_id: string | null;
};

/** Colonnes lues pour chaque tâche (avec les jointures). */
export const SELECTION_TACHE =
  "*, onglet:onglets(id, nom, slug, champs), assignee:profils!taches_assignee_id_fkey(id, nom, email), createur:profils!taches_cree_par_fkey(id, nom, email)" as const;
