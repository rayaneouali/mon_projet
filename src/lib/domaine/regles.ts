import type { Contexte, Role, Tache } from "./types";
import { estOngletFinal, ongletsFinaux, sousOnglets } from "./onglets";

/**
 * Miroir, côté interface, des règles appliquées par la base (RLS + déclencheurs).
 * Sert UNIQUEMENT à afficher ou masquer des boutons : même si quelqu'un
 * contournait l'interface, la base refuserait l'opération.
 */

export function roleDans(ctx: Contexte, ongletId: string): Role | "admin" | null {
  if (ctx.moi.est_admin) return "admin";
  return ctx.mesRoles[ongletId] ?? null;
}

export function estEncadrement(ctx: Contexte, ongletId: string) {
  const r = roleDans(ctx, ongletId);
  return r === "admin" || r === "responsable";
}

/** Les tâches se rangent toujours dans un onglet final (jamais directement dans Transport). */
export function peutCreerDans(ctx: Contexte, ongletId: string) {
  return estOngletFinal(ctx.onglets, ongletId) && roleDans(ctx, ongletId) !== null;
}

/** Peut modifier tous les champs (titre, dates, assignation…). */
export function peutModifierEntierement(ctx: Contexte, t: Pick<Tache, "onglet_id" | "cree_par" | "assignee_id">) {
  if (estEncadrement(ctx, t.onglet_id)) return true;
  if (roleDans(ctx, t.onglet_id) !== "employe") return false;
  return t.cree_par === ctx.moi.id && (t.assignee_id === null || t.assignee_id === ctx.moi.id);
}

/** Peut au moins changer le statut. */
export function peutChangerStatut(ctx: Contexte, t: Pick<Tache, "onglet_id" | "cree_par" | "assignee_id">) {
  if (peutModifierEntierement(ctx, t)) return true;
  return roleDans(ctx, t.onglet_id) === "employe" && t.assignee_id === ctx.moi.id;
}

export function peutSupprimer(ctx: Contexte, t: Pick<Tache, "onglet_id">) {
  return estEncadrement(ctx, t.onglet_id);
}

/** Personnes à qui je peux assigner une tâche de cet onglet. */
export function assignablesDans(ctx: Contexte, ongletId: string) {
  if (!estEncadrement(ctx, ongletId)) {
    return ctx.personnes.filter((p) => p.id === ctx.moi.id);
  }
  const membres = new Set(ctx.acces.filter((a) => a.onglet_id === ongletId).map((a) => a.profil_id));
  return ctx.personnes.filter((p) => membres.has(p.id) || (ctx.moi.est_admin && p.id === ctx.moi.id));
}

/** Onglets (finaux) dans lesquels je peux créer une tâche, dans l'ordre d'affichage. */
export function ongletsCreables(ctx: Contexte) {
  return ongletsFinaux(ctx.onglets).filter((o) => peutCreerDans(ctx, o.id));
}

/**
 * Onglet proposé par défaut pour une nouvelle tâche, selon la page affichée.
 * Sur « Transport » : le sous-onglet filtré (?sous=…), sinon le premier où je peux créer.
 */
export function ongletParDefaut(ctx: Contexte, slug: string | null, sous: string | null): string | null {
  const onglet = ctx.onglets.find((o) => o.slug === slug);
  if (!onglet) return null;
  const enfants = sousOnglets(ctx.onglets, onglet.id);
  if (enfants.length === 0) return onglet.id;
  const possibles = enfants.filter((e) => peutCreerDans(ctx, e.id));
  return (possibles.find((e) => e.slug === sous) ?? possibles[0])?.id ?? null;
}

/** Onglets (finaux) vers lesquels l'encadrement peut déplacer une tâche. */
export function ongletsEncadres(ctx: Contexte) {
  return ongletsFinaux(ctx.onglets).filter((o) => estEncadrement(ctx, o.id));
}
