"use client";

import { createContext, use, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import { CalendarClock, CalendarPlus, Check, ExternalLink, Link2, Navigation, Trash2, UserRound, X, Zap } from "lucide-react";
import { useContexte } from "@/components/fournisseurs/FournisseurContexte";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { Avatar } from "@/components/ui/Avatar";
import { Rotor } from "@/components/ui/Chargement";
import { EnTetePanneau, Panneau } from "@/components/ui/Panneau";
import { BadgeManquee, BadgeUrgent, PastilleStatut, PuceOrigine } from "./Marqueurs";
import { SelecteurStatut } from "./SelecteurStatut";
import { ChoixDateHeure } from "./ChoixDateHeure";
import { IconeChamp } from "./IconeChamp";
import { OccurrencesLiees, useOccurrences } from "./OccurrencesLiees";
import { ajouterAuxOnglets, changerStatut, creerTache, creerTaches, modifierTache, supprimerGroupe, supprimerTache } from "@/lib/domaine/mutations";
import { joursDistincts, planifierOccurrences, resumeOccurrences } from "@/lib/domaine/occurrences";
import { estManquee } from "@/lib/domaine/requetes";
import { depuisChamps, heure, jourLong, jourRelatif, maintenant, plageHoraire, relatif, versChamps, versParis } from "@/lib/domaine/dates";
import { libelleStatut, nomAffiche, ORIGINES } from "@/lib/domaine/libelles";
import {
  accesManquants,
  assignablesDans,
  estEncadrement,
  ongletParDefaut,
  ongletsCreables,
  ongletsEncadres,
  peutChangerStatut,
  peutModifierEntierement,
  peutSupprimer,
  qualiteDans,
} from "@/lib/domaine/regles";
import { nomComplet, teinteOnglet } from "@/lib/domaine/onglets";
import {
  champsDeLOnglet,
  detailsAEnregistrer,
  detailsDe,
  detailsRemplis,
  detailsVides,
  type ColonneDetail,
  type DefinitionChamp,
  type DetailsSaisis,
} from "@/lib/domaine/champs";
import type { Contexte, SaisieTache, Statut, Tache } from "@/lib/domaine/types";

/* ------------------------------------------------------------------ */
/* API publique : creer() / ouvrir()                                   */
/* ------------------------------------------------------------------ */

type OptionsCreation = { ongletId?: string; debut?: string; fin?: string | null };
type Ouverture = { mode: "creation"; options: OptionsCreation; cle: number } | { mode: "edition"; tache: Tache; cle: number };

type Api = {
  creer: (options?: OptionsCreation) => void;
  ouvrir: (tache: Tache) => void;
};

const ContexteEditeur = createContext<Api | null>(null);

export function useEditeurTache() {
  const api = use(ContexteEditeur);
  if (!api) throw new Error("useEditeurTache doit être utilisé dans <FournisseurEditeurTache>.");
  return api;
}

export function FournisseurEditeurTache({ children }: { children: React.ReactNode }) {
  const [ouverture, setOuverture] = useState<Ouverture | null>(null);
  const compteur = useRef(0);

  const api = useMemo<Api>(
    () => ({
      creer: (options = {}) => setOuverture({ mode: "creation", options, cle: ++compteur.current }),
      ouvrir: (tache) => setOuverture({ mode: "edition", tache, cle: ++compteur.current }),
    }),
    [],
  );

  return (
    <ContexteEditeur value={api}>
      {children}
      {ouverture && <PanneauTache key={ouverture.cle} ouverture={ouverture} fermer={() => setOuverture(null)} />}
    </ContexteEditeur>
  );
}

/* ------------------------------------------------------------------ */
/* Panneau (tiroir à droite sur ordinateur, feuille en bas sur mobile) */
/* ------------------------------------------------------------------ */

function PanneauTache({ ouverture, fermer }: { ouverture: Ouverture; fermer: () => void }) {
  const ctx = useContexte();
  const [tache, setTache] = useState<Tache | null>(ouverture.mode === "edition" ? ouverture.tache : null);
  const complet = tache === null || peutModifierEntierement(ctx, tache);

  return (
    <Panneau fermer={fermer} focusPanneau={ouverture.mode === "edition"}>
      {({ fermer: demanderFermeture, marquerSale }) =>
        complet ? (
          <Formulaire ouverture={ouverture} tache={tache} ctx={ctx} fermer={demanderFermeture} marquerSale={marquerSale} />
        ) : (
          <Lecture tache={tache!} ctx={ctx} fermer={demanderFermeture} surChangement={setTache} />
        )
      }
    </Panneau>
  );
}

/* ------------------------------------------------------------------ */
/* Formulaire complet (création ou modification)                       */
/* ------------------------------------------------------------------ */

type Valeurs = {
  ongletId: string;
  titre: string;
  date: string;
  heureDebut: string;
  avecFin: boolean;
  dateFin: string;
  /** Création seulement : autres jours et autres onglets où poser la même tâche. */
  autresJours: string[];
  autresOnglets: string[];
  heureFin: string;
  /** Champs propres à l'onglet (véhicule, chauffeur, adresses, observations…). */
  details: DetailsSaisis;
  statut: Statut;
  urgente: boolean;
  assigneeId: string;
};

function prochainCreneau() {
  const m = maintenant();
  const arrondi = m.minute < 30 ? m.set({ minute: 30 }) : m.plus({ hours: 1 }).set({ minute: 0 });
  return arrondi.set({ second: 0, millisecond: 0 });
}

function valeursInitiales(ouverture: Ouverture, ctx: Contexte, ongletCourant: string | null): Valeurs {
  if (ouverture.mode === "edition") {
    const t = ouverture.tache;
    const d = versChamps(t.debut);
    const f = t.fin ? versChamps(t.fin) : { date: d.date, heure: versParis(t.debut).plus({ hours: 1 }).toFormat("HH:mm") };
    return {
      ongletId: t.onglet_id,
      titre: t.titre,
      date: d.date,
      heureDebut: d.heure,
      avecFin: t.fin !== null,
      autresJours: [],
      autresOnglets: [],
      dateFin: f.date,
      heureFin: f.heure,
      details: detailsDe(t),
      statut: t.statut,
      urgente: t.urgente,
      assigneeId: t.assignee_id ?? "",
    };
  }

  const creables = ongletsCreables(ctx);
  const ongletId =
    [ouverture.options.ongletId, ongletCourant].find((id) => id && creables.some((o) => o.id === id)) ?? creables[0]?.id ?? "";
  const debut = ouverture.options.debut ? versParis(ouverture.options.debut) : prochainCreneau();
  const fin = ouverture.options.fin ? versParis(ouverture.options.fin) : null;
  const finParDefaut = fin ?? debut.plus({ hours: 1 });
  return {
    ongletId,
    titre: "",
    date: debut.toFormat("yyyy-LL-dd"),
    heureDebut: debut.toFormat("HH:mm"),
    avecFin: fin !== null,
    autresJours: [],
    autresOnglets: [],
    dateFin: finParDefaut.toFormat("yyyy-LL-dd"),
    heureFin: finParDefaut.toFormat("HH:mm"),
    details: detailsVides(),
    statut: "a_faire",
    urgente: false,
    // Un employé crée d'abord pour lui-même ; l'encadrement choisit.
    assigneeId: ongletId && !estEncadrement(ctx, ongletId) ? ctx.moi.id : "",
  };
}

function Formulaire({
  ouverture,
  tache,
  ctx,
  fermer,
  marquerSale,
}: {
  ouverture: Ouverture;
  tache: Tache | null;
  ctx: Contexte;
  fermer: (forcer?: boolean) => void;
  marquerSale: (sale: boolean) => void;
}) {
  const { notifier } = useNotifications();
  const router = useRouter();
  const chemin = usePathname();
  const parametres = useSearchParams();
  const sous = parametres.get("sous");
  const ongletCourant = useMemo(
    () => ongletParDefaut(ctx, chemin.match(/^\/onglet\/([^/]+)/)?.[1] ?? null, sous),
    [chemin, sous, ctx],
  );

  const initiales = useMemo(() => valeursInitiales(ouverture, ctx, ongletCourant), [ouverture, ctx, ongletCourant]);
  const [v, setV] = useState<Valeurs>(initiales);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);
  const [supprimerTout, setSupprimerTout] = useState(false);
  const occurrences = useOccurrences(tache);
  const { ouvrir } = useEditeurTache();
  const refTitre = useRef<HTMLTextAreaElement>(null);

  const creation = ouverture.mode === "creation";

  useEffect(() => {
    marquerSale(JSON.stringify(v) !== JSON.stringify(initiales));
  }, [v, initiales, marquerSale]);

  useEffect(() => {
    if (creation) window.setTimeout(() => refTitre.current?.focus(), 60);
  }, [creation]);

  const maj = <K extends keyof Valeurs>(cle: K, valeur: Valeurs[K]) => {
    setErreur(null);
    setV((p) => ({ ...p, [cle]: valeur }));
  };
  const majDetail = (colonne: ColonneDetail, valeur: string) => {
    setErreur(null);
    setV((p) => ({ ...p, details: { ...p.details, [colonne]: valeur } }));
  };

  // Onglets proposés : à la création, ceux où je peux créer ; en modification,
  // l'encadrement peut déplacer une tâche vers un autre onglet qu'il encadre.
  const ongletsProposes = creation
    ? ongletsCreables(ctx)
    : estEncadrement(ctx, v.ongletId) || estEncadrement(ctx, initiales.ongletId)
      ? ongletsEncadres(ctx)
      : ctx.onglets.filter((o) => o.id === v.ongletId);

  const assignables = v.ongletId ? assignablesDans(ctx, v.ongletId) : [];
  const encadrement = v.ongletId ? estEncadrement(ctx, v.ongletId) : false;
  // La personne déjà assignée reste affichée même si je ne pourrais pas la choisir moi-même
  // (un admin sur la tâche d'un responsable, un compte désactivé depuis…).
  const assigneeActuel = tache?.assignee && v.ongletId === tache.onglet_id && !assignables.some((p) => p.id === tache.assignee!.id) ? tache.assignee : null;
  // Onglets où la personne choisie doit d'abord entrer pour voir sa tâche (admin seulement).
  const ongletsAOuvrir =
    v.assigneeId && v.assigneeId !== tache?.assignee_id ? accesManquants(ctx, v.assigneeId, [v.ongletId, ...v.autresOnglets]) : [];

  const changerOnglet = (id: string) => {
    setErreur(null);
    setV((p) => {
      const dispo = assignablesDans(ctx, id).some((x) => x.id === p.assigneeId);
      return {
        ...p,
        ongletId: id,
        autresOnglets: p.autresOnglets.filter((o) => o !== id),
        assigneeId: dispo ? p.assigneeId : estEncadrement(ctx, id) ? "" : ctx.moi.id,
      };
    });
  };

  const changerDate = (date: string) => {
    setErreur(null);
    setV((p) => ({ ...p, date, dateFin: !p.dateFin || p.dateFin < date || p.dateFin === p.date ? date : p.dateFin }));
  };

  async function enregistrer(e?: React.FormEvent) {
    e?.preventDefault();
    if (envoi) return;
    const titre = v.titre.trim();
    if (!titre) {
      setErreur("Donnez un titre à la tâche.");
      refTitre.current?.focus();
      return;
    }
    if (!v.ongletId) return setErreur("Choisissez un onglet.");
    const debut = depuisChamps(v.date, v.heureDebut);
    if (!debut) return setErreur("La date ou l'heure de début n'est pas valide.");
    let fin: string | null = null;
    if (v.avecFin) {
      fin = depuisChamps(v.dateFin || v.date, v.heureFin);
      if (!fin) return setErreur("La date ou l'heure de fin n'est pas valide.");
      if (new Date(fin) < new Date(debut)) return setErreur("La fin doit être après le début.");
    }

    if (ongletsAOuvrir.length > 0) {
      setEnvoi(true);
      const r = await ajouterAuxOnglets(v.assigneeId, ongletsAOuvrir);
      setEnvoi(false);
      if (!r.ok) return setErreur(r.erreur);
      router.refresh();
    }

    // Création sur plusieurs jours et / ou plusieurs onglets : une occurrence chacun.
    const jours = joursDistincts(v.date, v.autresJours);
    const onglets = [v.ongletId, ...v.autresOnglets.filter((o) => o !== v.ongletId)];
    if (creation && jours.length * onglets.length > 1) {
      const duree = fin ? Math.round((new Date(fin).getTime() - new Date(debut).getTime()) / 60_000) : null;
      const occurrences = planifierOccurrences({
        dates: jours,
        heureDebut: v.heureDebut,
        dureeMinutes: duree,
        onglets: onglets.map((id) => ({
          id,
          champs: ctx.onglets.find((o) => o.id === id)?.champs ?? [],
          // Même personne dans les autres onglets si elle peut y être assignée, sinon personne.
          assigneeId: v.assigneeId && assignablesDans(ctx, id).some((p) => p.id === v.assigneeId) ? v.assigneeId : null,
        })),
        titre,
        statut: v.statut,
        urgente: v.urgente,
        details: v.details,
        groupeId: crypto.randomUUID(),
      });
      if (!occurrences) return setErreur("Un des jours choisis n'est pas valable.");
      setEnvoi(true);
      const r = await creerTaches(occurrences);
      setEnvoi(false);
      if (!r.ok) return setErreur(r.erreur);
      marquerSale(false);
      notifier(`Tâche ajoutée : ${r.valeur} occurrences liées.`);
      fermer(true);
      return;
    }

    const saisie: SaisieTache = {
      onglet_id: v.ongletId,
      titre,
      debut,
      fin,
      // Seulement les champs de l'onglet choisi ; les autres sont vidés.
      ...detailsAEnregistrer(champsDeLOnglet(ctx.onglets.find((o) => o.id === v.ongletId)), v.details),
      statut: v.statut,
      urgente: v.urgente,
      assignee_id: v.assigneeId || null,
    };

    setEnvoi(true);
    const resultat = creation ? await creerTache(saisie) : await modifierTache(tache!.id, saisie);
    setEnvoi(false);
    if (!resultat.ok) return setErreur(resultat.erreur);
    marquerSale(false);
    notifier(creation ? "Tâche ajoutée à l'agenda." : "Modifications enregistrées.");
    fermer(true);
  }

  async function supprimer() {
    if (!tache) return;
    setEnvoi(true);
    if (supprimerTout && tache.groupe_id) {
      const r = await supprimerGroupe(tache.groupe_id);
      setEnvoi(false);
      if (!r.ok) return setErreur(r.erreur);
      marquerSale(false);
      notifier(`${r.valeur} occurrences supprimées.`);
      fermer(true);
      return;
    }
    const r = await supprimerTache(tache.id);
    setEnvoi(false);
    if (!r.ok) return setErreur(r.erreur);
    marquerSale(false);
    notifier("Tâche supprimée.");
    fermer(true);
  }

  const ongletChoisi = ctx.onglets.find((o) => o.id === v.ongletId);
  const nomOnglet = nomComplet(ctx.onglets, ongletChoisi);
  // Création multiple : les cases de tous les onglets choisis (sans doublon).
  const ongletsChoisis = [ongletChoisi, ...v.autresOnglets.map((id) => ctx.onglets.find((o) => o.id === id))].filter((o) => o !== undefined);
  const champsAffiches = ongletsChoisis
    .flatMap((o) => champsDeLOnglet(o))
    .filter((c, i, tous) => tous.findIndex((x) => x.colonne === c.colonne) === i);
  const nbJours = joursDistincts(v.date, v.autresJours).length;
  const nbOnglets = 1 + v.autresOnglets.length;
  const autresCreables = creation ? ongletsCreables(ctx).filter((o) => o.id !== v.ongletId) : [];
  const manquee = tache ? estManquee({ debut: tache.debut, statut: v.statut }) : false;

  return (
    <form
      onSubmit={enregistrer}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) enregistrer();
      }}
      className="flex min-h-0 flex-1 flex-col"
      noValidate
    >
      <EnTetePanneau
        surtitre={creation ? `Nouvelle tâche${nomOnglet ? ` · ${nomOnglet}` : ""}` : nomOnglet}
        teinte={teinteOnglet(ctx.onglets, ongletChoisi)}
        fermer={() => fermer()}
      >
        {v.urgente && <BadgeUrgent />}
        {manquee && <BadgeManquee />}
      </EnTetePanneau>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-8">
        {/* Titre */}
        <label className="sr-only" htmlFor="titre-tache">
          Titre
        </label>
        <textarea
          id="titre-tache"
          ref={refTitre}
          rows={1}
          value={v.titre}
          maxLength={200}
          onChange={(e) => maj("titre", e.target.value.replace(/\n/g, " "))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) e.preventDefault();
          }}
          placeholder="Que faut-il faire ?"
          className="field-sizing-content mt-1 w-full resize-none bg-transparent text-[clamp(1.75rem,4.2vw,2.4rem)] font-light leading-[1.1] tracking-[-0.02em] text-white placeholder:text-[#4a4a52] focus:outline-none"
        />

        {/* Onglet */}
        {ongletsProposes.length > 1 && (
          <Section libelle="Onglet">
            <div className="flex flex-wrap gap-2">
              {ongletsProposes.map((o) => {
                const actif = o.id === v.ongletId;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => changerOnglet(o.id)}
                    aria-pressed={actif}
                    className={clsx(
                      "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm transition-all duration-300",
                      actif ? "border-white/80 bg-white text-black" : "border-white/10 text-brume hover:border-white/25 hover:text-white",
                    )}
                  >
                    <span className="size-2 rounded-full" style={{ background: teinteOnglet(ctx.onglets, o) }} />
                    {nomComplet(ctx.onglets, o)}
                  </button>
                );
              })}
            </div>
            {autresCreables.length > 0 && (
              <div className="mt-3">
                <p className="mb-2 text-xs text-cendre">Aussi dans d&apos;autres secteurs (facultatif)</p>
                <div className="flex flex-wrap gap-2">
                  {autresCreables.map((o) => {
                    const coche = v.autresOnglets.includes(o.id);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        aria-pressed={coche}
                        onClick={() =>
                          maj("autresOnglets", coche ? v.autresOnglets.filter((x) => x !== o.id) : [...v.autresOnglets, o.id])
                        }
                        className={clsx(
                          "inline-flex min-h-9 items-center gap-2 rounded-full border border-dashed px-3.5 text-[0.8rem] transition-all duration-300",
                          coche ? "border-white/60 bg-white/10 text-white" : "border-white/15 text-cendre hover:border-white/30 hover:text-white",
                        )}
                      >
                        {coche ? <Check className="size-3.5" /> : <span className="size-1.5 rounded-full" style={{ background: teinteOnglet(ctx.onglets, o) }} />}
                        {nomComplet(ctx.onglets, o)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </Section>
        )}

        {/* Quand */}
        <Section libelle="Quand" icone={<CalendarClock className="size-3.5" />}>
          <ChoixDateHeure libelle="de début" date={v.date} heure={v.heureDebut} surDate={changerDate} surHeure={(h) => maj("heureDebut", h)} />
          {v.avecFin ? (
            <div className="mt-2 animate-fondu">
              <ChoixDateHeure
                libelle="de fin"
                date={v.dateFin}
                heure={v.heureFin}
                min={v.date}
                surDate={(d) => maj("dateFin", d)}
                surHeure={(h) => maj("heureFin", h)}
                avant={<span className="w-5 shrink-0 text-center text-cendre">→</span>}
                apres={
                  <button
                    type="button"
                    onClick={() => maj("avecFin", false)}
                    aria-label="Retirer la fin"
                    className="rounded-full p-2 text-cendre hover:bg-white/5 hover:text-white"
                  >
                    <X className="size-4" />
                  </button>
                }
              />
            </div>
          ) : (
            <button type="button" onClick={() => maj("avecFin", true)} className="bouton-fantome -ml-3 mt-1">
              + Ajouter une heure de fin
            </button>
          )}
          {creation && (
            <div className="mt-1">
              {v.autresJours.map((jour, i) => (
                <div key={i} className="mt-2 animate-fondu">
                  <ChoixDateHeure
                    libelle={`autre jour ${i + 1}`}
                    date={jour}
                    surDate={(d) => maj("autresJours", v.autresJours.map((x, j) => (j === i ? d : x)))}
                    ouvertAuDepart={!jour}
                    moisDeDepart={v.date}
                    avant={<CalendarPlus className="mx-0.5 size-4 shrink-0 text-cendre" aria-hidden="true" />}
                    apres={
                      <button
                        type="button"
                        onClick={() => maj("autresJours", v.autresJours.filter((_, j) => j !== i))}
                        aria-label="Retirer ce jour"
                        className="rounded-full p-2 text-cendre hover:bg-white/5 hover:text-white"
                      >
                        <X className="size-4" />
                      </button>
                    }
                  />
                </div>
              ))}
              <button type="button" onClick={() => maj("autresJours", [...v.autresJours, ""])} className="bouton-fantome -ml-3 mt-1">
                + Ajouter un autre jour (même heure)
              </button>
            </div>
          )}
          {creation && nbJours * nbOnglets > 1 && (
            <p className="mt-3 flex gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-xs leading-relaxed text-brume animate-fondu">
              <Link2 className="mt-0.5 size-3.5 shrink-0 text-cendre" />
              {resumeOccurrences(nbJours, nbOnglets)}
            </p>
          )}
        </Section>

        {/* Urgence */}
        <button
          type="button"
          role="switch"
          aria-checked={v.urgente}
          onClick={() => maj("urgente", !v.urgente)}
          className={clsx(
            "mt-6 flex w-full items-center gap-4 rounded-[18px] border px-4 py-3.5 text-left transition-all duration-300",
            v.urgente ? "border-corail/60 bg-corail/10" : "border-white/[0.07] bg-white/[0.02] hover:border-white/15",
          )}
        >
          <span
            className={clsx(
              "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors",
              v.urgente ? "bg-corail text-white" : "bg-white/5 text-cendre",
            )}
          >
            <Zap className="size-4" fill={v.urgente ? "currentColor" : "none"} />
          </span>
          <span className="flex-1">
            <span className="block text-[0.95rem] font-normal text-white">Tâche urgente</span>
            <span className="block text-xs text-cendre">Affichée en tête de l&apos;accueil avec le badge URGENT, et rappel 24 h puis 1 h avant à la personne assignée (notification, ou SMS en secours).</span>
          </span>
          <span className={clsx("relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300", v.urgente ? "bg-corail" : "bg-white/15")}>
            <span
              className={clsx(
                "absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform duration-300 ease-[var(--ease-ressort)]",
                v.urgente ? "translate-x-[22px]" : "translate-x-0.5",
              )}
            />
          </span>
        </button>

        {/* Statut */}
        <Section libelle="Statut">
          <SelecteurStatut valeur={v.statut} onChange={(s) => maj("statut", s)} />
        </Section>

        {/* Assignation */}
        <Section libelle="Assignée à" icone={<UserRound className="size-3.5" />}>
          <div className="flex flex-wrap gap-2">
            <PastillePersonne actif={v.assigneeId === ""} onClick={() => maj("assigneeId", "")} personne={null} libelle="Personne" />
            {assigneeActuel && (
              <PastillePersonne
                actif={v.assigneeId === assigneeActuel.id}
                onClick={() => maj("assigneeId", assigneeActuel.id)}
                personne={assigneeActuel}
                libelle={nomAffiche(assigneeActuel)}
              />
            )}
            {assignables.map((p) => (
              <PastillePersonne
                key={p.id}
                actif={v.assigneeId === p.id}
                onClick={() => maj("assigneeId", p.id)}
                personne={p}
                libelle={p.id === ctx.moi.id ? "Moi" : nomAffiche(p)}
                detail={encadrement ? qualiteDans(ctx, p, v.ongletId) : undefined}
              />
            ))}
          </div>
          {ongletsAOuvrir.length > 0 && (
            <p role="status" className="mt-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-xs leading-relaxed text-brume animate-fondu">
              {nomAffiche(ctx.personnes.find((p) => p.id === v.assigneeId))} n&apos;est pas encore dans{" "}
              {ongletsAOuvrir.map((id) => nomComplet(ctx.onglets, ctx.onglets.find((o) => o.id === id))).join(", ")}. En enregistrant, cette personne y
              sera ajoutée comme employé : elle n&apos;y verra que ses propres tâches.
            </p>
          )}
          {!encadrement && (
            <p className="mt-2 text-xs text-cendre">Vous pouvez créer des tâches pour vous-même. Votre responsable peut les réassigner.</p>
          )}
        </Section>

        {/* Détails : les cases propres à l'onglet choisi */}
        <Section libelle={nbOnglets > 1 ? "Détails · tous les secteurs choisis" : `Détails${nomOnglet ? ` · ${nomOnglet}` : ""}`}>
          <div className="grid gap-x-2 gap-y-3 sm:grid-cols-2">
            {champsAffiches.map((champ) => (
              <ChampDetail key={champ.colonne} champ={champ} valeur={v.details[champ.colonne]} onChange={(x) => majDetail(champ.colonne, x)} />
            ))}
          </div>
        </Section>

        {tache && occurrences.length > 1 && (
          <div className="mt-8">
            <OccurrencesLiees occurrences={occurrences} actuelle={tache.id} ouvrir={ouvrir} />
          </div>
        )}

        {tache && <MetaTache tache={tache} />}

        {/* Suppression */}
        {tache && peutSupprimer(ctx, tache) && (
          <div className="mt-8 border-t border-white/[0.06] pt-5">
            {confirmerSuppression ? (
              <div className="flex flex-wrap items-center gap-3 animate-fondu">
                <span className="text-sm text-brume">Supprimer définitivement cette tâche ?</span>
                {occurrences.length > 1 && (
                  <label className="flex w-full items-center gap-2 text-sm text-brume">
                    <input type="checkbox" checked={supprimerTout} onChange={(e) => setSupprimerTout(e.target.checked)} className="size-4 accent-[#ff4d5e]" />
                    Supprimer aussi les {occurrences.length - 1} autres occurrences (jours et secteurs liés)
                  </label>
                )}
                <button type="button" onClick={supprimer} disabled={envoi} className="bouton-contour border-corail/60 text-[#ff8f9a] hover:bg-corail/10">
                  Oui, supprimer
                </button>
                <button type="button" onClick={() => setConfirmerSuppression(false)} className="bouton-fantome">
                  Non
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmerSuppression(true)} className="bouton-fantome -ml-3 text-[#ff8f9a] hover:text-[#ffb3ba]">
                <Trash2 className="size-4" />
                Supprimer la tâche
              </button>
            )}
          </div>
        )}
      </div>

      {/* Pied fixe */}
      <div className="border-t border-white/[0.06] bg-nuit-1/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur md:px-8 md:pb-6 md:pt-4">
        {erreur && (
          <p role="alert" className="mb-3 rounded-2xl border border-corail/30 bg-corail/10 px-4 py-2.5 text-sm text-[#ffb3ba] animate-fondu">
            {erreur}
          </p>
        )}
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => fermer()} className="bouton-contour flex-1 md:flex-none">
            Annuler
          </button>
          <button type="submit" disabled={envoi} className="bouton-principal flex-[2] md:ml-auto md:flex-none md:px-8">
            {envoi && <Rotor />}
            {creation ? "Ajouter la tâche" : "Enregistrer"}
          </button>
        </div>
        <p className="mt-2 hidden text-right text-[0.7rem] text-[#5f5f66] md:block">Ctrl + Entrée pour enregistrer</p>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Vue en lecture (employé sur une tâche assignée par quelqu'un d'autre) */
/* ------------------------------------------------------------------ */

function Lecture({
  tache,
  ctx,
  fermer,
  surChangement,
}: {
  tache: Tache;
  ctx: Contexte;
  fermer: () => void;
  surChangement: (t: Tache) => void;
}) {
  const [envoi, setEnvoi] = useState<Statut | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [confirme, setConfirme] = useState<string | null>(null);
  const statutModifiable = peutChangerStatut(ctx, tache);
  const ongletTache = ctx.onglets.find((o) => o.id === tache.onglet_id);
  const details = detailsRemplis(ongletTache, tache);
  const occurrencesLecture = useOccurrences(tache);
  const { ouvrir: ouvrirLecture } = useEditeurTache();
  const manquee = estManquee(tache);

  async function choisir(s: Statut) {
    setEnvoi(s);
    setErreur(null);
    setConfirme(null);
    const precedent = tache.statut;
    surChangement({ ...tache, statut: s });
    const r = await changerStatut(tache.id, s);
    setEnvoi(null);
    if (!r.ok) {
      surChangement({ ...tache, statut: precedent });
      setErreur(r.erreur);
      return;
    }
    surChangement(r.valeur);
    // Le panneau est modal : la confirmation s'affiche dans le panneau, pas en notification.
    setConfirme(`Enregistré : ${libelleStatut(s)}.`);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EnTetePanneau
        surtitre={ongletTache ? nomComplet(ctx.onglets, ongletTache) : (tache.onglet?.nom ?? "")}
        teinte={teinteOnglet(ctx.onglets, ongletTache)}
        fermer={fermer}
      >
        {tache.urgente && <BadgeUrgent />}
        {manquee && <BadgeManquee />}
      </EnTetePanneau>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 md:px-8">
        <h2
          className={clsx(
            "mt-1 text-[clamp(1.75rem,4.2vw,2.4rem)] font-light leading-[1.1] tracking-[-0.02em]",
            (tache.statut === "terminee" || tache.statut === "annulee") && "text-cendre line-through decoration-1",
          )}
        >
          {tache.titre}
        </h2>

        <div className="mt-5 flex items-center gap-3 text-lg font-light text-white">
          <CalendarClock className="size-5 text-cendre" />
          <span>
            <span className="first-letter:uppercase">{jourRelatif(tache.debut)}</span>
            <span className="text-cendre"> · </span>
            <span className="tabular-nums">{plageHoraire(tache.debut, tache.fin)}</span>
          </span>
        </div>
        <p className="ml-8 text-sm text-cendre">{jourLong(tache.debut)}</p>

        <Section libelle={statutModifiable ? "Où en êtes-vous ?" : "Statut"}>
          {statutModifiable ? (
            <SelecteurStatut valeur={tache.statut} onChange={choisir} disabled={envoi !== null} />
          ) : (
            <PastilleStatut statut={tache.statut} className="text-base" />
          )}
          {erreur && (
            <p role="alert" className="mt-3 text-sm text-[#ffb3ba]">
              {erreur}
            </p>
          )}
          {confirme && (
            <p role="status" key={confirme} className="mt-3 flex items-center gap-2 text-sm text-menthe animate-fondu">
              <Check className="size-4" />
              {confirme}
            </p>
          )}
        </Section>

        {details.length > 0 && (
          <Section libelle="Détails">
            <dl className="divide-y divide-white/[0.06] rounded-[18px] border border-white/[0.07] bg-white/[0.02]">
              {details.map(({ champ, valeur }) => (
                <LigneDetail key={champ.colonne} icone={<IconeChamp nom={champ.icone} />} libelle={champ.libelle} valeur={valeur} long={champ.nature === "long"}>
                  {champ.nature === "adresse" && <LienItineraire adresse={valeur} className="mt-2" />}
                </LigneDetail>
              ))}
            </dl>
          </Section>
        )}

        <Section libelle="Assignée à">
          <div className="flex items-center gap-3">
            <Avatar personne={tache.assignee} />
            <span className="text-[0.95rem]">{tache.assignee ? (tache.assignee.id === ctx.moi.id ? "Vous" : nomAffiche(tache.assignee)) : "Personne"}</span>
          </div>
        </Section>

        {occurrencesLecture.length > 1 && (
          <div className="mt-8">
            <OccurrencesLiees occurrences={occurrencesLecture} actuelle={tache.id} ouvrir={ouvrirLecture} />
          </div>
        )}

        <MetaTache tache={tache} />

        {!statutModifiable && (
          <p className="mt-6 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-sm text-cendre">
            Cette tâche est assignée à quelqu&apos;un d&apos;autre : vous pouvez la consulter, pas la modifier.
          </p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Petits éléments                                                     */
/* ------------------------------------------------------------------ */

function Section({ libelle, icone, children }: { libelle: string; icone?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="etiquette mb-2.5 flex items-center gap-1.5 text-[0.68rem] text-cendre">
        {icone}
        {libelle}
      </h3>
      {children}
    </section>
  );
}

/**
 * Une case « détail » du formulaire, avec son libellé visible (chaque onglet a
 * ses propres cases). Les adresses prennent toute la largeur et proposent
 * l'itinéraire ; les observations sont une grande zone de texte.
 */
function ChampDetail({ champ, valeur, onChange }: { champ: DefinitionChamp; valeur: string; onChange: (v: string) => void }) {
  const large = champ.nature !== "texte";
  return (
    <label className={clsx("block", large && "sm:col-span-2")}>
      <span className="mb-1.5 block text-[0.72rem] font-medium text-cendre">{champ.libelle}</span>
      {champ.nature === "long" ? (
        <textarea
          value={valeur}
          onChange={(e) => onChange(e.target.value)}
          placeholder={champ.exemple}
          maxLength={champ.longueurMax}
          rows={5}
          className="champ min-h-32 resize-y py-3 leading-relaxed"
        />
      ) : (
        <span className="relative block">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-cendre">
            <IconeChamp nom={champ.icone} />
          </span>
          <input value={valeur} onChange={(e) => onChange(e.target.value)} placeholder={champ.exemple} maxLength={champ.longueurMax} className="champ pl-11" />
        </span>
      )}
      {champ.nature === "adresse" && valeur.trim() && <LienItineraire adresse={valeur} className="mt-2" />}
    </label>
  );
}

function PastillePersonne({
  actif,
  onClick,
  personne,
  libelle,
  detail,
}: {
  actif: boolean;
  onClick: () => void;
  personne: { id: string; nom: string | null; email: string } | null;
  libelle: string;
  detail?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={actif}
      className={clsx(
        "inline-flex min-h-11 items-center gap-2.5 rounded-full border py-1 pl-1 pr-4 text-sm transition-all duration-300",
        actif ? "border-iris bg-iris/15 text-white shadow-[0_0_0_3px_rgb(128_82_255/0.18)]" : "border-white/10 text-brume hover:border-white/25 hover:text-white",
      )}
    >
      <Avatar personne={personne} taille="sm" />
      <span className="flex flex-col items-start leading-tight">
        <span>{libelle}</span>
        {detail && <span className="text-[0.66rem] text-cendre">{detail}</span>}
      </span>
    </button>
  );
}

function LigneDetail({
  icone,
  libelle,
  valeur,
  long = false,
  children,
}: {
  icone: React.ReactNode;
  libelle: string;
  valeur: string;
  long?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 px-4 py-3">
      <span className="mt-0.5 text-cendre">{icone}</span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-cendre">{libelle}</dt>
        <dd className={clsx("break-words text-[0.95rem]", long && "whitespace-pre-line leading-relaxed")}>{valeur}</dd>
        {children}
      </div>
    </div>
  );
}

export function LienItineraire({ adresse, className }: { adresse: string; className?: string }) {
  return (
    <a
      href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adresse.trim())}`}
      target="_blank"
      rel="noopener noreferrer"
      className={clsx("inline-flex items-center gap-1.5 text-sm font-medium text-menthe hover:underline", className)}
    >
      <Navigation className="size-3.5" />
      Itinéraire
      <ExternalLink className="size-3" />
    </a>
  );
}

function MetaTache({ tache }: { tache: Tache }) {
  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-cendre">
      <span className="inline-flex items-center gap-2">
        <PuceOrigine origine={tache.origine} />
        {ORIGINES[tache.origine].legende}
      </span>
      <span aria-hidden="true">·</span>
      <span>
        par {nomAffiche(tache.createur)}, le {versParis(tache.cree_le).toFormat("d LLL")} à {heure(tache.cree_le)}
      </span>
      {tache.modifie_le !== tache.cree_le && (
        <>
          <span aria-hidden="true">·</span>
          <span>modifiée {relatif(tache.modifie_le)}</span>
        </>
      )}
    </div>
  );
}
