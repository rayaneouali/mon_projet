"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import FullCalendar, { type CalendarRef, type EventDisplayInfo, type EventInput, type EventSourceFuncInfo } from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import listPlugin from "@fullcalendar/react/list";
import interactionPlugin from "@fullcalendar/react/interaction";
import formaPlugin from "@fullcalendar/react/themes/forma";
import frLocale from "@fullcalendar/react/locales/fr";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/forma/theme.css";
import "./calendrier.css";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, EyeOff, Filter, Link2 } from "lucide-react";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { useEditeurTache } from "@/components/taches/EditeurTache";
import { useChangementsTaches } from "@/components/taches/useChangementsTaches";
import { Avatar } from "@/components/ui/Avatar";
import { Rotor } from "@/components/ui/Chargement";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { tachesPeriode, estManquee, type FiltresCalendrier } from "@/lib/domaine/requetes";
import { detailsRemplis } from "@/lib/domaine/champs";
import { modifierTache } from "@/lib/domaine/mutations";
import { FUSEAU, jourCourt, versParis } from "@/lib/domaine/dates";
import { nomAffiche, ORIGINES } from "@/lib/domaine/libelles";
import { assignablesDans, estEncadrement, peutCreerDans, peutModifierEntierement } from "@/lib/domaine/regles";
import { teinteOnglet } from "@/lib/domaine/onglets";
import type { Onglet, PersonneResume, Tache } from "@/lib/domaine/types";

type Vue = "timeGridDay" | "timeGridWeek" | "dayGridMonth" | "listWeek";

const VUES: { id: Vue; libelle: string }[] = [
  { id: "timeGridDay", libelle: "Jour" },
  { id: "timeGridWeek", libelle: "Semaine" },
  { id: "dayGridMonth", libelle: "Mois" },
  { id: "listWeek", libelle: "Liste" },
];

const CLE_VUE = "agenda:vue";

const REQUETE_MOBILE = "(max-width: 767px)";

function estMobile() {
  return window.matchMedia(REQUETE_MOBILE).matches;
}

function abonnerEcran(rappel: () => void) {
  const mq = window.matchMedia(REQUETE_MOBILE);
  mq.addEventListener("change", rappel);
  return () => mq.removeEventListener("change", rappel);
}

/**
 * FullCalendar appelle certaines fonctions (datesSet, loading) pendant son propre
 * rendu : on met la mise à jour d'état en attente jusqu'à ce que le composant soit monté.
 */
function useMiseAJourDifferee() {
  const monte = useRef(false);
  const file = useRef<(() => void)[]>([]);
  useEffect(() => {
    monte.current = true;
    const enAttente = file.current;
    file.current = [];
    enAttente.forEach((f) => f());
    return () => {
      monte.current = false;
    };
  }, []);
  return useCallback((f: () => void) => {
    if (monte.current) queueMicrotask(f);
    else file.current.push(f);
  }, []);
}

/** La dernière vue utilisée, sinon « Liste » sur téléphone et « Semaine » sur ordinateur. */
function vueInitiale(): Vue {
  const memo = window.localStorage.getItem(CLE_VUE);
  if (memo && VUES.some((v) => v.id === memo)) return memo as Vue;
  return estMobile() ? "listWeek" : "timeGridWeek";
}

/** « 7 – 13 décembre 2026 », « mardi 8 décembre 2026 », « décembre 2026 ». */
function titrePeriode(vue: Vue, debut: Date, finExclue: Date, court = false) {
  const d = versParis(debut.toISOString()).startOf("day");
  const f = versParis(finExclue.toISOString()).startOf("day").minus({ days: 1 });
  if (vue === "dayGridMonth") return d.toFormat(court ? "LLL yyyy" : "LLLL yyyy");
  if (vue === "timeGridDay") return d.toFormat(court ? "ccc d LLL" : "cccc d LLLL yyyy");
  if (court) return d.hasSame(f, "month") ? `${d.toFormat("d")} – ${f.toFormat("d LLL")}` : `${d.toFormat("d LLL")} – ${f.toFormat("d LLL")}`;
  if (d.hasSame(f, "month")) return `${d.toFormat("d")} – ${f.toFormat("d LLLL yyyy")}`;
  if (d.hasSame(f, "year")) return `${d.toFormat("d LLL")} – ${f.toFormat("d LLL yyyy")}`;
  return `${d.toFormat("d LLL yyyy")} – ${f.toFormat("d LLL yyyy")}`;
}

/** Le nom et la couleur du sous-onglet d'une tâche, dans la vue combinée. */
type Categorie = { nom: string; teinte?: string };

/** Transforme une tâche en évènement FullCalendar. */
function versEvenement(t: Tache, modifiable: boolean): EventInput {
  const close = t.statut === "terminee" || t.statut === "annulee";
  return {
    id: t.id,
    title: t.titre,
    start: t.debut,
    end: t.fin ?? undefined,
    editable: modifiable,
    color: close ? "#26262c" : ORIGINES[t.origine].hex,
    contrastColor: close ? "#8a8a92" : t.origine === "employe" ? "#1a1200" : "#ffffff",
    class: clsx(
      "evt",
      `evt-${t.origine}`,
      `evt-${t.statut}`,
      t.urgente && !close && "evt-urgente",
      estManquee(t) && "evt-manquee",
    ),
    extendedProps: { tache: t },
  };
}

type Props = {
  /** Les onglets finaux affichés : [Rack], ou [Poids lourd, Poids léger, TP] pour Transport. */
  onglets: Onglet[];
  /** Vue combinée d'un onglet qui a des sous-onglets : chaque tâche affiche sa catégorie. */
  categories: boolean;
  /** Sous-onglet présélectionné (slug), par exemple depuis /onglet/transport?sous=poids-lourd. */
  sousInitial: string | null;
};

export function Calendrier({ onglets, categories, sousInitial }: Props) {
  const ctx = useContexte();
  const { notifier } = useNotifications();
  const { creer, ouvrir } = useEditeurTache();
  const refCal = useRef<CalendarRef>(null);

  // Filtre « Tout / Poids lourd / Poids léger / TP » (gardé dans l'adresse pour un rechargement).
  const [sous, setSous] = useState<string | null>(sousInitial);
  const choisirSous = (slug: string | null) => {
    setSous(slug);
    const url = new URL(window.location.href);
    if (slug) url.searchParams.set("sous", slug);
    else url.searchParams.delete("sous");
    window.history.replaceState(null, "", url);
  };
  const ongletsVus = useMemo(() => (sous ? onglets.filter((o) => o.slug === sous) : onglets), [onglets, sous]);
  const cleOnglets = ongletsVus.map((o) => o.id).join(",");
  const ongletCreation = ongletsVus.find((o) => peutCreerDans(ctx, o.id))?.id;
  const encadrement = ongletsVus.some((o) => estEncadrement(ctx, o.id));

  const tousOnglets = ctx.onglets;
  const categoriesParId = useMemo(
    () => (categories ? new Map<string, Categorie>(onglets.map((o) => [o.id, { nom: o.nom, teinte: teinteOnglet(tousOnglets, o) }])) : null),
    [categories, onglets, tousOnglets],
  );

  const [vue, setVue] = useState<Vue>(vueInitiale);
  const [titre, setTitre] = useState("");
  const [chargement, setChargement] = useState(false);
  const [filtres, setFiltres] = useState<FiltresCalendrier>({ portee: "toutes", assignee: null, masquerTerminees: false });
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const mobile = useSyncExternalStore(abonnerEcran, estMobile, () => false);
  const differer = useMiseAJourDifferee();

  const changerVue = (v: Vue) => {
    setVue(v);
    window.localStorage.setItem(CLE_VUE, v);
    refCal.current?.getApi().changeView(v);
  };

  const api = () => refCal.current?.getApi();

  // Source des évènements : les règles RLS ne renvoient que ce que je peux voir.
  const source = useCallback(
    async (info: EventSourceFuncInfo) => {
      const taches = await tachesPeriode(supabaseNavigateur(), cleOnglets.split(","), info.start, info.end, filtres, ctx.moi.id);
      return taches.map((t) => versEvenement(t, peutModifierEntierement(ctx, t)));
    },
    [cleOnglets, filtres, ctx],
  );

  useChangementsTaches(() => api()?.refetchEvents());

  // Personnes assignables dans au moins un des onglets affichés (sans doublon).
  const assignables = useMemo(() => {
    const vus = new Map<string, PersonneResume>();
    for (const o of ongletsVus) for (const p of assignablesDans(ctx, o.id)) vus.set(p.id, p);
    return [...vus.values()];
  }, [ctx, ongletsVus]);
  const nbFiltres = (filtres.portee === "mes" ? 1 : 0) + (filtres.assignee ? 1 : 0) + (filtres.masquerTerminees ? 1 : 0);

  async function deplacer(info: { event: { id: string; start: Date | null; end: Date | null; extendedProps: Record<string, unknown> }; revert: () => void }, verbe: string) {
    const t = info.event.extendedProps.tache as Tache;
    const debut = info.event.start?.toISOString();
    if (!debut) return info.revert();
    const fin = info.event.end ? info.event.end.toISOString() : t.fin ? new Date(new Date(debut).getTime() + (new Date(t.fin).getTime() - new Date(t.debut).getTime())).toISOString() : null;
    const r = await modifierTache(t.id, { debut, fin });
    if (!r.ok) {
      info.revert();
      notifier(r.erreur, "erreur");
      return;
    }
    notifier(`« ${t.titre} » ${verbe} ${jourCourt(debut)} à ${versParis(debut).toFormat("HH'h'mm")}.`, "succes", {
      libelle: "Annuler",
      faire: () => void modifierTache(t.id, { debut: t.debut, fin: t.fin }),
    });
  }

  const contenu = useCallback(
    (arg: EventDisplayInfo) => {
      const t = arg.event.extendedProps.tache as Tache | undefined;
      return <ContenuEvenement arg={arg} moiId={ctx.moi.id} categorie={t ? categoriesParId?.get(t.onglet_id) : undefined} />;
    },
    [ctx.moi.id, categoriesParId],
  );

  const grille = vue.startsWith("timeGrid");

  return (
    <div className="calendrier">
      {/* Catégories : Tout / Poids lourd / Poids léger / TP (serrées sur téléphone, pour tenir sur une ligne dès 360 px) */}
      {categories && onglets.length > 1 && (
        <div role="tablist" aria-label="Catégorie" className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1 max-[359px]:flex-wrap md:mb-4">
          {[null, ...onglets].map((o) => {
            const actif = (o?.slug ?? null) === sous;
            return (
              <button
                key={o?.id ?? "tout"}
                role="tab"
                type="button"
                aria-selected={actif}
                onClick={() => choisirSous(o?.slug ?? null)}
                className={clsx(
                  "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[0.8rem] transition-all duration-300 sm:gap-2 sm:px-4 sm:text-[0.85rem]",
                  actif ? "border-white/80 bg-white font-medium text-black" : "border-white/10 text-brume hover:border-white/25 hover:text-white",
                )}
              >
                {o && <span className="size-2 rounded-full" style={{ background: teinteOnglet(ctx.onglets, o) }} />}
                {o ? o.nom : "Tout"}
              </button>
            );
          })}
        </div>
      )}

      {/* Barre d'outils */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => api()?.today()} className="bouton-contour min-h-10 px-4 py-2">
            Aujourd&apos;hui
          </button>
          <div className="flex items-center">
            <button type="button" aria-label="Période précédente" onClick={() => api()?.prev()} className="rounded-full p-2.5 text-brume transition hover:bg-white/5 hover:text-white">
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" aria-label="Période suivante" onClick={() => api()?.next()} className="rounded-full p-2.5 text-brume transition hover:bg-white/5 hover:text-white">
              <ChevronRight className="size-5" />
            </button>
          </div>
          <h2 className="min-w-0 truncate text-lg font-light tracking-[-0.01em] text-white first-letter:uppercase md:text-[1.35rem]" aria-live="polite">
            {titre}
          </h2>
          {chargement && <Rotor className="ml-1 size-3.5 text-cendre" />}
        </div>

        <div className="flex items-center gap-2">
          <div role="tablist" aria-label="Affichage" className="flex flex-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1 md:flex-none">
            {VUES.map((v) => (
              <button
                key={v.id}
                role="tab"
                type="button"
                aria-selected={vue === v.id}
                onClick={() => changerVue(v.id)}
                className={clsx(
                  "min-h-9 flex-1 rounded-full px-3.5 text-[0.8rem] font-medium transition-all duration-300 md:flex-none",
                  vue === v.id ? "bg-white text-black" : "text-cendre hover:text-white",
                )}
              >
                {v.libelle}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setFiltresOuverts((o) => !o)}
            aria-expanded={filtresOuverts}
            className={clsx(
              "relative flex size-11 shrink-0 items-center justify-center rounded-full border transition",
              filtresOuverts || nbFiltres ? "border-white/30 bg-white/[0.06] text-white" : "border-white/10 text-cendre hover:text-white",
            )}
            aria-label="Filtres"
          >
            <Filter className="size-4" />
            {nbFiltres > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-4.5 items-center justify-center rounded-full bg-iris text-[0.6rem] font-bold text-white">{nbFiltres}</span>
            )}
          </button>
        </div>
      </div>

      {/* Filtres */}
      {filtresOuverts && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[20px] border border-white/[0.07] bg-white/[0.02] p-2 animate-fondu">
          {encadrement && (
            <div className="flex rounded-full bg-white/[0.04] p-1">
              {(["toutes", "mes"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setFiltres((f) => ({ ...f, portee: p }))}
                  className={clsx(
                    "min-h-8 rounded-full px-3.5 text-[0.78rem] transition",
                    filtres.portee === p ? "bg-white/90 font-medium text-black" : "text-cendre hover:text-white",
                  )}
                >
                  {p === "toutes" ? "Toutes les tâches" : "Mes tâches"}
                </button>
              ))}
            </div>
          )}
          {encadrement && (
            <label className="relative">
              <span className="sr-only">Personne assignée</span>
              <select
                value={filtres.assignee ?? ""}
                onChange={(e) => setFiltres((f) => ({ ...f, assignee: e.target.value || null }))}
                className="min-h-10 appearance-none rounded-full border border-white/10 bg-nuit-2 py-2 pl-4 pr-9 text-[0.82rem] text-white focus:border-iris focus:outline-none"
              >
                <option value="">Tout le monde</option>
                <option value="aucun">Non assignées</option>
                {assignables.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id === ctx.moi.id ? "Moi" : nomAffiche(p)}
                  </option>
                ))}
              </select>
              <ChevronRight className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 rotate-90 text-cendre" />
            </label>
          )}
          <button
            type="button"
            onClick={() => setFiltres((f) => ({ ...f, masquerTerminees: !f.masquerTerminees }))}
            aria-pressed={filtres.masquerTerminees}
            className={clsx(
              "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-[0.82rem] transition",
              filtres.masquerTerminees ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-cendre hover:text-white",
            )}
          >
            <EyeOff className="size-3.5" />
            Masquer terminées et annulées
          </button>
          {nbFiltres > 0 && (
            <button type="button" onClick={() => setFiltres({ portee: "toutes", assignee: null, masquerTerminees: false })} className="bouton-fantome text-[0.8rem]">
              Réinitialiser
            </button>
          )}
          {!encadrement && <span className="px-2 text-xs text-cendre">Vous voyez les tâches qui vous sont assignées et celles que vous avez créées.</span>}
        </div>
      )}

      {/* Calendrier */}
      <div className={clsx("mt-4 overflow-hidden rounded-[24px] border border-white/[0.07] bg-nuit-1/80 md:mt-5", grille && "pt-1")}>
        <FullCalendar
            ref={refCal}
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin, formaPlugin]}
            locale={frLocale}
            timeZone={FUSEAU}
            colorScheme="dark"
            initialView={vue}
            headerToolbar={false}
            firstDay={1}
            nowIndicator
            allDaySlot={false}
            slotMinTime="00:00:00"
            slotMaxTime="24:00:00"
            scrollTime="06:00:00"
            slotDuration="00:30:00"
            slotHeaderFormat={{ hour: "2-digit", minute: "2-digit" }}
            eventTimeFormat={{ hour: "2-digit", minute: "2-digit" }}
            height={grille ? (mobile ? "calc(100dvh - 300px)" : "max(560px, calc(100dvh - 330px))") : "auto"}
            expandRows
            dayMaxEvents={3}
            moreLinkText={(n: number) => `+ ${n} autre${n > 1 ? "s" : ""}`}
            noEventsText="Aucune tâche sur cette période."
            navLinks
            editable
            eventDurationEditable
            selectable
            selectMirror
            longPressDelay={350}
            eventLongPressDelay={350}
            selectLongPressDelay={500}
            events={source}
            eventContent={contenu}
            listDayClass="jour-liste"
            listDayHeaderClass="entete-jour-liste"
            listDayFormat={mobile ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "long" }}
            listDayAltFormat={mobile ? false : { day: "numeric", month: "long", year: "numeric" }}
            loading={(l) => differer(() => setChargement(l))}
            datesSet={(info) => {
              const type = info.view.type as Vue;
              const t = titrePeriode(type, info.view.currentStart, info.view.currentEnd, estMobile());
              differer(() => {
                setTitre(t);
                setVue(type);
              });
            }}
            eventClick={(info) => {
              info.jsEvent.preventDefault();
              ouvrir(info.event.extendedProps.tache as Tache);
            }}
            select={(info) => {
              api()?.unselect();
              const debut = info.start.toISOString();
              const duree = info.end.getTime() - info.start.getTime();
              if (info.allDay) {
                // Clic sur un jour (vue Mois) : on propose 8 h ce jour-là.
                const jour = versParis(info.startStr.slice(0, 10)).set({ hour: 8 });
                creer({ ongletId: ongletCreation, debut: jour.toUTC().toISO()! });
              } else {
                creer({ ongletId: ongletCreation, debut, fin: duree > 30 * 60_000 ? info.end.toISOString() : null });
              }
            }}
            eventDrop={(info) => deplacer(info, "déplacée au")}
            eventResize={(info) => deplacer(info, "se termine désormais le")}
          />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rendu d'une tâche dans le calendrier                                */
/* ------------------------------------------------------------------ */

function ContenuEvenement({ arg, moiId, categorie }: { arg: EventDisplayInfo; moiId: string; categorie?: Categorie }) {
  const t = arg.event.extendedProps.tache as Tache | undefined;
  // Aperçu pendant une sélection de créneau : pas encore de tâche derrière.
  if (!t) {
    return <span className="block px-2 py-1 text-[0.72rem] font-medium tabular-nums">{arg.timeText || "Nouvelle tâche"}</span>;
  }
  const liste = arg.view.type.startsWith("list");
  const mois = arg.view.type === "dayGridMonth";
  const close = t.statut === "terminee" || t.statut === "annulee";
  const urgente = t.urgente && !close;
  const manquee = estManquee(t);
  // Les champs remplis propres à l'onglet de la tâche (sans les observations, trop longues ici).
  const valeurs = detailsRemplis(t.onglet, t)
    .filter((d) => d.champ.nature !== "long")
    .map((d) => d.valeur);
  const resume = valeurs.join(" · ");
  const resumeCourt = valeurs.slice(0, 2).join(" · ");

  if (liste) {
    return (
      <span className="evt-liste flex min-w-0 items-center gap-3">
        <span className="size-2.5 shrink-0 rotate-45 rounded-[3px]" style={{ background: close ? "#4a4a52" : ORIGINES[t.origine].hex }} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {(urgente || manquee || categorie || t.groupe_id) && (
            <span className="flex min-w-0 items-center gap-1.5">
              {urgente && <span className="evt-badge-urgent">Urgent</span>}
              {manquee && <span className="evt-badge-manquee">Manquée</span>}
              {categorie && <BadgeCategorie categorie={categorie} />}
              {t.groupe_id && <Link2 className="size-3 shrink-0 text-cendre" aria-label="Tâche posée sur plusieurs jours ou secteurs" />}
            </span>
          )}
          <span className={clsx("truncate text-[0.95rem]", close && "text-cendre line-through")}>{t.titre}</span>
          {resume && <span className="truncate text-xs text-cendre">{resume}</span>}
        </span>
        <span className="hidden shrink-0 items-center gap-2 text-xs text-cendre sm:flex">
          {t.assignee ? (t.assignee.id === moiId ? "Moi" : nomAffiche(t.assignee)) : "Non assignée"}
        </span>
        <Avatar personne={t.assignee} taille="xs" />
      </span>
    );
  }

  if (mois) {
    return (
      <span className={clsx("evt-mois flex min-w-0 items-center gap-1.5 px-1.5", close && "line-through opacity-70")}>
        {urgente && <span className="evt-point-urgent" aria-label="Urgent" />}
        {categorie && <span className="evt-point-categorie" style={{ background: categorie.teinte }} title={categorie.nom} aria-label={categorie.nom} />}
        <span className="shrink-0 tabular-nums opacity-80">{arg.timeText}</span>
        <span className="truncate font-medium">{t.titre}</span>
      </span>
    );
  }

  // Vues Jour / Semaine
  return (
    <span className={clsx("evt-bloc flex h-full min-w-0 flex-col overflow-hidden px-2 py-1", arg.isShort && "flex-row items-center gap-1.5")}>
      <span className="flex min-w-0 items-center gap-1.5">
        {urgente && <span className="evt-badge-urgent">Urgent</span>}
        {manquee && !urgente && <span className="evt-badge-manquee">Manquée</span>}
        {categorie && <span className="evt-point-categorie" style={{ background: categorie.teinte }} title={categorie.nom} aria-label={categorie.nom} />}
        <span className="shrink-0 text-[0.7rem] tabular-nums opacity-80">{arg.timeText}</span>
        {t.groupe_id && <Link2 className="size-3 shrink-0 opacity-70" aria-label="Tâche posée sur plusieurs jours ou secteurs" />}
      </span>
      <span className={clsx("min-w-0 font-medium leading-tight", arg.isShort ? "truncate" : "line-clamp-3", close && "line-through")}>{t.titre}</span>
      {!arg.isShort && (categorie || resumeCourt) && (
        <span className="truncate text-[0.7rem]">
          {categorie && <span className="font-semibold">{categorie.nom}</span>}
          {categorie && resumeCourt && <span className="opacity-75"> · </span>}
          <span className="opacity-75">{resumeCourt}</span>
        </span>
      )}
      {!arg.isShort && t.assignee && (
        <span className="mt-auto flex items-center gap-1 pt-1 text-[0.68rem] opacity-80">
          <Avatar personne={t.assignee} taille="xs" className="ring-1 ring-black/20" />
          <span className="truncate">{t.assignee.id === moiId ? "Moi" : nomAffiche(t.assignee)}</span>
        </span>
      )}
    </span>
  );
}

function BadgeCategorie({ categorie }: { categorie: Categorie }) {
  return (
    <span className="evt-categorie" title={categorie.nom}>
      <i style={{ background: categorie.teinte }} aria-hidden="true" />
      {categorie.nom}
    </span>
  );
}
