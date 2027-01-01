import "server-only";

import { supabaseServeur } from "@/lib/supabase/serveur";

/** Levée quand la personne n'a pas le droit d'utiliser l'espace admin. */
export class AccesRefuse extends Error {}

/**
 * Vérifie, CÔTÉ SERVEUR, que la personne connectée est l'admin et que son
 * compte est actif. À appeler en tout premier dans chaque action admin,
 * AVANT toute utilisation du client « super-pouvoirs ».
 *
 * « Admin » veut dire admin de SON entreprise. Le client « super-pouvoirs »
 * ignore les cloisons entre entreprises : avant de l'utiliser sur quelqu'un,
 * vérifier avec `supabase` (la session) que cette personne est visible.
 *
 * La colonne `est_admin` ne peut pas être modifiée par un utilisateur
 * (droit UPDATE limité à la colonne `nom`), on peut donc s'y fier.
 */
export async function exigerAdmin() {
  const supabase = await supabaseServeur();
  const { data: jeton } = await supabase.auth.getClaims();
  const uid = jeton?.claims?.sub;
  if (!uid) throw new AccesRefuse("Vous n'êtes pas connecté.");

  const { data: profil, error } = await supabase.from("profils").select("id, est_admin, actif, entreprise_id").eq("id", uid).maybeSingle();
  if (error || !profil || !profil.est_admin || !profil.actif || !profil.entreprise_id) {
    throw new AccesRefuse("Cette action est réservée à l'administrateur.");
  }
  return { supabase, uid, entrepriseId: profil.entreprise_id };
}

export type GardeEquipe = {
  supabase: Awaited<ReturnType<typeof supabaseServeur>>;
  uid: string;
  entrepriseId: string;
  estAdmin: boolean;
  /** Les onglets dont la personne est responsable (vide pour un admin, qui a tout). */
  ongletsResponsable: string[];
};

/**
 * Vérifie, CÔTÉ SERVEUR, que la personne connectée peut ajouter quelqu'un à l'équipe :
 * l'admin, ou un responsable. Un responsable est limité à SES onglets : chaque action
 * qui utilise ce garde doit contrôler `ongletsResponsable` avant d'utiliser le client
 * « super-pouvoirs ». Les rôles sont lus avec la session, donc à travers la RLS, et
 * personne ne peut modifier le sien.
 */
export async function exigerGestionEquipe(): Promise<GardeEquipe> {
  const supabase = await supabaseServeur();
  const { data: jeton } = await supabase.auth.getClaims();
  const uid = jeton?.claims?.sub;
  if (!uid) throw new AccesRefuse("Vous n'êtes pas connecté.");

  const reserve = "Cette action est réservée à l'administrateur et aux responsables.";
  const { data: profil, error } = await supabase.from("profils").select("id, est_admin, actif, entreprise_id").eq("id", uid).maybeSingle();
  if (error || !profil || !profil.actif || !profil.entreprise_id) throw new AccesRefuse(reserve);
  if (profil.est_admin) return { supabase, uid, entrepriseId: profil.entreprise_id, estAdmin: true, ongletsResponsable: [] };

  const { data: acces, error: eAcces } = await supabase.from("acces_onglets").select("onglet_id").eq("profil_id", uid).eq("role", "responsable");
  if (eAcces || !acces?.length) throw new AccesRefuse(reserve);
  return { supabase, uid, entrepriseId: profil.entreprise_id, estAdmin: false, ongletsResponsable: acces.map((a) => a.onglet_id) };
}
