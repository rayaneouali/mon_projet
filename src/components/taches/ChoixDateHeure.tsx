"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { CalendarDays, Clock } from "lucide-react";
import { HEURES, jourAuClavier, libelleJour, minutesProposees, moisDefilants } from "@/lib/domaine/calendrier";
import { maintenant } from "@/lib/domaine/dates";

/**
 * Choix d'une date (et d'une heure) SANS clavier : un calendrier dont les mois
 * défilent, et deux colonnes qui défilent pour l'heure et les minutes.
 * Rien ne s'écrit à la main. Tout se fait au doigt, à la souris ou aux flèches.
 */
export function ChoixDateHeure({
  date,
  heure,
  surDate,
  surHeure,
  min,
  libelle,
  ouvertAuDepart = false,
  moisDeDepart,
  avant,
  apres,
}: {
  /** « 2027-01-15 », ou vide si rien n'est encore choisi. */
  date: string;
  /** « 08:30 ». Absent : on ne choisit qu'un jour. */
  heure?: string;
  surDate: (date: string) => void;
  surHeure?: (heure: string) => void;
  /** Premier jour possible. */
  min?: string;
  /** « de début », « de fin »… (pour les lecteurs d'écran). */
  libelle: string;
  ouvertAuDepart?: boolean;
  /** Mois affiché quand aucune date n'est choisie. */
  moisDeDepart?: string;
  /** Repère à gauche et bouton à droite de la ligne ; le calendrier, lui, prend toute la largeur. */
  avant?: React.ReactNode;
  apres?: React.ReactNode;
}) {
  const [ouvert, setOuvert] = useState<"date" | "heure" | null>(ouvertAuDepart ? "date" : null);
  const refZone = useRef<HTMLDivElement>(null);
  const avecHeure = heure !== undefined && surHeure !== undefined;

  // La zone qui s'ouvre doit être visible en entier dans le panneau.
  useEffect(() => {
    if (ouvert) refZone.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [ouvert]);

  const basculer = (zone: "date" | "heure") => setOuvert((o) => (o === zone ? null : zone));

  return (
    <div>
      <div className="flex items-center gap-2">
        {avant}
        <div className={clsx("grid min-w-0 flex-1 gap-2", avecHeure && "grid-cols-[minmax(0,1fr)_7.5rem] max-[380px]:grid-cols-[minmax(0,1fr)_5rem]")}>
          <Declencheur icone={<CalendarDays className="size-4" />} actif={ouvert === "date"} onClick={() => basculer("date")} libelle={`Date ${libelle}`}>
            {libelleJour(date, maintenant()) ?? <span className="text-cendre">Choisir un jour</span>}
          </Declencheur>
          {avecHeure && (
            <Declencheur icone={<Clock className="size-4" />} actif={ouvert === "heure"} onClick={() => basculer("heure")} libelle={`Heure ${libelle}`}>
              <span className="tabular-nums">{heure.replace(":", "h")}</span>
            </Declencheur>
          )}
        </div>
        {apres}
      </div>

      {ouvert && (
        <div ref={refZone} className="mt-2 scroll-my-4 overflow-hidden rounded-[18px] border border-white/10 bg-nuit-2 animate-fondu">
          {ouvert === "date" ? (
            <CalendrierDefilant
              date={date}
              min={min}
              moisDeDepart={moisDeDepart}
              libelle={libelle}
              choisir={(d) => {
                surDate(d);
                // Le jour choisi, on passe à l'heure.
                setOuvert(avecHeure ? "heure" : null);
              }}
            />
          ) : (
            avecHeure && <Heure heure={heure} surHeure={surHeure} libelle={libelle} terminer={() => setOuvert(null)} />
          )}
        </div>
      )}
    </div>
  );
}

function Declencheur({
  icone,
  actif,
  onClick,
  libelle,
  children,
}: {
  icone: React.ReactNode;
  actif: boolean;
  onClick: () => void;
  libelle: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={actif}
      aria-label={libelle}
      className={clsx("champ flex items-center gap-2.5 text-left max-[380px]:px-3", actif && "border-iris bg-nuit-3")}
    >
      <span className="shrink-0 text-cendre max-[380px]:hidden">{icone}</span>
      <span className="truncate first-letter:uppercase">{children}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Calendrier : les mois défilent de haut en bas                       */
/* ------------------------------------------------------------------ */

const JOURS = ["L", "M", "M", "J", "V", "S", "D"];

function CalendrierDefilant({
  date,
  min,
  moisDeDepart,
  libelle,
  choisir,
}: {
  date: string;
  min?: string;
  moisDeDepart?: string;
  libelle: string;
  choisir: (date: string) => void;
}) {
  const aujourdhui = maintenant().toFormat("yyyy-LL-dd");
  const depart = date || moisDeDepart || aujourdhui;
  const mois = useMemo(() => moisDefilants(maintenant(), depart), [depart]);
  const refListe = useRef<HTMLDivElement>(null);
  /** Le jour qui reçoit le focus avec Tab (un seul arrêt pour tout le calendrier). */
  const [curseur, setCurseur] = useState(depart);

  // À l'ouverture : directement sur le mois choisi.
  const departInitial = useRef(depart);
  useLayoutEffect(() => {
    const liste = refListe.current;
    const cible = liste?.querySelector<HTMLElement>(`[data-mois="${departInitial.current.slice(0, 7)}"]`);
    if (liste && cible) liste.scrollTop = cible.offsetTop;
  }, []);

  const auClavier = (e: React.KeyboardEvent) => {
    const suivant = jourAuClavier(curseur, e.key);
    if (!suivant) return;
    e.preventDefault();
    const bouton = refListe.current?.querySelector<HTMLButtonElement>(`[data-jour="${suivant}"]`);
    if (!bouton || bouton.disabled) return;
    setCurseur(suivant);
    bouton.focus({ preventScroll: true });
    bouton.scrollIntoView({ block: "nearest" });
  };

  return (
    <div>
      <div className="grid grid-cols-7 border-b border-white/[0.07] px-3 py-2 text-center text-[0.68rem] font-medium text-cendre" aria-hidden="true">
        {JOURS.map((j, i) => (
          <span key={i}>{j}</span>
        ))}
      </div>
      <div
        ref={refListe}
        onKeyDown={auClavier}
        role="group"
        aria-label={`Calendrier : date ${libelle}`}
        className="relative h-[19rem] overflow-y-auto overscroll-contain px-3 pb-3"
      >
        {mois.map((m) => (
          <section key={m.cle} data-mois={m.cle} aria-label={m.libelle}>
            <h4 className="sticky top-0 z-10 -mx-3 bg-nuit-2/95 px-4 py-2.5 text-sm font-medium text-white backdrop-blur first-letter:uppercase">{m.libelle}</h4>
            <div className="grid grid-cols-7 gap-y-1">
              {m.jours.map((j, i) => {
                const choisi = j === date;
                return (
                  <button
                    key={j}
                    type="button"
                    data-jour={j}
                    disabled={min !== undefined && j < min}
                    tabIndex={j === curseur ? 0 : -1}
                    aria-pressed={choisi}
                    aria-current={j === aujourdhui ? "date" : undefined}
                    aria-label={`${i + 1} ${m.libelle}`}
                    onClick={() => choisir(j)}
                    style={i === 0 ? { gridColumnStart: m.decalage + 1 } : undefined}
                    className={clsx(
                      "mx-auto flex aspect-square w-full max-w-10 items-center justify-center rounded-full text-[0.95rem] tabular-nums transition-colors disabled:cursor-not-allowed disabled:text-white/20",
                      choisi
                        ? "bg-iris font-medium text-white"
                        : j === aujourdhui
                          ? "border border-iris-vif/70 text-white hover:bg-white/10"
                          : "text-brume enabled:hover:bg-white/10 enabled:hover:text-white",
                    )}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Heure : deux colonnes qui défilent                                  */
/* ------------------------------------------------------------------ */

function Heure({ heure, surHeure, libelle, terminer }: { heure: string; surHeure: (h: string) => void; libelle: string; terminer: () => void }) {
  const [h, m] = heure.split(":");
  // Fixées à l'ouverture : une minute inhabituelle (08:07) reste dans la liste même après un essai.
  const [minutes] = useState(() => minutesProposees(m));
  // Les deux colonnes peuvent encore défiler ensemble : on part toujours de la dernière valeur.
  const actuelle = useRef({ h, m });
  useEffect(() => {
    actuelle.current = { h, m };
  }, [h, m]);
  const changer = (partie: Partial<{ h: string; m: string }>) => {
    actuelle.current = { ...actuelle.current, ...partie };
    surHeure(`${actuelle.current.h}:${actuelle.current.m}`);
  };

  return (
    <div className="px-3 pb-3 pt-2">
      <div className="relative mx-auto grid max-w-64 grid-cols-[1fr_auto_1fr] items-center">
        {/* La ligne du milieu : ce qui est dedans est choisi. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 rounded-xl bg-iris/20 ring-1 ring-iris/50" />
        <Colonne libelle={`Heure ${libelle} : heures`} valeurs={HEURES} valeur={h} choisir={(x) => changer({ h: x })} />
        <span className="relative text-xl font-light text-cendre">h</span>
        <Colonne libelle={`Heure ${libelle} : minutes`} valeurs={minutes} valeur={m} choisir={(x) => changer({ m: x })} />
      </div>
      <button type="button" onClick={terminer} className="bouton-contour mt-2 w-full">
        Valider {heure.replace(":", "h")}
      </button>
    </div>
  );
}

const HAUTEUR = 44;

function Colonne({ libelle, valeurs, valeur, choisir }: { libelle: string; valeurs: string[]; valeur: string; choisir: (v: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const index = Math.max(0, valeurs.indexOf(valeur));
  const choisi = useRef(index);
  /** Un clic ou une flèche fait défiler jusqu'à une ligne : on ignore les lignes traversées en route. */
  const destination = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = choisi.current * HAUTEUR;
  }, []);

  const aller = (i: number) => {
    const cible = Math.min(valeurs.length - 1, Math.max(0, i));
    if (cible !== choisi.current) {
      choisi.current = cible;
      choisir(valeurs[cible]);
    }
    destination.current = cible;
    ref.current?.scrollTo({ top: cible * HAUTEUR, behavior: "smooth" });
  };

  const defiler = () => {
    const i = Math.min(valeurs.length - 1, Math.max(0, Math.round((ref.current?.scrollTop ?? 0) / HAUTEUR)));
    if (destination.current !== null) {
      if (i === destination.current) destination.current = null;
      return;
    }
    if (i !== choisi.current) {
      choisi.current = i;
      choisir(valeurs[i]);
    }
  };

  const reprendreLaMain = () => {
    destination.current = null;
  };

  return (
    <div
      ref={ref}
      role="spinbutton"
      tabIndex={0}
      aria-label={libelle}
      aria-valuemin={Number(valeurs[0])}
      aria-valuemax={Number(valeurs.at(-1))}
      aria-valuenow={Number(valeur)}
      aria-valuetext={valeur}
      onScroll={defiler}
      onWheel={reprendreLaMain}
      onTouchStart={reprendreLaMain}
      onKeyDown={(e) => {
        const pas = { ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3 }[e.key];
        if (pas === undefined) return;
        e.preventDefault();
        aller(choisi.current + pas);
      }}
      className="sans-barre relative h-[220px] snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-xl outline-none [mask-image:linear-gradient(transparent,#000_35%,#000_65%,transparent)] focus-visible:ring-2 focus-visible:ring-iris"
    >
      <div style={{ paddingBlock: HAUTEUR * 2 }}>
        {valeurs.map((v, i) => (
          <div
            key={v}
            onClick={() => aller(i)}
            style={{ height: HAUTEUR }}
            className={clsx(
              "flex cursor-pointer snap-center items-center justify-center text-xl tabular-nums transition-colors",
              i === index ? "font-medium text-white" : "font-light text-cendre hover:text-white",
            )}
          >
            {v}
          </div>
        ))}
      </div>
    </div>
  );
}
