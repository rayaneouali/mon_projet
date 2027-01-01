import { DateTime } from "luxon";
import { FUSEAU } from "./dates";

/** Calculs du choix de la date et de l'heure « sans clavier » (voir ChoixDateHeure). */

const FORMAT = "yyyy-LL-dd";

function jour(date: string) {
  const d = DateTime.fromFormat(date, FORMAT, { zone: FUSEAU });
  return d.isValid ? d : null;
}

/** « ven. 1 janv. » (avec l'année si ce n'est pas l'année en cours). */
export function libelleJour(date: string, ref: DateTime) {
  const d = jour(date);
  if (!d) return null;
  return d.toFormat(d.year === ref.year ? "ccc d LLL" : "ccc d LLL yyyy");
}

export type MoisCalendrier = {
  /** « 2027-01 » */
  cle: string;
  libelle: string;
  /** Cases vides avant le 1er du mois (semaine du lundi au dimanche). */
  decalage: number;
  jours: string[];
};

/** Les mois à faire défiler : 6 avant aujourd'hui, 24 après, et toujours celui de la date choisie. */
export function moisDefilants(aujourdhui: DateTime, choisie: string): MoisCalendrier[] {
  const c = jour(choisie)?.startOf("month");
  let m = aujourdhui.startOf("month").minus({ months: 6 });
  let fin = aujourdhui.startOf("month").plus({ months: 24 });
  if (c && c < m) m = c;
  if (c && c > fin) fin = c;
  const mois: MoisCalendrier[] = [];
  for (; m <= fin; m = m.plus({ months: 1 })) {
    mois.push({
      cle: m.toFormat("yyyy-LL"),
      libelle: m.toFormat("LLLL yyyy"),
      decalage: m.weekday - 1,
      jours: Array.from({ length: m.daysInMonth! }, (_, i) => m.set({ day: i + 1 }).toFormat(FORMAT)),
    });
  }
  return mois;
}

/** Le jour atteint au clavier depuis un autre (flèches : jour et semaine ; Page : mois). */
export function jourAuClavier(date: string, touche: string): string | null {
  const d = jour(date);
  if (!d) return null;
  const pas: Record<string, object> = {
    ArrowLeft: { days: -1 },
    ArrowRight: { days: 1 },
    ArrowUp: { weeks: -1 },
    ArrowDown: { weeks: 1 },
    PageUp: { months: -1 },
    PageDown: { months: 1 },
  };
  return pas[touche] ? d.plus(pas[touche]).toFormat(FORMAT) : null;
}

export const HEURES = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));

/** De 5 en 5 ; une minute différente déjà enregistrée (08:07) reste proposée, pour ne pas la changer sans le vouloir. */
export function minutesProposees(actuelle: string) {
  const base = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));
  return /^[0-5]\d$/.test(actuelle) && !base.includes(actuelle) ? [...base, actuelle].sort() : base;
}
