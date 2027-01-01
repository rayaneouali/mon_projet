"use client";

import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { messageErreur } from "./erreurs";
import { SELECTION_TACHE, type SaisieTache, type Statut, type Tache } from "./types";

/**
 * Écritures faites depuis le navigateur. La base vérifie chaque opération
 * (RLS + déclencheurs) : un refus remonte ici sous forme de message clair.
 */

type Resultat<T> = { ok: true; valeur: T } | { ok: false; erreur: string };

const EVENEMENT = "agenda:taches-modifiees";

/** Prévient les autres composants de la page qu'une tâche a changé. */
export function signalerChangement() {
  window.dispatchEvent(new CustomEvent(EVENEMENT));
}

export function ecouterChangements(rappel: () => void) {
  window.addEventListener(EVENEMENT, rappel);
  return () => window.removeEventListener(EVENEMENT, rappel);
}

export async function creerTache(saisie: SaisieTache): Promise<Resultat<Tache>> {
  const { data, error } = await supabaseNavigateur().from("taches").insert(saisie).select(SELECTION_TACHE).single();
  if (error) return { ok: false, erreur: messageErreur(error) };
  signalerChangement();
  return { ok: true, valeur: data as unknown as Tache };
}

/**
 * Crée d'un coup toutes les occurrences d'une tâche posée sur plusieurs jours
 * ou plusieurs onglets. Une seule requête : tout est créé, ou rien.
 */
export async function creerTaches(saisies: SaisieTache[]): Promise<Resultat<number>> {
  const { data, error } = await supabaseNavigateur().from("taches").insert(saisies).select("id");
  if (error) return { ok: false, erreur: messageErreur(error) };
  signalerChangement();
  return { ok: true, valeur: data?.length ?? 0 };
}

/**
 * L'admin fait entrer quelqu'un, comme employé, dans des onglets où il n'est pas encore
 * (pour pouvoir lui confier une tâche). Un accès déjà là n'est jamais modifié.
 */
export async function ajouterAuxOnglets(profilId: string, ongletIds: string[]): Promise<Resultat<null>> {
  const { error } = await supabaseNavigateur()
    .from("acces_onglets")
    .upsert(
      ongletIds.map((id) => ({ profil_id: profilId, onglet_id: id, role: "employe" as const })),
      { onConflict: "profil_id,onglet_id", ignoreDuplicates: true },
    );
  return error ? { ok: false, erreur: messageErreur(error) } : { ok: true, valeur: null };
}

export async function modifierTache(id: string, champs: Partial<SaisieTache>): Promise<Resultat<Tache>> {
  const { data, error } = await supabaseNavigateur().from("taches").update(champs).eq("id", id).select(SELECTION_TACHE).maybeSingle();
  if (error) return { ok: false, erreur: messageErreur(error) };
  if (!data) return { ok: false, erreur: "Vous n'avez pas le droit de modifier cette tâche." };
  signalerChangement();
  return { ok: true, valeur: data as unknown as Tache };
}

export function changerStatut(id: string, statut: Statut) {
  return modifierTache(id, { statut });
}

/** Supprime toutes les occurrences d'un groupe que j'ai le droit de supprimer. Renvoie leur nombre. */
export async function supprimerGroupe(groupeId: string): Promise<Resultat<number>> {
  const { error, count } = await supabaseNavigateur().from("taches").delete({ count: "exact" }).eq("groupe_id", groupeId);
  if (error) return { ok: false, erreur: messageErreur(error) };
  if (!count) return { ok: false, erreur: "Vous n'avez pas le droit de supprimer ces tâches." };
  signalerChangement();
  return { ok: true, valeur: count };
}

export async function supprimerTache(id: string): Promise<Resultat<null>> {
  const { error, count } = await supabaseNavigateur().from("taches").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, erreur: messageErreur(error) };
  if (count === 0) return { ok: false, erreur: "Vous n'avez pas le droit de supprimer cette tâche." };
  signalerChangement();
  return { ok: true, valeur: null };
}
