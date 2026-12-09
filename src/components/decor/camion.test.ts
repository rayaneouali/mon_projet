import { describe, expect, it } from "vitest";
import { ANIMATION_CAMION, CARROSSERIE, ENCOMBREMENT_CAMION, POUSSIERE, ROUE, ROUTE, creerCamion } from "./camion";

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
function graine(n: number) {
  let a = n;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("camion en particules", () => {
  const points = creerCamion(1500, graine(42));
  const parGenre = (g: number) => points.filter((p) => p.genre === g);

  it("donne exactement le nombre de points demandé, répartis entre carrosserie, roues, route et poussière", () => {
    expect(points).toHaveLength(1500);
    expect(parGenre(CARROSSERIE).length).toBe(900);
    expect(parGenre(ROUE).length).toBe(300);
    expect(parGenre(ROUTE).length).toBe(195);
    expect(parGenre(POUSSIERE).length).toBe(105);
  });

  it("garde toute la carrosserie dans l'encombrement du camion", () => {
    const { min, max } = ENCOMBREMENT_CAMION;
    for (const p of parGenre(CARROSSERIE)) {
      expect(p.x).toBeGreaterThanOrEqual(min[0]);
      expect(p.x).toBeLessThanOrEqual(max[0]);
      expect(p.y).toBeGreaterThanOrEqual(min[1]);
      expect(p.y).toBeLessThanOrEqual(max[1]);
      expect(p.z).toBeGreaterThanOrEqual(min[2]);
      expect(p.z).toBeLessThanOrEqual(max[2]);
    }
  });

  it("pose chaque point de roue autour de son essieu, sans dépasser le pneu", () => {
    const roues = parGenre(ROUE);
    const essieux = new Set(roues.map((p) => p.essieuX.toFixed(3)));
    expect(essieux.size).toBe(5);
    for (const p of roues) {
      expect(p.distance).toBeGreaterThan(0);
      expect(p.distance).toBeLessThan(0.13);
      expect(Math.hypot(p.x - p.essieuX, p.y - p.essieuY)).toBeCloseTo(p.distance, 1);
      // les roues touchent la route : le bas du pneu est au niveau du sol (y = 0,4)
      expect(p.essieuY + 0.12).toBeCloseTo(0.4, 2);
    }
  });

  it("met la route et la poussière dans la bande qui défile, et fait tourner les roues au rythme de la route", () => {
    for (const p of [...parGenre(ROUTE), ...parGenre(POUSSIERE)]) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(ANIMATION_CAMION.demiRoute + 1e-9);
    }
    // roulement sans glisser : vitesse au bord du pneu = vitesse de la route
    expect(ANIMATION_CAMION.vitesseRoue * 0.12).toBeCloseTo(ANIMATION_CAMION.vitesseRoute, 6);
  });
});
