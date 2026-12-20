/**
 * Comptes invités par SMS : ils n'ont pas d'adresse email réelle. Supabase
 * demande quand même une adresse : on en fabrique une, technique, qui ne
 * contient PAS le numéro (le profil est lisible par les collègues).
 * On se connecte avec son numéro (voir connexion/actions.ts).
 */
export const DOMAINE_COMPTES_TELEPHONE = "comptes.teamlink.invalid";

/** Une adresse technique unique, par exemple tel-k3x9q2m8ab@comptes.teamlink.invalid. */
export function emailTechnique(aleatoire: () => string = () => crypto.randomUUID()): string {
  const id = aleatoire().replace(/-/g, "").slice(0, 12).toLowerCase();
  return `tel-${id}@${DOMAINE_COMPTES_TELEPHONE}`;
}

/** Vrai pour un compte créé par une invitation SMS (sans email réel). */
export function estCompteTelephone(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${DOMAINE_COMPTES_TELEPHONE}`);
}

/** L'email à afficher : rien pour un compte par SMS (on montre son numéro ou « Connexion par SMS »). */
export function emailAffiche(email: string | null | undefined): string {
  return estCompteTelephone(email) ? "" : (email ?? "");
}
