import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { FUSEAU } from "./dates";
import { jourAuClavier, libelleJour, minutesProposees, moisDefilants } from "./calendrier";

const aujourdhui = DateTime.fromISO("2027-01-01T10:00", { zone: FUSEAU });

describe("calendrier qui défile", () => {
  it("6 mois avant, 24 après, dans l'ordre", () => {
    const m = moisDefilants(aujourdhui, "2027-01-15");
    expect(m).toHaveLength(31);
    expect(m[0].cle).toBe("2026-07");
    expect(m.at(-1)!.cle).toBe("2029-01");
  });

  it("les jours tombent sous le bon jour de la semaine (lundi en premier)", () => {
    const m = moisDefilants(aujourdhui, "2027-01-15");
    const janvier = m.find((x) => x.cle === "2027-01")!;
    expect(janvier.decalage).toBe(4); // 1er janvier 2027 : vendredi
    expect(janvier.jours).toHaveLength(31);
    expect(m.find((x) => x.cle === "2027-02")).toMatchObject({ decalage: 0, libelle: "février 2027" });
    expect(m.find((x) => x.cle === "2028-02")!.jours.at(-1)).toBe("2028-02-29");
  });

  it("le mois d'une tâche très ancienne ou très lointaine est toujours là", () => {
    expect(moisDefilants(aujourdhui, "2025-03-04")[0].cle).toBe("2025-03");
    expect(moisDefilants(aujourdhui, "2030-05-04").at(-1)!.cle).toBe("2030-05");
    expect(moisDefilants(aujourdhui, "")).toHaveLength(31);
  });

  it("clavier : jour, semaine, mois (y compris fin de mois et changement d'heure)", () => {
    expect(jourAuClavier("2027-01-01", "ArrowLeft")).toBe("2026-12-31");
    expect(jourAuClavier("2027-03-28", "ArrowRight")).toBe("2027-03-29");
    expect(jourAuClavier("2027-01-29", "ArrowDown")).toBe("2027-02-05");
    expect(jourAuClavier("2027-01-31", "PageDown")).toBe("2027-02-28");
    expect(jourAuClavier("2027-01-31", "a")).toBeNull();
  });

  it("libellé court, avec l'année seulement si elle change", () => {
    expect(libelleJour("2027-01-01", aujourdhui)).toBe("ven. 1 janv.");
    expect(libelleJour("2028-01-01", aujourdhui)).toBe("sam. 1 janv. 2028");
    expect(libelleJour("", aujourdhui)).toBeNull();
  });
});

describe("minutes", () => {
  it("de 5 en 5, et garde une minute déjà enregistrée", () => {
    expect(minutesProposees("30")).toHaveLength(12);
    expect(minutesProposees("07")).toEqual(["00", "05", "07", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"]);
    expect(minutesProposees("")).toHaveLength(12);
  });
});
