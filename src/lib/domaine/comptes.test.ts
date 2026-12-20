import { describe, expect, it } from "vitest";
import { DOMAINE_COMPTES_TELEPHONE, emailAffiche, emailTechnique, estCompteTelephone } from "./comptes";

describe("comptes par numéro de portable", () => {
  it("adresse technique : aléatoire, sur un domaine qui ne reçoit pas de mail, sans le numéro", () => {
    const a = emailTechnique();
    const b = emailTechnique();
    expect(a).toMatch(new RegExp(`^tel-[a-z0-9]{12}@${DOMAINE_COMPTES_TELEPHONE.replace(/\./g, "\\.")}$`));
    expect(a).not.toBe(b);
    expect(DOMAINE_COMPTES_TELEPHONE.endsWith(".invalid")).toBe(true);
  });

  it("reconnaît les comptes par numéro et masque leur adresse technique", () => {
    const technique = emailTechnique();
    expect(estCompteTelephone(technique)).toBe(true);
    expect(estCompteTelephone("julie@entreprise.fr")).toBe(false);
    expect(estCompteTelephone(null)).toBe(false);
    expect(emailAffiche(technique)).toBe("");
    expect(emailAffiche("julie@entreprise.fr")).toBe("julie@entreprise.fr");
  });
});
