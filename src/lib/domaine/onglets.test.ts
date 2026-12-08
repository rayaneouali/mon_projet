import { describe, expect, it } from "vitest";
import { teinteOnglet } from "./onglets";

describe("teinteOnglet", () => {
  const rayonnage = { ordre: 1 };
  const transport = { ordre: 2 };

  it("donne la même couleur à un onglet, quelle que soit la liste de la personne", () => {
    const vueAdmin = [rayonnage, transport].map(teinteOnglet);
    const vueEmployeTransport = [transport].map(teinteOnglet);
    expect(vueEmployeTransport[0]).toBe(vueAdmin[1]);
  });

  it("donne des couleurs différentes à deux onglets voisins", () => {
    expect(teinteOnglet(rayonnage)).not.toBe(teinteOnglet(transport));
  });

  it("reste valable pour un ordre inhabituel (0, négatif, très grand)", () => {
    for (const ordre of [0, -3, 1000]) expect(teinteOnglet({ ordre })).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("ne renvoie rien pour un onglet introuvable", () => {
    expect(teinteOnglet(undefined)).toBeUndefined();
  });
});
