/** Types du module ovh.mjs (écrit en JavaScript pour être partagé avec le script des rappels). */
export declare const FUSEAU: string;
export declare const LONGUEUR_SMS: number;
export declare function versAlphabetSms(texte: string): string;
export declare function tientEnUnSms(texte: string): boolean;
export declare function construireMessage(p: {
  rappel: "veille" | "heure";
  titre: string;
  debut: string | Date;
  onglet?: string;
  maintenant?: Date;
  site?: string;
}): string;
export declare function messageLien(p: { type: "invitation" | "reinitialisation"; lien: string; nom?: string }): string;
export declare function masquerNumero(numero: string): string;
export declare function signatureOvh(p: { secret: string; consommateur: string; methode: string; url: string; corps: string; horodatage: string }): string;
export declare function envoyerSmsOvh(p: {
  cles: { application: string; secret: string; consommateur: string };
  service: string;
  expediteur?: string;
  numero: string;
  message: string;
  point?: string;
  fetch?: typeof fetch;
}): Promise<{ ok: boolean; detail: string }>;
export declare function chargerEnvLocal(fichier?: string): void;
