"use client";

import { useEffect, useId, useRef } from "react";
import { clsx } from "clsx";
import { ENCRE, ETINCELLE, PARAPHE, TRAITS, VUE } from "./trace-signature";

/**
 * La signature manuscrite de l'auteur, vivante :
 *  - elle s'écrit toute seule, trait après trait, avec une plume lumineuse
 *    (l'encre n'apparaît que là où la plume est passée) puis le paraphe et
 *    l'étincelle ambre du logo en point final ;
 *  - une lumière suit le pointeur et fait briller l'encre sous lui ;
 *  - au survol, un reflet parcourt toute la signature ;
 *  - un clic (ou une touche) la fait réécrire.
 *
 * Tout se passe hors de React (attributs SVG modifiés dans une boucle
 * d'animation qui s'arrête dès que plus rien ne bouge). « Réduire les
 * animations » : la signature est affichée d'emblée, sans écriture ni reflet.
 */

type Proprietes = {
  className?: string;
  /** Opacité de l'encre au repos. */
  encre?: number;
  /** Opacité de l'encre sous la lumière (plume, pointeur, reflet). */
  lumiere?: number;
  /** Attente avant d'écrire, en millisecondes. */
  delai?: number;
  /** Affiche « Designed by » au-dessus. */
  legende?: boolean;
};

const VITESSE = 1000; // unités de tracé par seconde
const LEVER_DE_PLUME = 150; // ms entre deux traits
const EFFACEMENT = 320; // ms avant de réécrire
const RAYON_LUMIERE = 85; // en unités de tracé
const REFLET_LONGUEUR = 70;
const REFLET_VITESSE = 2400;
const REFLET_REPOS = 2600; // ms entre deux reflets

const limiter = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const douceur = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;

export function SignatureVivante({ className, encre = 0.5, lumiere = 1, delai = 0, legende = false }: Proprietes) {
  const id = "signature" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const refSvg = useRef<SVGSVGElement>(null);
  const refCadre = useRef<HTMLButtonElement>(null);
  const refCommandes = useRef<{ rejouer: () => void; reflet: () => void } | null>(null);

  useEffect(() => {
    if (!refSvg.current || !refCadre.current) return;
    const svg: SVGSVGElement = refSvg.current;
    const cadre: HTMLElement = refCadre.current;

    const groupeEncre = svg.querySelector<SVGGElement>("[data-encre]")!;
    const plume = svg.querySelector<SVGGElement>("[data-plume]")!;
    const degradeLumiere = svg.querySelector<SVGRadialGradientElement>("[data-lumiere-degrade]")!;
    const zoneLumiere = svg.querySelector<SVGRectElement>("[data-lumiere-zone]")!;
    const traits = Array.from(svg.querySelectorAll<SVGPathElement>("[data-trait]"));
    const reflets = Array.from(svg.querySelectorAll<SVGPathElement>("[data-reflet]"));
    const masque = groupeEncre.getAttribute("mask") ?? "";
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ----- Chronologie de l'écriture (calculée quand la signature devient visible) -----
    let longueurs: number[] = [];
    const debuts: number[] = [];
    const durees: number[] = [];
    let dureeEcriture = 0;
    let longueurTotale = 0;

    function preparer() {
      if (longueurs.length) return;
      longueurs = traits.map((t) => t.getTotalLength());
      let curseur = 0;
      longueurs.forEach((l, i) => {
        const paraphe = i === longueurs.length - 1;
        debuts.push(curseur);
        durees.push((l / (paraphe ? VITESSE * 1.35 : VITESSE)) * 1000);
        curseur += durees[i] + LEVER_DE_PLUME;
      });
      dureeEcriture = curseur - LEVER_DE_PLUME;
      longueurTotale = longueurs.reduce((total, l) => total + l, 0);
      traits.forEach((t, i) => (t.style.strokeDasharray = `${longueurs[i]} ${longueurs[i] + 40}`));
      reflets.forEach((t, i) => (t.style.strokeDasharray = `${REFLET_LONGUEUR} ${longueurs[i] + REFLET_LONGUEUR * 2}`));
    }

    // ----- État -----
    let etat: "attente" | "effacement" | "ecriture" | "repos" = "attente";
    let debutPhase = 0;
    let debutReflet = -1;
    let dernierReflet = -Infinity;
    const pointeur = { x: 0, y: 0, actif: false, dedans: false };
    const lumiereCible = { x: 0, y: 0, i: 0 };
    const lumiereActuelle = { x: VUE.x + VUE.largeur / 2, y: 0, i: 0 };
    let animation = 0;

    const masquerEncre = () => traits.forEach((t, i) => (t.style.strokeDashoffset = String(longueurs[i])));
    const etape = (texte: string) => svg.setAttribute("data-etat", texte);

    function terminer() {
      traits.forEach((t) => (t.style.strokeDashoffset = "0"));
      // Plus de masque : les moindres recoins de l'encre apparaissent.
      groupeEncre.removeAttribute("mask");
      groupeEncre.style.opacity = "1";
      plume.style.opacity = "0";
      etat = "repos";
      etape("signe");
    }

    function ecrire(ms: number) {
      let pointPlume: DOMPoint | null = null;
      let leve = true;
      for (let i = 0; i < traits.length; i++) {
        const f = limiter((ms - debuts[i]) / durees[i], 0, 1);
        const avance = longueurs[i] * douceur(f);
        traits[i].style.strokeDashoffset = String(longueurs[i] - avance);
        if (f > 0 && f < 1) {
          pointPlume = traits[i].getPointAtLength(avance);
          leve = false;
        } else if (f >= 1 && i < traits.length - 1 && ms < debuts[i + 1]) {
          // Entre deux traits : la plume se lève au bout du trait précédent.
          pointPlume = traits[i].getPointAtLength(longueurs[i]);
        }
      }
      if (pointPlume) {
        plume.setAttribute("transform", `translate(${pointPlume.x.toFixed(2)} ${pointPlume.y.toFixed(2)})`);
        lumiereCible.x = pointPlume.x;
        lumiereCible.y = pointPlume.y;
      }
      plume.style.opacity = leve ? "0.25" : "1";
      lumiereCible.i = 1;
    }

    function versTrace(clientX: number, clientY: number) {
      const r = svg.getBoundingClientRect();
      // Signature masquée (display: none sur cette taille d'écran) : rien à éclairer.
      if (r.width === 0 || r.height === 0) return null;
      return {
        x: VUE.x + ((clientX - r.left) / r.width) * VUE.largeur,
        y: VUE.y + ((clientY - r.top) / r.height) * VUE.hauteur,
        r,
      };
    }

    function image(maintenant: number) {
      animation = 0;
      let encore = false;

      if (etat === "effacement") {
        const f = (maintenant - debutPhase) / EFFACEMENT;
        groupeEncre.style.opacity = String(1 - limiter(f, 0, 1));
        if (f >= 1) {
          masquerEncre();
          groupeEncre.style.opacity = "1";
          etat = "ecriture";
          debutPhase = maintenant;
        }
        encore = true;
      }

      if (etat === "ecriture") {
        const ms = maintenant - debutPhase;
        if (ms >= dureeEcriture) terminer();
        else {
          ecrire(ms);
          encore = true;
        }
      }

      // Lumière : suit la plume pendant l'écriture, puis le pointeur.
      if (etat !== "ecriture") {
        const position = pointeur.actif ? versTrace(pointeur.x, pointeur.y) : null;
        if (position) {
          const { x, y, r } = position;
          const dx = Math.max(r.left - pointeur.x, 0, pointeur.x - r.right);
          const dy = Math.max(r.top - pointeur.y, 0, pointeur.y - r.bottom);
          const distance = Math.hypot(dx, dy);
          const dedans = distance === 0;
          if (dedans && !pointeur.dedans) lancerReflet(maintenant);
          pointeur.dedans = dedans;
          lumiereCible.x = x;
          lumiereCible.y = y;
          lumiereCible.i = dedans ? 1 : 0;
        } else lumiereCible.i = 0;
      }
      const vivacite = etat === "ecriture" ? 0.4 : 0.16;
      lumiereActuelle.x += (lumiereCible.x - lumiereActuelle.x) * vivacite;
      lumiereActuelle.y += (lumiereCible.y - lumiereActuelle.y) * vivacite;
      lumiereActuelle.i += (lumiereCible.i - lumiereActuelle.i) * 0.1;
      degradeLumiere.setAttribute("cx", lumiereActuelle.x.toFixed(1));
      degradeLumiere.setAttribute("cy", lumiereActuelle.y.toFixed(1));
      zoneLumiere.setAttribute("opacity", lumiereActuelle.i.toFixed(3));
      if (
        Math.abs(lumiereCible.i - lumiereActuelle.i) > 0.004 ||
        (lumiereActuelle.i > 0.01 && Math.hypot(lumiereCible.x - lumiereActuelle.x, lumiereCible.y - lumiereActuelle.y) > 0.3)
      )
        encore = true;

      // Reflet : un éclat qui parcourt la signature dans l'ordre d'écriture.
      if (debutReflet >= 0) {
        const tete = ((maintenant - debutReflet) / 1000) * REFLET_VITESSE;
        let depart = 0;
        reflets.forEach((t, i) => {
          const local = tete - depart;
          const visible = local > 0 && local < longueurs[i] + REFLET_LONGUEUR;
          t.style.strokeOpacity = visible ? "1" : "0";
          if (visible) t.style.strokeDashoffset = String(REFLET_LONGUEUR - local);
          depart += longueurs[i];
        });
        if (tete > longueurTotale + REFLET_LONGUEUR) {
          debutReflet = -1;
          reflets.forEach((t) => (t.style.strokeOpacity = "0"));
        } else encore = true;
      }

      if (encore) demander();
    }

    function demander() {
      if (!animation) animation = requestAnimationFrame(image);
    }

    function lancerReflet(maintenant = performance.now()) {
      if (reduit || etat !== "repos" || maintenant - dernierReflet < REFLET_REPOS) return;
      debutReflet = maintenant;
      dernierReflet = maintenant;
      demander();
    }

    function commencer() {
      if (etat !== "attente") return;
      preparer();
      if (reduit) {
        terminer();
        return;
      }
      groupeEncre.setAttribute("mask", masque);
      masquerEncre();
      groupeEncre.style.opacity = "1";
      etat = "ecriture";
      etape("ecriture");
      debutPhase = performance.now();
      demander();
    }

    function rejouer() {
      if (reduit || etat === "attente" || etat === "ecriture" || etat === "effacement") return;
      groupeEncre.setAttribute("mask", masque);
      traits.forEach((t) => (t.style.strokeDashoffset = "0"));
      etat = "effacement";
      etape("ecriture");
      debutPhase = performance.now();
      demander();
    }

    refCommandes.current = { rejouer, reflet: () => lancerReflet() };

    // ----- Pointeur -----
    const surMouvement = (e: PointerEvent) => {
      pointeur.x = e.clientX;
      pointeur.y = e.clientY;
      pointeur.actif = true;
      demander();
    };
    const surSortie = () => {
      pointeur.actif = false;
      pointeur.dedans = false;
      demander();
    };
    cadre.addEventListener("pointermove", surMouvement, { passive: true });
    cadre.addEventListener("pointerleave", surSortie);

    // ----- Départ : dès que la signature est à l'écran (jamais si elle est masquée) -----
    let minuterie = 0;
    const observateur = new IntersectionObserver(
      ([entree]) => {
        if (!entree.isIntersecting) return;
        observateur.disconnect();
        minuterie = window.setTimeout(commencer, delai);
      },
      { threshold: 0.5 },
    );
    observateur.observe(svg);

    return () => {
      cancelAnimationFrame(animation);
      window.clearTimeout(minuterie);
      observateur.disconnect();
      cadre.removeEventListener("pointermove", surMouvement);
      cadre.removeEventListener("pointerleave", surSortie);
      refCommandes.current = null;
    };
  }, [delai]);

  const trace = (
    <svg
      ref={refSvg}
      viewBox={`${VUE.x} ${VUE.y} ${VUE.largeur} ${VUE.hauteur}`}
      aria-hidden="true"
      focusable="false"
      data-etat="attente"
      className="signature-vivante block h-auto w-full overflow-visible"
      style={{ aspectRatio: `${VUE.largeur} / ${VUE.hauteur}` }}
    >
      <defs>
        <path id={`${id}-encre`} d={ENCRE} />
        <path id={`${id}-paraphe`} d={PARAPHE} />
        <linearGradient id={`${id}-degrade`} gradientUnits="userSpaceOnUse" x1={0} y1={-150} x2={540} y2={60}>
          <stop offset="0" stopColor="#a084ff" />
          <stop offset="0.55" stopColor="#8052ff" />
          <stop offset="1" stopColor="#1fa587" />
        </linearGradient>
        <linearGradient id={`${id}-vif`} gradientUnits="userSpaceOnUse" x1={0} y1={-150} x2={540} y2={60}>
          <stop offset="0" stopColor="#efe9ff" />
          <stop offset="0.5" stopColor="#c4b1ff" />
          <stop offset="1" stopColor="#6ff0c8" />
        </linearGradient>
        <radialGradient data-lumiere-degrade id={`${id}-halo`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={RAYON_LUMIERE}>
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-plume`}>
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.22" stopColor="#ffe3a3" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#a084ff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#8052ff" stopOpacity="0" />
        </radialGradient>
        <mask id={`${id}-ecriture`} maskUnits="userSpaceOnUse" x={VUE.x} y={VUE.y} width={VUE.largeur} height={VUE.hauteur}>
          {TRAITS.map((t, i) => (
            <path key={i} data-trait="" d={t.d} fill="none" stroke="#fff" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </mask>
        <mask id={`${id}-lumiere`} maskUnits="userSpaceOnUse" x={VUE.x} y={VUE.y} width={VUE.largeur} height={VUE.hauteur}>
          <rect data-lumiere-zone x={VUE.x} y={VUE.y} width={VUE.largeur} height={VUE.hauteur} fill={`url(#${id}-halo)`} opacity={0} />
          {TRAITS.map((t, i) => (
            <path key={i} data-reflet="" d={t.d} fill="none" stroke="#fff" strokeWidth={16} strokeLinecap="round" strokeOpacity={0} />
          ))}
        </mask>
      </defs>

      {/* Masqué tant que le script n'a pas pris la main : pas de signature « déjà écrite » qui clignote. */}
      <g data-encre mask={`url(#${id}-ecriture)`} style={{ opacity: 0 }}>
        <g opacity={encre}>
          <use href={`#${id}-encre`} fill={`url(#${id}-degrade)`} />
          <use href={`#${id}-paraphe`} fill={`url(#${id}-degrade)`} />
        </g>
        <g mask={`url(#${id}-lumiere)`} opacity={lumiere}>
          <use href={`#${id}-encre`} fill={`url(#${id}-vif)`} />
          <use href={`#${id}-paraphe`} fill={`url(#${id}-vif)`} />
        </g>
      </g>
      <g data-plume className="signature-plume" style={{ opacity: 0 }}>
        <circle r={12} fill={`url(#${id}-plume)`} />
        <circle r={1.6} fill="#fff" />
      </g>
      <path className="signature-etincelle" d={ETINCELLE.d} fill="#ffb829" />
    </svg>
  );

  return (
    <button
      ref={refCadre}
      type="button"
      onClick={() => refCommandes.current?.rejouer()}
      onPointerEnter={() => refCommandes.current?.reflet()}
      onFocus={() => refCommandes.current?.reflet()}
      aria-label="Signature de Rayane, l'auteur de l'application : rejouer l'écriture"
      title="Rejouer la signature"
      className={clsx(
        "group relative block cursor-pointer select-none rounded-2xl text-left outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-iris/50 focus-visible:ring-offset-4 focus-visible:ring-offset-vide",
        className,
      )}
    >
      {legende && (
        <span className="mb-1 block text-[0.6rem] font-medium uppercase tracking-[0.32em] text-[#55555c] transition-colors duration-500 group-hover:text-cendre">
          Designed by
        </span>
      )}
      {trace}
    </button>
  );
}
