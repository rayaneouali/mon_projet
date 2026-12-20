import "server-only";

import { envoyerSmsOvh, masquerNumero } from "./ovh.mjs";

/**
 * Envoi d'un SMS depuis le serveur de l'application (liens d'invitation).
 * Les clés OVH ne sont lues qu'ici, côté serveur (jamais dans le navigateur).
 *
 * SMS_MODE=journal (défaut) : le SMS est seulement écrit dans les journaux du
 * serveur (développement, ou tant que le compte OVH n'est pas prêt).
 */
export type ResultatSms = { ok: boolean; simule: boolean; detail: string };

export async function envoyerSms(numero: string, message: string): Promise<ResultatSms> {
  if (process.env.SMS_MODE !== "envoi") {
    console.info(`[sms simulé] ${masquerNumero(numero)} : ${message}`);
    return { ok: true, simule: true, detail: "SMS simulé (SMS_MODE=journal)" };
  }
  const cles = {
    application: process.env.OVH_APP_KEY ?? "",
    secret: process.env.OVH_APP_SECRET ?? "",
    consommateur: process.env.OVH_CONSUMER_KEY ?? "",
  };
  const service = process.env.OVH_SMS_SERVICE ?? "";
  if (!cles.application || !cles.secret || !cles.consommateur || !service) {
    return { ok: false, simule: false, detail: "Les SMS ne sont pas configurés sur le serveur." };
  }
  const expediteur = process.env.OVH_SMS_EXPEDITEUR?.trim() || undefined;
  const r = await envoyerSmsOvh({ cles, service, expediteur, numero, message });
  return { ...r, simule: false };
}
