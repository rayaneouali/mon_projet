"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { messageErreur } from "@/lib/domaine/erreurs";
import type { Role } from "@/lib/domaine/types";
import { AccesRefuse, exigerAdmin, exigerGestionEquipe, type GardeEquipe } from "./garde";
import { developperAcces, estRole, estUuid, normaliserEmail, normaliserNom, validerAcces } from "./validation";
import { afficherTelephone, normaliserTelephone } from "@/lib/domaine/telephone";

/**
 * Actions de l'espace admin, exécutées UNIQUEMENT sur le serveur.
 *
 * Chaque action commence par `exigerAdmin()`. Seules exceptions : inviter et
 * renvoyer une invitation, ouvertes aux responsables dans LEURS onglets
 * (`exigerGestionEquipe()`). Les changements d'accès sont écrits avec la session
 * de la personne : la base revérifie elle-même (RLS).
 * Le client « super-pouvoirs » n'est utilisé que pour ce que l'API publique
 * ne permet pas : inviter par email, activer / désactiver un compte.
 */

export type ResultatAdmin = { ok: true; message: string } | { ok: false; erreur: string };

type Garde = Awaited<ReturnType<typeof exigerAdmin>>;

async function avecGarde<G>(exiger: () => Promise<G>, action: (g: G) => Promise<ResultatAdmin>): Promise<ResultatAdmin> {
  let garde: G;
  try {
    garde = await exiger();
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

const enTantQuAdmin = (action: (g: Garde) => Promise<ResultatAdmin>) => avecGarde(exigerAdmin, action);
const enGestionEquipe = (action: (g: GardeEquipe) => Promise<ResultatAdmin>) => avecGarde(exigerGestionEquipe, action);

const refus = (erreur: string): ResultatAdmin => ({ ok: false, erreur });

function lienInvitation() {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${site}/auth/confirmer?type=invite`;
}

function estDejaInscrit(erreur: { message?: string; code?: string }) {
  return erreur.code === "email_exists" || /already (been )?registered|already exists/i.test(erreur.message ?? "");
}

/**
 * La personne fait-elle partie de l'entreprise de l'admin ? La question passe par
 * SA session, donc par les cloisons de la base. À poser avant tout usage du client
 * « super-pouvoirs » sur un compte : lui ne connaît pas les cloisons.
 */
async function estDansMonEntreprise({ supabase }: Pick<Garde, "supabase">, profilId: string) {
  const { data, error } = await supabase.from("profils").select("id").eq("id", profilId).maybeSingle();
  return !error && Boolean(data);
}

/**
 * Un responsable ajoute des accès, avec sa session (la base vérifie). Un accès déjà
 * présent reste tel quel : ajouter ne change jamais un rôle.
 */
function ajouterSansRienChanger(supabase: Garde["supabase"], lignes: { profil_id: string; onglet_id: string; role: Role }[]) {
  return supabase.from("acces_onglets").upsert(lignes, { onConflict: "profil_id,onglet_id", ignoreDuplicates: true });
}

/**
 * Invite une personne par email et lui donne accès aux onglets choisis.
 * Un accès sur un onglet qui a des sous-onglets (Transport) est donné sur
 * chacun de ses sous-onglets (Poids lourd, Poids léger, TP), avec le même rôle.
 *
 * Un responsable peut le faire aussi, mais seulement comme EMPLOYÉ et seulement dans
 * les onglets dont il est responsable. Si la personne a déjà un compte dans
 * l'entreprise, elle est simplement ajoutée à l'onglet, sans nouvel email.
 */
export async function inviter(saisie: { email: unknown; nom: unknown; acces: unknown }): Promise<ResultatAdmin> {
  return enGestionEquipe(async ({ supabase, entrepriseId, estAdmin, ongletsResponsable }) => {
    const email = normaliserEmail(saisie.email);
    if (!email) return refus("Adresse email invalide.");
    const nom = normaliserNom(saisie.nom);
    const demandes = validerAcces(saisie.acces);
    if (!demandes) return refus("Choisissez au moins un onglet et un rôle.");

    const { data: onglets, error: eOnglets } = await supabase.from("onglets").select("id, parent_id");
    if (eOnglets) return refus(messageErreur(eOnglets));
    const acces = developperAcces(demandes, onglets ?? []);
    if (!acces) return refus("Un des onglets choisis n'existe pas.");

    const lignesDe = (profilId: string) => acces.map((a) => ({ profil_id: profilId, onglet_id: a.ongletId, role: a.role }));

    // Contrôle du périmètre d'un responsable AVANT tout usage de la clé secrète (la base le refait à l'écriture).
    if (!estAdmin) {
      if (acces.some((a) => a.role !== "employe")) return refus("Seul l'administrateur peut nommer un responsable.");
      if (acces.some((a) => !ongletsResponsable.includes(a.ongletId))) return refus("Vous pouvez ajouter quelqu'un seulement dans vos onglets.");
    }

    // Une adresse déjà utilisée dans une autre entreprise est refusée AVANT l'envoi :
    // sinon une invitation encore en attente ailleurs serait renvoyée d'ici.
    const admin = supabaseAdmin();
    const { data: existant, error: eExistant } = await admin.from("profils").select("id, entreprise_id, est_admin, actif").eq("email", email).limit(1).maybeSingle();
    if (eExistant) return refus(messageErreur(eExistant));
    if (existant && existant.entreprise_id !== null && existant.entreprise_id !== entrepriseId) {
      return refus("Un compte existe déjà avec cette adresse email.");
    }

    // Un responsable ne voit pas toute l'entreprise : il peut saisir l'adresse d'un collègue qui a déjà un compte.
    if (!estAdmin && existant?.entreprise_id === entrepriseId) {
      if (existant.est_admin) return refus("Cette personne est administrateur : elle a déjà accès à tout.");
      if (!existant.actif) return refus("Ce compte est désactivé. Demandez à l'administrateur de le réactiver.");
      const { data: compte, error: eCompte } = await admin.auth.admin.getUserById(existant.id);
      if (eCompte) return refus(messageErreur(eCompte));
      if (compte.user?.email_confirmed_at) {
        const { error: eAjout } = await ajouterSansRienChanger(supabase, lignesDe(existant.id));
        if (eAjout) return refus(messageErreur(eAjout));
        revalidatePath("/admin");
        return { ok: true, message: `${email} a déjà un compte : accès ajouté.` };
      }
    }

    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: nom ? { nom } : {},
      redirectTo: lienInvitation(),
    });
    if (error) {
      if (estDejaInscrit(error)) return refus("Un compte existe déjà avec cette adresse email.");
      return refus(messageErreur(error));
    }

    // Le profil est créé automatiquement par la base à la création du compte. On le
    // rattache à l'entreprise de l'admin : d'ici là, il ne voit rien.
    const { data: rattache, error: eRattache } = await admin
      .from("profils")
      .update({ entreprise_id: entrepriseId })
      .eq("id", data.user.id)
      .select("entreprise_id")
      .maybeSingle();
    if (eRattache || rattache?.entreprise_id !== entrepriseId) {
      console.error("[admin] rattachement impossible", eRattache);
      return refus("Invitation envoyée, mais le compte n'a pas pu être rattaché à votre entreprise. Invitez de nouveau cette adresse.");
    }

    const { error: eAcces } = estAdmin
      ? await supabase.from("acces_onglets").insert(lignesDe(data.user.id))
      : await ajouterSansRienChanger(supabase, lignesDe(data.user.id));
    if (eAcces) return refus(`Invitation envoyée, mais les accès n'ont pas pu être enregistrés : ${messageErreur(eAcces)}`);

    revalidatePath("/admin");
    return { ok: true, message: `Invitation envoyée à ${email}.` };
  });
}

/** Renvoie l'email d'invitation à quelqu'un qui n'a pas encore activé son compte (un responsable : dans ses onglets). */
export async function renvoyerInvitation(profilId: unknown): Promise<ResultatAdmin> {
  return enGestionEquipe(async (garde) => {
    if (!estUuid(profilId) || !(await estDansMonEntreprise(garde, profilId))) return refus("Personne inconnue.");
    if (!garde.estAdmin) {
      const { data: chezMoi, error: eChezMoi } = await garde.supabase
        .from("acces_onglets")
        .select("onglet_id")
        .eq("profil_id", profilId)
        .in("onglet_id", garde.ongletsResponsable);
      if (eChezMoi || !chezMoi?.length) return refus("Personne inconnue.");
    }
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
  return enTantQuAdmin(async (garde) => {
    if (!estUuid(profilId) || typeof actif !== "boolean") return refus("Paramètres invalides.");
    if (profilId === garde.uid) return refus("Vous ne pouvez pas désactiver votre propre compte.");
    if (!(await estDansMonEntreprise(garde, profilId))) return refus("Personne inconnue.");

    const admin = supabaseAdmin();
    const { data: profil, error } = await admin
      .from("profils")
      .update({ actif })
      .eq("id", profilId)
      .eq("entreprise_id", garde.entrepriseId)
      .select("email")
      .maybeSingle();
    if (error) return refus(messageErreur(error));
    if (!profil) return refus("Personne inconnue.");

    // Bloque aussi la connexion et le renouvellement de session côté Supabase Auth.
    const { error: eBan } = await admin.auth.admin.updateUserById(profilId, { ban_duration: actif ? "none" : "876000h" });
    if (eBan) return refus(messageErreur(eBan));

    revalidatePath("/admin");
    return { ok: true, message: actif ? `Compte de ${profil.email} réactivé.` : `Compte de ${profil.email} désactivé.` };
  });
}
