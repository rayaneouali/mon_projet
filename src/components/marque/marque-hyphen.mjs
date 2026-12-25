/**
 * Le symbole de HYPHEN (« trait d'union »), partagé par le logo de l'appli et le
 * générateur d'icônes : un camion qui se lit aussi comme un H. La remorque et la
 * cabine sont les deux montants ; le trait d'union ambre les relie.
 * Cadre utile : x 3 → 62, y 9 → 51,8.
 */
export const CADRE = "2 8 61 45";

/** Dégradé de la marque, violet → vert. */
export const DEGRADE = [
  [0, "#a084ff"],
  [0.55, "#8052ff"],
  [1, "#15846e"],
];

export const REMORQUE = "M6 10H23a3 3 0 0 1 3 3V46H21.43A7 7 0 0 0 7.57 46H3V13a3 3 0 0 1 3-3Z";
export const CABINE =
  "M42.5 13a3 3 0 0 1 3-3H51.6a3 3 0 0 1 2.7 1.7L61.4 26.3a6 6 0 0 1 .6 2.6V46H59.93A7 7 0 0 0 46.07 46H42.5ZM47.3 15.5V26H56.1L51.1 15.5Z";
export const ROUES = [
  [14.5, 47],
  [53, 47],
];
export const RAYON_ROUE = 4.8;
export const TRAIT = { x: 28.3, y: 24.2, width: 11.9, height: 7, rx: 1.6 };
export const COULEUR_TRAIT = "#ffb829";

/** Le symbole en SVG brut (icônes). `id` : identifiant du dégradé. */
export function symboleSvg(id = "hyphen") {
  const arrets = DEGRADE.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");
  const roues = ROUES.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${RAYON_ROUE}"/>`).join("");
  const t = TRAIT;
  return `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="6" y1="10" x2="60" y2="54">${arrets}</linearGradient></defs><g fill="url(#${id})" fill-rule="evenodd"><path d="${REMORQUE}"/><path d="${CABINE}"/>${roues}</g><rect x="${t.x}" y="${t.y}" width="${t.width}" height="${t.height}" rx="${t.rx}" fill="${COULEUR_TRAIT}"/>`;
}
