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

export async function supprimerTache(id: string): Promise<Resultat<null>> {
  const { error, count } = await supabaseNavigateur().from("taches").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, erreur: messageErreur(error) };
  if (count === 0) return { ok: false, erreur: "Vous n'avez pas le droit de supprimer cette tâche." };
  signalerChangement();
  return { ok: true, valeur: null };
}
