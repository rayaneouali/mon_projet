"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServeur } from "@/lib/supabase/serveur";
import { messageErreur } from "@/lib/domaine/erreurs";
import { normaliserTelephone } from "@/lib/domaine/telephone";

type Resultat = { ok: true } | { ok: false; erreur: string };

const IDENTIFIANTS_INCORRECTS: Resultat = { ok: false, erreur: "Identifiant ou mot de passe incorrect." };

/**
 * Connexion avec un numéro de portable et un mot de passe.
 * Le compte correspondant au numéro est retrouvé côté serveur (fonction
 * réservée au serveur) ; la session est ensuite ouverte dans les cookies,
 * comme une connexion par email. Même message d'erreur que le numéro existe
 * ou non : on ne révèle pas qui a un compte.
 */
export async function connexionParTelephone(saisie: unknown, motDePasse: unknown): Promise<Resultat> {
  if (typeof saisie !== "string" || typeof motDePasse !== "string" || !motDePasse) return IDENTIFIANTS_INCORRECTS;
  const telephone = normaliserTelephone(saisie);
  if (!telephone) return { ok: false, erreur: "Ce numéro n'est pas valable. Exemple : 06 12 34 56 78." };

  const { data: email, error } = await supabaseAdmin().rpc("email_du_telephone", { p_telephone: telephone });
  if (error) {
    console.error("[connexion par numéro]", error.message);
    return { ok: false, erreur: "Connexion impossible pour le moment. Réessayez." };
  }
  if (!email) return IDENTIFIANTS_INCORRECTS;

  const { error: eConnexion } = await (await supabaseServeur()).auth.signInWithPassword({ email, password: motDePasse });
  if (eConnexion) return { ok: false, erreur: messageErreur(eConnexion) };
  return { ok: true };
}
