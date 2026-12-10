"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";
import { clsx } from "clsx";
import { DEGRADE_RAYON, TRACE_RAYN } from "./RaynStudio";

/**
 * Le logo RAYN STUDIO, vivant : « designed by RAYN STUDIO » qui se dessine.
 *  - le R se trace à la plume lumineuse (le fût, la panse, puis le rayon), le
 *    pixel ambre éclot en lâchant une gerbe de triangles (ceux du décor du site)
 *    et les lettres apparaissent une à une ;
 *  - un halo violet suit le pointeur et l'éclaire ;
 *  - au survol, une vague de lumière parcourt les lettres ;
 *  - en mode « bloc », un clic (ou une touche) le fait redessiner.
 *
 * Mode « fond » : posé derrière le contenu, jamais cliquable ; il écoute le
 * pointeur sur toute la fenêtre et s'allume quand on s'en approche.
 *
 * Tout se passe hors de React (attributs modifiés dans une boucle d'animation
 * qui s'arrête dès que plus rien ne bouge). « Réduire les animations » : le
 * logo est affiché d'emblée, sans tracé ni gerbe.
 */

type Proprietes = {
  mode?: "fond" | "bloc";
  className?: string;
  /** Attente avant de dessiner, en millisecondes. */
  delai?: number;
  /** Mode fond : opacité au repos ; le logo s'allume quand le pointeur approche. */
  repos?: number;
};

/** Le chemin de la plume dans le repère 48 × 48 du monogramme, et la largeur d'encre de chaque trait. */
const TRAITS = [
  { d: "M12.5 7V41", largeur: 7.8 }, // le fût
  { d: "M16 10.5H20A7 7 0 0 1 20 24.5H16", largeur: 8.6 }, // la panse
  { d: "M22.75 28L31.25 41", largeur: 9.5 }, // le rayon
];
const DUREES = [240, 400, 260]; // ms par trait
/** Le centre du pixel ambre, d'où partent les gerbes (repère 48 × 48). */
const CENTRE_PIXEL = { x: TRACE_RAYN.pixel.x + TRACE_RAYN.pixel.cote / 2, y: TRACE_RAYN.pixel.y + TRACE_RAYN.pixel.cote / 2 };
const LEVER_DE_PLUME = 70; // ms entre deux traits
const EFFACEMENT = 260; // ms avant de redessiner
const PORTEE_POINTEUR = 170; // px : distance à laquelle le logo s'allume (mode fond)
const ECLAT_REPOS = 2400; // ms entre deux vagues de lumière
const LETTRES = ["R", "A", "Y", "N"];
const LETTRES_STUDIO = ["S", "T", "U", "D", "I", "O"];
// Les couleurs des triangles du décor (champ de particules).
const PALETTE = ["#8052ff", "#a084ff", "#a084ff", "#c4b1ff", "#ffb829", "#ffcf6b", "#15846e", "#3ddcab", "#5aa9ff", "#ff5fd2"];

const limiter = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const douceur = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;

type Etincelle = { x: number; y: number; vx: number; vy: number; angle: number; rotation: number; taille: number; couleur: string; vie: number; age: number };

export function LogoVivant({ mode = "bloc", className, delai = 0, repos = 0.45 }: Proprietes) {
  const id = "raynv" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const refRacine = useRef<HTMLButtonElement & HTMLDivElement>(null);
  const refCommandes = useRef<{ rejouer: () => void; eclat: () => void } | null>(null);

  useEffect(() => {
    if (!refRacine.current) return;
    const racine: HTMLElement = refRacine.current;
    const svg = racine.querySelector<SVGSVGElement>("[data-symbole]")!;
    const encre = svg.querySelector<SVGGElement>("[data-encre]")!;
    const traits = Array.from(svg.querySelectorAll<SVGPathElement>("[data-trait]"));
    const plume = svg.querySelector<SVGGElement>("[data-plume]")!;
    const pixel = svg.querySelector<SVGRectElement>("[data-pixel]")!;
    const halo = racine.querySelector<HTMLElement>("[data-halo]")!;
    const toile = racine.querySelector<HTMLCanvasElement>("[data-etincelles]")!;
    const pinceau = toile.getContext("2d");
    const masque = encre.getAttribute("mask") ?? "";
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fond = mode === "fond";

    // ----- Chronologie du tracé -----
    let longueurs: number[] = [];
    const debuts: number[] = [];
    let dureeTrace = 0;
    function preparer() {
      if (longueurs.length) return;
      longueurs = traits.map((t) => t.getTotalLength());
      let curseur = 0;
      DUREES.forEach((duree) => {
        debuts.push(curseur);
        curseur += duree + LEVER_DE_PLUME;
      });
      dureeTrace = curseur - LEVER_DE_PLUME;
      traits.forEach((t, i) => (t.style.strokeDasharray = `${longueurs[i]} ${longueurs[i] + 10}`));
    }

    // ----- État -----
    let etat: "attente" | "effacement" | "trace" | "repos" = "attente";
    let debutPhase = 0;
    let animation = 0;
    let finEclat = 0;
    let dernierEclat = -Infinity;
    let etincelles: Etincelle[] = [];
    let derniereImage = 0;
    const pointeur = { x: 0, y: 0, actif: false, dedans: false };
    const lumiere = { cible: 0, actuelle: 0 };
    const etape = (texte: string) => racine.setAttribute("data-etat", texte);
    const masquerEncre = () => traits.forEach((t, i) => (t.style.strokeDashoffset = String(longueurs[i])));

    // ----- Gerbes de triangles, tirées du pixel -----
    function dimensionnerToile() {
      const r = toile.getBoundingClientRect();
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      toile.width = Math.max(1, Math.round(r.width * ratio));
      toile.height = Math.max(1, Math.round(r.height * ratio));
      pinceau?.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    function gerbe(nombre: number, force: number) {
      if (reduit || !pinceau) return;
      const t = toile.getBoundingClientRect();
      const s = svg.getBoundingClientRect();
      if (s.width === 0 || t.width === 0) return;
      if (toile.width < 2) dimensionnerToile();
      const echelle = s.width / 48;
      const x = s.left - t.left + CENTRE_PIXEL.x * echelle;
      const y = s.top - t.top + CENTRE_PIXEL.y * echelle;
      for (let i = 0; i < nombre; i++) {
        // Surtout vers le haut et la droite, comme une étincelle qui s'échappe.
        const angle = -Math.PI / 2 + (Math.random() - 0.35) * Math.PI * 1.3;
        const vitesse = (40 + Math.random() * 110) * force;
        etincelles.push({
          x,
          y,
          vx: Math.cos(angle) * vitesse,
          vy: Math.sin(angle) * vitesse,
          angle: Math.random() * Math.PI * 2,
          rotation: (Math.random() - 0.5) * 6,
          taille: 1.6 + Math.random() * 2.4,
          couleur: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          vie: 650 + Math.random() * 650,
          age: 0,
        });
      }
      demander();
    }
    function dessinerEtincelles(dt: number) {
      if (!pinceau) return;
      const l = toile.width;
      const h = toile.height;
      pinceau.clearRect(0, 0, l, h);
      etincelles = etincelles.filter((e) => e.age < e.vie);
      for (const e of etincelles) {
        e.age += dt;
        const k = dt / 1000;
        e.x += e.vx * k;
        e.y += e.vy * k;
        e.vx *= 0.955;
        e.vy = e.vy * 0.955 + 18 * k; // les triangles retombent à peine
        e.angle += e.rotation * k;
        const alpha = 1 - e.age / e.vie;
        pinceau.globalAlpha = alpha * alpha;
        pinceau.strokeStyle = e.couleur;
        pinceau.lineWidth = 1;
        pinceau.beginPath();
        for (let k2 = 0; k2 < 3; k2++) {
          const a = e.angle + (k2 * 2 * Math.PI) / 3;
          const px = e.x + Math.cos(a) * e.taille;
          const py = e.y + Math.sin(a) * e.taille;
          if (k2 === 0) pinceau.moveTo(px, py);
          else pinceau.lineTo(px, py);
        }
        pinceau.closePath();
        pinceau.stroke();
      }
      pinceau.globalAlpha = 1;
    }

    // ----- Le tracé -----
    function eclore() {
      pixel.style.opacity = "1";
      svg.setAttribute("data-pixel", "");
      // relance l'animation d'éclosion
      void pixel.getBoundingClientRect();
      svg.setAttribute("data-pixel", "eclos");
      gerbe(16, 1);
    }
    function terminer() {
      traits.forEach((t) => (t.style.strokeDashoffset = "0"));
      encre.removeAttribute("mask"); // plus de masque : les moindres recoins apparaissent
      encre.style.opacity = "1";
      plume.style.opacity = "0";
      etat = "repos";
      etape("signe");
    }
    function tracer(ms: number) {
      let point: DOMPoint | null = null;
      let leve = true;
      for (let i = 0; i < traits.length; i++) {
        const f = limiter((ms - debuts[i]) / DUREES[i], 0, 1);
        const avance = longueurs[i] * douceur(f);
        traits[i].style.strokeDashoffset = String(longueurs[i] - avance);
        if (f > 0 && f < 1) {
          point = traits[i].getPointAtLength(avance);
          leve = false;
        } else if (f >= 1 && i < traits.length - 1 && ms < debuts[i + 1]) {
          point = traits[i].getPointAtLength(longueurs[i]);
        }
      }
      if (point) plume.setAttribute("transform", `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})`);
      plume.style.opacity = leve ? "0.35" : "1";
    }

    function image(maintenant: number) {
      animation = 0;
      const dt = derniereImage ? Math.min(50, maintenant - derniereImage) : 16;
      derniereImage = maintenant;
      let encore = false;

      if (etat === "effacement") {
        const f = (maintenant - debutPhase) / EFFACEMENT;
        encre.style.opacity = String(1 - limiter(f, 0, 1));
        pixel.style.opacity = String(1 - limiter(f, 0, 1));
        if (f >= 1) {
          commencerTrace(maintenant);
        }
        encore = true;
      }
      if (etat === "trace") {
        const ms = maintenant - debutPhase;
        if (ms >= dureeTrace) {
          terminer();
          eclore();
        } else {
          tracer(ms);
          encore = true;
        }
      }

      // Mode fond : le logo s'allume à l'approche du pointeur.
      if (fond) {
        const r = racine.getBoundingClientRect();
        if (pointeur.actif && r.width > 0) {
          const dx = Math.max(r.left - pointeur.x, 0, pointeur.x - r.right);
          const dy = Math.max(r.top - pointeur.y, 0, pointeur.y - r.bottom);
          const distance = Math.hypot(dx, dy);
          lumiere.cible = limiter(1 - distance / PORTEE_POINTEUR, 0, 1);
          const dedans = distance === 0;
          if (dedans && !pointeur.dedans) eclat();
          pointeur.dedans = dedans;
          halo.style.setProperty("--x", `${limiter(pointeur.x - r.left, 0, r.width)}px`);
          halo.style.setProperty("--y", `${limiter(pointeur.y - r.top, 0, r.height)}px`);
        } else lumiere.cible = 0;
        lumiere.actuelle += (lumiere.cible - lumiere.actuelle) * 0.12;
        racine.style.opacity = String(repos + (1 - repos) * lumiere.actuelle);
        halo.style.opacity = String(lumiere.actuelle * 0.9);
        if (Math.abs(lumiere.cible - lumiere.actuelle) > 0.003) encore = true;
      }

      if (finEclat && maintenant > finEclat) {
        racine.classList.remove("rayn-eclat");
        finEclat = 0;
      } else if (finEclat) encore = true;

      if (etincelles.length) {
        dessinerEtincelles(dt);
        encore = true;
      } else if (pinceau && toile.width > 1) pinceau.clearRect(0, 0, toile.width, toile.height);

      if (encore) demander();
      else derniereImage = 0;
    }
    function demander() {
      if (!animation) animation = requestAnimationFrame(image);
    }

    function commencerTrace(maintenant = performance.now()) {
      encre.setAttribute("mask", masque);
      masquerEncre();
      encre.style.opacity = "1";
      pixel.style.opacity = "0";
      svg.setAttribute("data-pixel", "");
      etat = "trace";
      etape("trace");
      debutPhase = maintenant;
      demander();
    }

    function commencer() {
      if (etat !== "attente") return;
      preparer();
      if (reduit) {
        terminer();
        pixel.style.opacity = "1";
        return;
      }
      dimensionnerToile();
      commencerTrace();
    }

    function rejouer() {
      if (reduit || etat === "attente" || etat === "trace" || etat === "effacement") return;
      encre.setAttribute("mask", masque);
      traits.forEach((t) => (t.style.strokeDashoffset = "0"));
      etat = "effacement";
      etape("efface");
      debutPhase = performance.now();
      demander();
    }

    function eclat() {
      const maintenant = performance.now();
      if (reduit || etat !== "repos" || maintenant - dernierEclat < ECLAT_REPOS) return;
      dernierEclat = maintenant;
      racine.classList.remove("rayn-eclat");
      void racine.offsetWidth; // relance l'animation CSS
      racine.classList.add("rayn-eclat");
      finEclat = maintenant + 1100;
      gerbe(7, 0.8);
    }

    refCommandes.current = { rejouer, eclat };

    // ----- Pointeur -----
    const surMouvement = (e: PointerEvent) => {
      pointeur.x = e.clientX;
      pointeur.y = e.clientY;
      pointeur.actif = true;
      if (!fond) {
        const r = racine.getBoundingClientRect();
        halo.style.setProperty("--x", `${e.clientX - r.left}px`);
        halo.style.setProperty("--y", `${e.clientY - r.top}px`);
        return;
      }
      demander();
    };
    const surSortie = () => {
      pointeur.actif = false;
      pointeur.dedans = false;
      demander();
    };
    const cible: Window | HTMLElement = fond ? window : racine;
    cible.addEventListener("pointermove", surMouvement as EventListener, { passive: true });
    if (fond) document.documentElement.addEventListener("pointerleave", surSortie);

    // ----- Départ : dès que le logo est à l'écran (jamais s'il est masqué) -----
    let minuterie = 0;
    const observateur = new IntersectionObserver(
      ([entree]) => {
        if (!entree.isIntersecting) return;
        observateur.disconnect();
        minuterie = window.setTimeout(commencer, delai);
      },
      { threshold: fond ? 0.1 : 0.6 },
    );
    observateur.observe(racine);
    const observateurTaille = new ResizeObserver(() => dimensionnerToile());
    observateurTaille.observe(toile);

    return () => {
      cancelAnimationFrame(animation);
      window.clearTimeout(minuterie);
      observateur.disconnect();
      observateurTaille.disconnect();
      cible.removeEventListener("pointermove", surMouvement as EventListener);
      document.documentElement.removeEventListener("pointerleave", surSortie);
      refCommandes.current = null;
    };
  }, [mode, delai, repos]);

  const contenu = (
    <>
      {/* Halo violet qui suit le pointeur, derrière le logo. */}
      <span
        data-halo
        aria-hidden="true"
        className="rayn-halo pointer-events-none absolute -inset-x-28 -inset-y-16 -z-10"
      />
      {/* Les triangles qui s'échappent du pixel. */}
      <canvas data-etincelles aria-hidden="true" className="pointer-events-none absolute -left-20 -top-12 h-[calc(100%+6rem)] w-[calc(100%+10rem)]" />
      <span data-by className="font-normal">
        designed by
      </span>
      <span className="inline-flex items-center gap-[0.45em]">
        <svg data-symbole viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="h-[1.4em] w-[1.4em] shrink-0 overflow-visible">
          <defs>
            <linearGradient id={`${id}-rayon`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={DEGRADE_RAYON[0]} />
              <stop offset="1" stopColor={DEGRADE_RAYON[1]} />
            </linearGradient>
            <radialGradient id={`${id}-plume`}>
              <stop offset="0" stopColor="#fff" />
              <stop offset="0.25" stopColor="#ffe3a3" stopOpacity="0.95" />
              <stop offset="0.6" stopColor="#a084ff" stopOpacity="0.4" />
              <stop offset="1" stopColor="#8052ff" stopOpacity="0" />
            </radialGradient>
            <mask id={`${id}-trace`} maskUnits="userSpaceOnUse" x="-4" y="-4" width="56" height="56">
              {TRAITS.map((t) => (
                <path key={t.d} data-trait="" d={t.d} fill="none" stroke="#fff" strokeWidth={t.largeur} strokeLinecap="square" />
              ))}
            </mask>
          </defs>
          {/* Masqué tant que le script n'a pas pris la main : pas de logo « déjà dessiné » qui clignote. */}
          <g data-encre mask={`url(#${id}-trace)`} style={{ opacity: 0 }}>
            <path fill="currentColor" fillRule="evenodd" d={TRACE_RAYN.r} />
            <path className="rayn-rayon" fill={`url(#${id}-rayon)`} d={TRACE_RAYN.rayon} />
          </g>
          <rect
            data-pixel
            className="rayn-pixel"
            x={TRACE_RAYN.pixel.x}
            y={TRACE_RAYN.pixel.y}
            width={TRACE_RAYN.pixel.cote}
            height={TRACE_RAYN.pixel.cote}
            fill="#ffb829"
            style={{ opacity: 0 }}
          />
          <g data-plume style={{ opacity: 0 }} className="rayn-plume">
            <circle r={9} fill={`url(#${id}-plume)`} />
            <circle r={1.6} fill="#fff" />
          </g>
        </svg>
        <span className="inline-flex items-baseline gap-[0.42em] whitespace-nowrap">
          <span className="font-[750] tracking-[0.06em]">
            {LETTRES.map((l, i) => (
              <span key={i} data-lettre style={{ "--i": i } as CSSProperties}>
                {l}
              </span>
            ))}
          </span>
          <span className="-mr-[0.34em] text-[0.8em] font-normal tracking-[0.34em] opacity-75">
            {LETTRES_STUDIO.map((l, i) => (
              <span key={i} data-lettre style={{ "--i": i + LETTRES.length + 1 } as CSSProperties}>
                {l}
              </span>
            ))}
          </span>
        </span>
      </span>
    </>
  );

  const classes = "rayn-vivant relative isolate inline-flex select-none items-center gap-[0.65em] whitespace-nowrap leading-none";

  if (mode === "fond") {
    return (
      <div ref={refRacine} aria-hidden="true" data-etat="attente" className={clsx(classes, "pointer-events-none", className)} style={{ opacity: repos }}>
        {contenu}
      </div>
    );
  }

  return (
    <button
      ref={refRacine}
      type="button"
      data-etat="attente"
      onClick={() => refCommandes.current?.rejouer()}
      onPointerEnter={() => refCommandes.current?.eclat()}
      onFocus={() => refCommandes.current?.eclat()}
      aria-label="designed by RAYN STUDIO — rejouer l'animation du logo"
      title="Rejouer l'animation"
      className={clsx(
        classes,
        "rayn-vivant-bloc cursor-pointer rounded-full outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-iris/50 focus-visible:ring-offset-4 focus-visible:ring-offset-vide",
        className,
      )}
    >
      {contenu}
    </button>
  );
}
