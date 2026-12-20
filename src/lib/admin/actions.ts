"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { messageErreur } from "@/lib/domaine/erreurs";
import type { Role } from "@/lib/domaine/types";
import { AccesRefuse, exigerAdmin } from "./garde";
import { developperAcces, estRole, estUuid, normaliserEmail, normaliserNom, validerAcces } from "./validation";
import { afficherTelephone, normaliserTelephone } from "@/lib/domaine/telephone";
import { emailTechnique } from "@/lib/domaine/comptes";
import { envoyerSms } from "@/lib/sms/envoi";
import { messageLien } from "@/lib/sms/ovh.mjs";

/**
 * Actions de l'espace admin, exécutées UNIQUEMENT sur le serveur.
 *
 * Chaque action commence par `exigerAdmin()`. Les changements d'accès sont
 * écrits avec la session de l'admin : la base revérifie elle-même (RLS).
 * Le client « super-pouvoirs » n'est utilisé que pour ce que l'API publique
 * ne permet pas : inviter par email, activer / désactiver un compte.
 */

/** `attention` : c'est fait, mais il reste quelque chose à faire (message affiché en rouge). */
export type ResultatAdmin = { ok: true; message: string; attention?: true } | { ok: false; erreur: string };

type Garde = Awaited<ReturnType<typeof exigerAdmin>>;

async function enTantQuAdmin(action: (g: Garde) => Promise<ResultatAdmin>): Promise<ResultatAdmin> {
  let garde: Garde;
  try {
    garde = await exigerAdmin();
  } catch (e) {
    if (e instanceof AccesRefuse) return { ok: false, erreur: e.message };
    throw e;
  }
  try {
    return await action(garde);
  } catch (e) {
    console.error("[admin]", e);
    return { ok: false, erreur: "Une erreur inattendue est survenue. Réessayez." };
  }
}

const refus = (erreur: string): ResultatAdmin => ({ ok: false, erreur });

function lienInvitation() {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${site}/auth/confirmer?type=invite`;
}

/**
 * Lien de choix du mot de passe à envoyer par SMS. Supabase fabrique un jeton
 * à usage unique (valable la durée réglée pour les liens, 24 h) ; la page
 * /auth/confirmer l'échange contre une session puis ouvre le choix du mot de passe.
 */
async function lienMotDePasse(email: string, bienvenue: boolean): Promise<string | null> {
  const { data, error } = await supabaseAdmin().auth.admin.generateLink({ type: "recovery", email });
  const jeton = data?.properties?.hashed_token;
  if (error || !jeton) return null;
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${site}/auth/confirmer?token_hash=${jeton}&type=recovery${bienvenue ? "&bienvenue=1" : ""}`;
}

function estDejaInscrit(erreur: { message?: string; code?: string }) {
  return erreur.code === "email_exists" || /already (been )?registered|already exists/i.test(erreur.message ?? "");
}

/**
 * Invite une personne par email et lui donne accès aux onglets choisis.
 * Un accès sur un onglet qui a des sous-onglets (Transport) est donné sur
 * chacun de ses sous-onglets (Poids lourd et Poids léger), avec le même rôle.
 */
export async function inviter(saisie: { email: unknown; nom: unknown; acces: unknown }): Promise<ResultatAdmin> {
  return enTantQuAdmin(async ({ supabase }) => {
    const email = normaliserEmail(saisie.email);
    if (!email) return refus("Adresse email invalide.");
    const nom = normaliserNom(saisie.nom);
    const demandes = validerAcces(saisie.acces);
    if (!demandes) return refus("Choisissez au moins un onglet et un rôle.");

    const { data: onglets, error: eOnglets } = await supabase.from("onglets").select("id, parent_id");
    if (eOnglets) return refus(messageErreur(eOnglets));
    const acces = developperAcces(demandes, onglets ?? []);
    if (!acces) return refus("Un des onglets choisis n'existe pas.");

    const { data, error } = await supabaseAdmin().auth.admin.inviteUserByEmail(email, {
      data: nom ? { nom } : {},
      redirectTo: lienInvitation(),
    });
    if (error) {
      if (estDejaInscrit(error)) return refus("Un compte existe déjà avec cette adresse email.");
      return refus(messageErreur(error));
    }

    // Le profil est créé automatiquement par la base à la création du compte.
    const { error: eAcces } = await supabase
      .from("acces_onglets")
      .insert(acces.map((a) => ({ profil_id: data.user.id, onglet_id: a.ongletId, role: a.role })));
    if (eAcces) return refus(`Invitation envoyée, mais les accès n'ont pas pu être enregistrés : ${messageErreur(eAcces)}`);

    revalidatePath("/admin");
    return { ok: true, message: `Invitation envoyée à ${email}.` };
  });
}

/**
 * Invite une personne par son numéro de portable : le compte est créé sans
 * adresse email réelle, et le lien de choix du mot de passe part par SMS.
 * La personne se connecte ensuite avec son numéro et son mot de passe.
 */
export async function inviterParTelephone(saisie: { telephone: unknown; nom: unknown; acces: unknown }): Promise<ResultatAdmin> {
  return enTantQuAdmin(async ({ supabase }) => {
    const telephone = typeof saisie.telephone === "string" ? normaliserTelephone(saisie.telephone) : null;
    if (!telephone) return refus("Numéro de portable invalide. Exemple : 06 12 34 56 78.");
    const nom = normaliserNom(saisie.nom);
    if (!nom) return refus("Indiquez le nom de la personne : il s'affiche à la place d'une adresse email.");
    const demandes = validerAcces(saisie.acces);
    if (!demandes) return refus("Choisissez au moins un onglet et un rôle.");

    const { data: onglets, error: eOnglets } = await supabase.from("onglets").select("id, parent_id");
    if (eOnglets) return refus(messageErreur(eOnglets));
    const acces = developperAcces(demandes, onglets ?? []);
    if (!acces) return refus("Un des onglets choisis n'existe pas.");

    const { data: dejaPris } = await supabase.from("coordonnees").select("profil_id").eq("telephone", telephone).maybeSingle();
    if (dejaPris) return refus("Ce numéro est déjà utilisé par un autre compte.");

    // Compte sans email réel (adresse technique, sans le numéro dedans).
    const email = emailTechnique();
    const { data, error } = await supabaseAdmin().auth.admin.createUser({ email, email_confirm: true, user_metadata: { nom } });
    if (error || !data.user) return refus(error ? messageErreur(error) : "Le compte n'a pas pu être créé.");
    const profilId = data.user.id;

    // Accès et numéro : écrits avec la session de l'admin (la RLS revérifie).
    // En cas d'échec, le compte à moitié créé est supprimé : on peut réessayer proprement.
    const { error: eAcces } = await supabase
      .from("acces_onglets")
      .insert(acces.map((a) => ({ profil_id: profilId, onglet_id: a.ongletId, role: a.role })));
    const { error: eTel } = eAcces ? { error: null } : await supabase.from("coordonnees").insert({ profil_id: profilId, telephone });
    const echec = eAcces ?? eTel;
    if (echec) {
      await supabaseAdmin().auth.admin.deleteUser(profilId);
      return refus(`Le compte n'a pas pu être créé : ${messageErreur(echec)}`);
    }

    revalidatePath("/admin");
    // Le compte existe désormais : un SMS qui ne part pas n'annule rien. On le dit, et on indique
    // comment renvoyer le lien plus tard (sinon un nouvel essai répondrait « numéro déjà utilisé »).
    const plusTard = `Le compte de ${nom} est créé, mais le SMS n'est pas parti`;
    const aRenvoyer = "Cliquez « Renvoyer » sur sa fiche dans Équipe dès que les SMS fonctionnent.";
    const lien = await lienMotDePasse(email, true);
    if (!lien) return { ok: true, attention: true, message: `${plusTard} (lien impossible à préparer). ${aRenvoyer}` };
    const sms = await envoyerSms(telephone, messageLien({ type: "invitation", lien, nom }));
    if (!sms.ok) return { ok: true, attention: true, message: `${plusTard} (${sms.detail.replace(/\.\s*$/, "")}). ${aRenvoyer}` };
    return {
      ok: true,
      message: sms.simule
        ? `Compte créé pour ${afficherTelephone(telephone)} (SMS simulé : les SMS ne sont pas encore activés sur le serveur).`
        : `Invitation envoyée par SMS au ${afficherTelephone(telephone)}.`,
    };
  });
}

/**
 * Envoie par SMS un lien de choix du mot de passe à une personne qui a un
 * numéro : invitation pas encore utilisée, ou mot de passe oublié.
 */
export async function envoyerLienSms(profilId: unknown): Promise<ResultatAdmin> {
  return enTantQuAdmin(async ({ supabase }) => {
    if (!estUuid(profilId)) return refus("Personne inconnue.");
    const [{ data: profil }, { data: coordonnees }] = await Promise.all([
      supabase.from("profils").select("email, nom, actif").eq("id", profilId).maybeSingle(),
      supabase.from("coordonnees").select("telephone").eq("profil_id", profilId).maybeSingle(),
    ]);
    if (!profil) return refus("Personne inconnue.");
    if (!profil.actif) return refus("Ce compte est désactivé : réactivez-le d'abord.");
    if (!coordonnees?.telephone) return refus("Aucun numéro de portable pour cette personne.");

    const { data: compte } = await supabaseAdmin().auth.admin.getUserById(profilId);
    const premiereFois = !compte?.user?.last_sign_in_at;
    const lien = await lienMotDePasse(profil.email, premiereFois);
    if (!lien) return refus("Le lien n'a pas pu être préparé. Réessayez.");
    const sms = await envoyerSms(
      coordonnees.telephone,
      messageLien({ type: premiereFois ? "invitation" : "reinitialisation", lien, nom: profil.nom ?? "" }),
    );
    if (!sms.ok) return refus(`Le SMS n'est pas parti : ${sms.detail}`);
    return {
      ok: true,
      message: sms.simule
        ? `Lien préparé pour ${afficherTelephone(coordonnees.telephone)} (SMS simulé : les SMS ne sont pas encore activés sur le serveur).`
        : `Lien envoyé par SMS au ${afficherTelephone(coordonnees.telephone)}.`,
    };
  });
}

/** Renvoie l'email d'invitation à quelqu'un qui n'a pas encore activé son compte. */
export async function renvoyerInvitation(profilId: unknown): Promise<ResultatAdmin> {
  return enTantQuAdmin(async () => {
    if (!estUuid(profilId)) return refus("Personne inconnue.");
    const admin = supabaseAdmin();
    const { data, error } = await admin.auth.admin.getUserById(profilId);
    if (error || !data.user?.email) return refus("Personne inconnue.");
    if (data.user.email_confirmed_at) return refus("Cette personne a déjà activé son compte.");

    const { error: eInvit } = await admin.auth.admin.inviteUserByEmail(data.user.email, { redirectTo: lienInvitation() });
    if (eInvit) return refus(messageErreur(eInvit));
    return { ok: true, message: `Invitation renvoyée à ${data.user.email}.` };
  });
}

/**
 * Donne, change ou retire (role = null) l'accès d'une personne à un onglet.
 * Sur un onglet qui a des sous-onglets (Transport), le changement s'applique
 * en une seule requête à tous ses sous-onglets : l'accès « Transport » en 1 clic.
 */
export async function changerRole(profilId: unknown, ongletId: unknown, role: unknown): Promise<ResultatAdmin> {
  return enTantQuAdmin(async ({ supabase }) => {
    if (!estUuid(profilId) || !estUuid(ongletId)) return refus("Paramètres invalides.");
    if (role !== null && !estRole(role)) return refus("Rôle invalide.");

    const { data: lignes, error: eOnglets } = await supabase
      .from("onglets")
      .select("id, nom, parent_id")
      .or(`id.eq.${ongletId},parent_id.eq.${ongletId}`);
    if (eOnglets) return refus(messageErreur(eOnglets));
    const onglet = (lignes ?? []).find((o) => o.id === ongletId);
    if (!onglet) return refus("Onglet inconnu.");
    const enfants = (lignes ?? []).filter((o) => o.parent_id === ongletId);
    const cibles = enfants.length > 0 ? enfants.map((o) => o.id) : [ongletId];
    const portee = enfants.length > 0 ? ` sur tout ${onglet.nom}` : "";

    if (role === null) {
      const { error } = await supabase.from("acces_onglets").delete().eq("profil_id", profilId).in("onglet_id", cibles);
      if (error) return refus(messageErreur(error));
      revalidatePath("/admin");
      return { ok: true, message: `Accès retiré${portee}.` };
    }

    const { error } = await supabase
      .from("acces_onglets")
      .upsert(
        cibles.map((id) => ({ profil_id: profilId, onglet_id: id, role: role as Role })),
        { onConflict: "profil_id,onglet_id" },
      );
    if (error) return refus(messageErreur(error));
    revalidatePath("/admin");
    return { ok: true, message: `${role === "responsable" ? "Désormais responsable" : "Désormais employé"}${portee}.` };
  });
}

/**
 * Enregistre (ou retire, avec une saisie vide) le numéro de portable d'une
 * personne pour les rappels SMS. Écrit avec la session de l'admin : la RLS
 * revérifie que c'est bien l'admin. Ne touche pas au choix de la personne de
 * recevoir ou non les SMS.
 */
export async function changerTelephone(profilId: unknown, saisie: unknown): Promise<ResultatAdmin> {
  return enTantQuAdmin(async ({ supabase }) => {
    if (!estUuid(profilId) || typeof saisie !== "string") return refus("Paramètres invalides.");
    const telephone = saisie.trim() ? normaliserTelephone(saisie) : null;
    if (saisie.trim() && !telephone) return refus("Ce numéro n'est pas valable. Exemple : 06 12 34 56 78.");

    const { error } = await supabase.from("coordonnees").upsert({ profil_id: profilId, telephone }, { onConflict: "profil_id" });
    if (error) return refus(messageErreur(error));
    revalidatePath("/admin");
    return { ok: true, message: telephone ? `Numéro enregistré : ${afficherTelephone(telephone)}.` : "Numéro retiré." };
  });
}

/** Désactive (ou réactive) un compte. Les comptes ne sont jamais supprimés. */
export async function changerActivation(profilId: unknown, actif: unknown): Promise<ResultatAdmin> {
  return enTantQuAdmin(async ({ uid }) => {
    if (!estUuid(profilId) || typeof actif !== "boolean") return refus("Paramètres invalides.");
    if (profilId === uid) return refus("Vous ne pouvez pas désactiver votre propre compte.");

    const admin = supabaseAdmin();
    const { data: profil, error } = await admin.from("profils").update({ actif }).eq("id", profilId).select("email").maybeSingle();
    if (error) return refus(messageErreur(error));
    if (!profil) return refus("Personne inconnue.");

    // Bloque aussi la connexion et le renouvellement de session côté Supabase Auth.
    const { error: eBan } = await admin.auth.admin.updateUserById(profilId, { ban_duration: actif ? "none" : "876000h" });
    if (eBan) return refus(messageErreur(eBan));

    revalidatePath("/admin");
    return { ok: true, message: actif ? `Compte de ${profil.email} réactivé.` : `Compte de ${profil.email} désactivé.` };
  });
}
