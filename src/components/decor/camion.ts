/**
 * Le camion poids lourd du décor de l'accueil, en particules : un tracteur à
 * cabine avancée et sa semi-remorque, sur une route qui défile.
 *
 * Le modèle est décrit en mètres, à l'échelle d'un vrai 40 tonnes :
 * x vers l'avant du camion, y vers le haut, z vers l'observateur.
 * Il est converti en unités de dessin (1 unité = 5 m, y vers le bas, centré)
 * pour le champ de particules, qui le fait tourner et le met en perspective.
 *
 * Les particules sont posées sur les arêtes (pour que la silhouette se lise)
 * et, plus clairsemées, sur les faces (pour le volume).
 */

export const CARROSSERIE = 0;
export const ROUE = 1;
export const ROUTE = 2;
export const POUSSIERE = 3;

export type PointCamion = {
  genre: number;
  /** Position en unités de dessin (pour une roue : position de départ). */
  x: number;
  y: number;
  z: number;
  /** Roues : centre de l'essieu, distance au centre et angle de départ. */
  essieuX: number;
  essieuY: number;
  distance: number;
  angle: number;
  /** Couleur imposée (phares, vitres) ; sinon une couleur de la palette au hasard. */
  teinte?: string;
  /** Opacité de base. */
  alpha: number;
};

type V = [number, number, number];

const METRE = 1 / 5;
const CENTRE_X = 0.1; // m : milieu entre l'arrière de la remorque et le pare-chocs
const CENTRE_Y = 2.0; // m : mi-hauteur du camion
const versDessin = ([x, y, z]: V): V => [(x - CENTRE_X) * METRE, -(y - CENTRE_Y) * METRE, z * METRE];

const RAYON_ROUE = 0.6; // m (un peu plus grandes qu'en vrai, pour qu'on les lise)
const VITESSE = 4; // m/s : la route défile et les roues tournent en accord
const DEMI_ROUTE = 14; // m de route visible de part et d'autre du centre

/** Paramètres d'animation, en unités de dessin et en millisecondes. */
export const ANIMATION_CAMION = {
  vitesseRoute: (VITESSE * METRE) / 1000,
  vitesseRoue: VITESSE / RAYON_ROUE / 1000,
  demiRoute: DEMI_ROUTE * METRE,
};

/** Coins de la boîte qui contient la carrosserie (unités de dessin), pour les tests. */
const COIN_A = versDessin([-8.6, 0, -1.7]);
const COIN_B = versDessin([8.8, 4.1, 1.7]);
export const ENCOMBREMENT_CAMION = {
  min: COIN_A.map((v, i) => Math.min(v, COIN_B[i])) as V,
  max: COIN_A.map((v, i) => Math.max(v, COIN_B[i])) as V,
};

const TEINTE_PHARE = ["#ffcf6b", "#ffb829", "#ffcf6b"];
const TEINTE_VITRE = ["#5aa9ff", "#c4b1ff", "#a084ff"];

type Piece = {
  masse: number;
  tirer: (alea: () => number) => V;
  teintes?: string[];
  alpha?: number;
};

/** Opacité des parties cachées (côté opposé, dessous, arrière) : on les devine à peine. */
const CACHE = 0.2;

/** Toutes les pièces de la carrosserie, chacune avec sa « masse » (son nombre relatif de particules). */
function pieces(): Piece[] {
  const liste: Piece[] = [];
  const DENSITE_ARETE = 1; // particules relatives par mètre d'arête
  const DENSITE_FACE = 1; // particules relatives par m² de face

  const arete = (a: V, b: V, poids = 1, extra: Partial<Piece> = {}) => {
    const longueur = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    liste.push({
      masse: longueur * DENSITE_ARETE * poids,
      tirer: (alea) => {
        const t = alea();
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      },
      ...extra,
    });
  };

  /** Parallélogramme a → b, a → d. */
  const face = (a: V, b: V, d: V, poids = 1, extra: Partial<Piece> = {}) => {
    const u: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v: V = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const aire = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    liste.push({
      masse: aire * DENSITE_FACE * poids,
      tirer: (alea) => {
        const s = alea();
        const t = alea();
        return [a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t, a[2] + u[2] * s + v[2] * t];
      },
      ...extra,
    });
  };

  /**
   * Boîte alignée sur les axes. Le camion est vu de trois quarts avant, d'un
   * peu plus haut : l'avant (x max), le côté proche (z max) et le dessus se
   * voient ; le reste est atténué.
   */
  const boite = (
    [x0, x1]: [number, number],
    [y0, y1]: [number, number],
    [z0, z1]: [number, number],
    faces: Partial<Record<"avant" | "arriere" | "haut" | "proche" | "loin", number>>,
    poidsAretes = 1,
  ) => {
    const vue = (visible: boolean) => (visible ? {} : { alpha: CACHE });
    for (const y of [y0, y1]) for (const z of [z0, z1]) arete([x0, y, z], [x1, y, z], poidsAretes, vue(y === y1 || z === z1));
    for (const x of [x0, x1]) for (const z of [z0, z1]) arete([x, y0, z], [x, y1, z], poidsAretes, vue(x === x1 || z === z1));
    for (const x of [x0, x1]) for (const y of [y0, y1]) arete([x, y, z0], [x, y, z1], poidsAretes, vue(x === x1 || y === y1));
    if (faces.avant) face([x1, y0, z0], [x1, y1, z0], [x1, y0, z1], faces.avant);
    if (faces.arriere) face([x0, y0, z0], [x0, y1, z0], [x0, y0, z1], faces.arriere, vue(false));
    if (faces.haut) face([x0, y1, z0], [x1, y1, z0], [x0, y1, z1], faces.haut);
    if (faces.proche) face([x0, y0, z1], [x1, y0, z1], [x0, y1, z1], faces.proche);
    if (faces.loin) face([x0, y0, z0], [x1, y0, z0], [x0, y1, z0], faces.loin, vue(false));
  };

  /** Petit amas de particules sur une face avant (phares). */
  const amas = (centre: V, rayon: number, masse: number, teintes: string[]) => {
    liste.push({
      masse,
      tirer: (alea) => {
        const a = alea() * Math.PI * 2;
        const r = Math.sqrt(alea()) * rayon;
        return [centre[0], centre[1] + Math.sin(a) * r, centre[2] + Math.cos(a) * r];
      },
      teintes,
      alpha: 1,
    });
  };

  /** Arc de cercle dans un plan z constant (garde-boue). */
  const arc = (cx: number, cy: number, z: number, rayon: number, de: number, a: number, poids = 1, extra: Partial<Piece> = {}) => {
    liste.push({
      masse: rayon * Math.abs(a - de) * DENSITE_ARETE * poids,
      tirer: (alea) => {
        const t = de + (a - de) * alea();
        return [cx + Math.cos(t) * rayon, cy + Math.sin(t) * rayon, z];
      },
      ...extra,
    });
  };

  // ---------- Semi-remorque : fourgon de 13,4 m, plus haut que la cabine ----------
  const H = 4.0;
  const BAS = 1.45; // plancher un peu haut : on voit bien les roues dessous
  boite([-8.4, 5.0], [BAS, H], [-1.27, 1.27], { proche: 1, haut: 0.7, avant: 0.8, loin: 0.25, arriere: 0.3 }, 1.7);
  // Raidisseurs de la caisse, côté visible.
  for (const x of [-5.7, -3.0, -0.3, 2.4]) arete([x, BAS, 1.27], [x, H, 1.27], 0.45);
  // Barre anti-encastrement entre les roues.
  arete([-3.5, 0.7, 1.22], [2.9, 0.7, 1.22], 0.8);

  // ---------- Tracteur à cabine avancée, un peu plus bas que la remorque ----------
  const C = { x: [6.05, 8.45] as [number, number], y: [1.3, 3.55] as [number, number], z: [-1.25, 1.25] as [number, number] };
  boite(C.x, C.y, C.z, { haut: 0.9, loin: 0.25 }, 2);
  // Face avant : calandre en bas, pare-brise encadré en haut.
  face([8.45, 1.3, -1.25], [8.45, 2.35, -1.25], [8.45, 1.3, 1.25], 1.4);
  face([8.45, 2.45, -1.08], [8.45, 3.4, -1.08], [8.45, 2.45, 1.08], 0.7, { teintes: TEINTE_VITRE, alpha: 0.7 });
  for (const y of [2.45, 3.4]) arete([8.47, y, -1.08], [8.47, y, 1.08], 1.6);
  for (const z of [-1.08, 1.08]) arete([8.47, 2.45, z], [8.47, 3.4, z], 1.6);
  for (const y of [1.55, 1.8, 2.05]) arete([8.48, y, -0.8], [8.48, y, 0.8], 0.8);
  // Côté visible : portière et sa vitre.
  face([6.05, 1.3, 1.25], [8.45, 1.3, 1.25], [6.05, 2.45, 1.25], 1.3);
  face([6.05, 2.45, 1.25], [7.3, 2.45, 1.25], [6.05, 3.55, 1.25], 1.3);
  face([7.3, 2.45, 1.25], [8.35, 2.45, 1.25], [7.3, 3.35, 1.25], 0.8, { teintes: TEINTE_VITRE, alpha: 0.7 });
  arete([7.3, 2.45, 1.26], [8.35, 2.45, 1.26], 1.5);
  arete([7.3, 2.45, 1.26], [7.3, 3.35, 1.26], 1.5);
  arete([7.15, 1.35, 1.26], [7.15, 3.45, 1.26], 0.9);
  // Pare-chocs et phares, sous la cabine.
  boite([8.25, 8.6], [0.6, 1.3], [-1.2, 1.2], { avant: 1.6 }, 1.2);
  for (const z of [-0.88, 0.88]) amas([8.62, 0.98, z], 0.15, 2.4, TEINTE_PHARE);
  // Rétroviseurs.
  for (const s of [-1, 1]) {
    const vue = s > 0 ? {} : { alpha: CACHE * 2 };
    arete([8.35, 3.1, 1.25 * s], [8.58, 3.1, 1.62 * s], 1.6, vue);
    face([8.58, 2.3, 1.5 * s], [8.58, 3.2, 1.5 * s], [8.58, 2.3, 1.68 * s], 4, vue);
  }
  // Garde-boue des roues du tracteur.
  arc(7.45, RAYON_ROUE, 1.26, 0.8, 0, Math.PI, 1.6);
  arc(4.2, RAYON_ROUE, 1.26, 0.8, Math.PI * 0.1, Math.PI * 0.9, 1.2);

  return liste;
}

/** Les roues : (position x de l'essieu, z extérieur, z intérieur), des deux côtés. */
const ROUES: [number, number, number][] = [
  [7.45, 1.22, 0.92], // essieu avant du tracteur
  [4.2, 1.22, 0.66], // essieu moteur (roues jumelées)
  [-4.3, 1.24, 0.72], // essieux de la remorque
  [-5.6, 1.24, 0.72],
  [-6.9, 1.24, 0.72],
];

function bruit(alea: () => number, amplitude: number) {
  return (alea() + alea() + alea() - 1.5) * amplitude;
}

function choisir<T extends { masse: number }>(liste: T[], total: number, alea: () => number): T {
  let r = alea() * total;
  for (const p of liste) {
    r -= p.masse;
    if (r <= 0) return p;
  }
  return liste[liste.length - 1];
}

/**
 * Les points du camion, de ses roues, de la route et de la poussière autour.
 * `alea` permet des tirages reproductibles (tests).
 */
export function creerCamion(nombre: number, alea: () => number = Math.random): PointCamion[] {
  const res: PointCamion[] = [];
  const nCarrosserie = Math.round(nombre * 0.6);
  const nRoues = Math.round(nombre * 0.2);
  const nRoute = Math.round(nombre * 0.13);
  const nPoussiere = Math.max(0, nombre - nCarrosserie - nRoues - nRoute);

  const point = (genre: number, p: V, extra: Partial<PointCamion> = {}): PointCamion => {
    const [x, y, z] = versDessin(p);
    return { genre, x, y, z, essieuX: 0, essieuY: 0, distance: 0, angle: 0, alpha: 1, ...extra };
  };

  // Carrosserie.
  const liste = pieces();
  const total = liste.reduce((s, p) => s + p.masse, 0);
  for (let i = 0; i < nCarrosserie; i++) {
    const piece = choisir(liste, total, alea);
    const [x, y, z] = piece.tirer(alea);
    const teinte = piece.teintes ? piece.teintes[Math.floor(alea() * piece.teintes.length)] : undefined;
    res.push(point(CARROSSERIE, [x + bruit(alea, 0.03), y + bruit(alea, 0.03), z + bruit(alea, 0.03)], { teinte, alpha: piece.alpha ?? 1 }));
  }

  // Roues : un pneu bien net, trois rayons (on les voit tourner) et le moyeu.
  // Les roues du côté caché, à peine devinées, n'ont qu'un quart des particules.
  const roues = ROUES.flatMap(([x, zExt, zInt]) => [
    { x, zExt, zInt, cote: 1, poids: 1 },
    { x, zExt, zInt, cote: -1, poids: 0.15 },
  ]);
  const poidsTotal = roues.reduce((t, r) => t + r.poids, 0);
  let cumul = 0;
  for (const roue of roues) {
    const n = Math.round((nRoues * (cumul + roue.poids)) / poidsTotal) - Math.round((nRoues * cumul) / poidsTotal);
    cumul += roue.poids;
    const [ex, ey] = versDessin([roue.x, RAYON_ROUE, 0]);
    for (let k = 0; k < n; k++) {
      const tirage = alea();
      let distance = RAYON_ROUE;
      let angle = alea() * Math.PI * 2;
      let z = roue.zExt;
      if (tirage < 0.6) distance = RAYON_ROUE; // flanc extérieur du pneu
      else if (tirage < 0.68) z = roue.zInt + (roue.zExt - roue.zInt) * alea(); // bande de roulement
      else if (tirage < 0.92) {
        angle = (Math.floor(alea() * 3) * Math.PI * 2) / 3;
        distance = RAYON_ROUE * (0.18 + alea() * 0.62);
      } else distance = RAYON_ROUE * 0.12; // moyeu
      res.push({
        genre: ROUE,
        x: ex + Math.cos(angle) * distance * METRE,
        y: ey + Math.sin(angle) * distance * METRE,
        z: z * roue.cote * METRE,
        essieuX: ex,
        essieuY: ey,
        distance: (distance + bruit(alea, 0.01)) * METRE,
        angle,
        alpha: roue.cote > 0 ? 1 : CACHE,
      });
    }
  }

  // Route : ligne continue au loin, ligne pointillée devant, quelques reflets sur l'asphalte.
  // (x compté depuis le centre du camion, pour rester dans la bande qui défile)
  for (let i = 0; i < nRoute; i++) {
    const tirage = alea();
    let x = (alea() * 2 - 1) * DEMI_ROUTE;
    let z: number;
    let alpha = 0.85;
    if (tirage < 0.36) z = -2.1;
    else if (tirage < 0.82) {
      // tirets de 3 m tous les 7 m
      x = -DEMI_ROUTE + Math.floor(alea() * 4) * 7 + alea() * 3;
      z = 2.1;
    } else {
      z = (alea() * 2 - 1) * 2.0;
      alpha = 0.35;
    }
    res.push(point(ROUTE, [CENTRE_X + x, bruit(alea, 0.02), z + bruit(alea, 0.03)], { alpha }));
  }

  // Poussière qui file le long du camion.
  for (let i = 0; i < nPoussiere; i++) {
    res.push(point(POUSSIERE, [CENTRE_X + (alea() * 2 - 1) * DEMI_ROUTE, alea() * 7, (alea() * 2 - 1) * 6], { alpha: 0.35 }));
  }
  return res;
}
