/**
 * Génère les icônes de l'appli à partir du symbole (marque-hyphen.mjs) :
 *   src/app/icon.svg, src/app/apple-icon.png (180), public/icones/icone-192.png,
 *   icone-512.png et icone-masquable-512.png.
 * À relancer après une modification du dessin :  node scripts/generer-icones.mjs
 * (utilise Playwright pour convertir le SVG en PNG).
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { symboleSvg } from "../src/components/marque/marque-hyphen.mjs";

/** Le symbole centré dans un carré noir de 512, à l'échelle donnée. */
function icone({ echelle, arrondi }) {
  // Le dessin occupe 3 → 62 en largeur et 10 → 51,8 en hauteur.
  const x = (256 - 32.5 * echelle).toFixed(1);
  const y = (256 - 30.9 * echelle).toFixed(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${arrondi}" fill="#000"/><g transform="translate(${x} ${y}) scale(${echelle})">${symboleSvg()}</g></svg>\n`;
}

writeFileSync("src/app/icon.svg", icone({ echelle: 7.2, arrondi: 112 }));

// Playwright installé globalement : chargé par require (introuvable par import depuis ce dossier).
const { chromium } = createRequire(import.meta.url)("playwright");
const navigateur = await chromium.launch();
const page = await navigateur.newPage();
async function png(code, taille, chemin) {
  await page.setViewportSize({ width: taille, height: taille });
  await page.setContent(`<html><body style="margin:0;background:#000">${code.replace("<svg ", `<svg style="display:block" width="${taille}" height="${taille}" `)}</body></html>`);
  await page.screenshot({ path: chemin });
}
// Icônes d'écran d'accueil : carré plein (le téléphone arrondit lui-même les coins).
const plein = icone({ echelle: 6.1, arrondi: 0 });
await png(plein, 180, "src/app/apple-icon.png");
await png(plein, 192, "public/icones/icone-192.png");
await png(plein, 512, "public/icones/icone-512.png");
// Masquable : le dessin reste dans la zone sûre (cercle central de 80 %).
await png(icone({ echelle: 5, arrondi: 0 }), 512, "public/icones/icone-masquable-512.png");
await navigateur.close();
console.log("Icônes générées.");
