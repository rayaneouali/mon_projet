import { DateTime, Settings } from "luxon";

/** Toute l'application raisonne en heure de Paris, quel que soit l'appareil ou le serveur. */
export const FUSEAU = "Europe/Paris";

Settings.defaultLocale = "fr";
Settings.defaultZone = FUSEAU;

export function maintenant() {
  return DateTime.now().setZone(FUSEAU);
}

export function versParis(iso: string) {
  return DateTime.fromISO(iso, { zone: FUSEAU });
}

/** « 08:30 » */
export function heure(iso: string) {
  return versParis(iso).toFormat("HH'h'mm");
}

/** « mardi 8 décembre » */
export function jourLong(iso: string | DateTime) {
  const d = typeof iso === "string" ? versParis(iso) : iso;
  return d.toFormat("cccc d LLLL");
}

/** « mar. 8 déc. » */
export function jourCourt(iso: string | DateTime) {
  const d = typeof iso === "string" ? versParis(iso) : iso;
  return d.toFormat("ccc d LLL");
}

/** « Aujourd'hui », « Demain », « Hier » ou « jeudi 10 décembre ». */
export function jourRelatif(iso: string | DateTime) {
  const d = (typeof iso === "string" ? versParis(iso) : iso).startOf("day");
  const auj = maintenant().startOf("day");
  const ecart = Math.round(d.diff(auj, "days").days);
  if (ecart === 0) return "Aujourd'hui";
  if (ecart === 1) return "Demain";
  if (ecart === -1) return "Hier";
  if (ecart > 1 && ecart < 7) return d.toFormat("cccc");
  return d.toFormat(d.year === auj.year ? "cccc d LLLL" : "d LLLL yyyy");
}

/** « 08h00 → 10h30 », « 08h00 » ou sur plusieurs jours « lun. 8 08h00 → mar. 9 14h00 ». */
export function plageHoraire(debut: string, fin: string | null) {
  const d = versParis(debut);
  if (!fin) return d.toFormat("HH'h'mm");
  const f = versParis(fin);
  if (d.hasSame(f, "day")) return `${d.toFormat("HH'h'mm")} → ${f.toFormat("HH'h'mm")}`;
  return `${d.toFormat("ccc d HH'h'mm")} → ${f.toFormat("ccc d HH'h'mm")}`;
}

/** « il y a 2 jours », « dans 3 heures »… */
export function relatif(iso: string) {
  return versParis(iso).toRelative({ locale: "fr" }) ?? "";
}

/** Date et heure séparées, pour le formulaire : « 2027-01-15 » et « 08:30 ». */
export function versChamps(iso: string) {
  const d = versParis(iso);
  return { date: d.toFormat("yyyy-LL-dd"), heure: d.toFormat("HH:mm") };
}

/** Recompose une date ISO (UTC) à partir des champs saisis, interprétés en heure de Paris. */
export function depuisChamps(date: string, heureSaisie: string) {
  const d = DateTime.fromFormat(`${date} ${heureSaisie}`, "yyyy-LL-dd HH:mm", { zone: FUSEAU });
  return d.isValid ? d.toUTC().toISO() : null;
}

/** Bornes utilisées par la page d'accueil (aujourd'hui → fin du 7e jour suivant). */
export function bornesAccueil(ref = maintenant()) {
  return {
    maintenant: ref.toUTC().toISO()!,
    debutAujourdhui: ref.startOf("day").toUTC().toISO()!,
    finFenetre: ref.plus({ days: 7 }).endOf("day").toUTC().toISO()!,
  };
}
