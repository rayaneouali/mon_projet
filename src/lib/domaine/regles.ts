import type { Contexte, Role, Tache } from "./types";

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

export function peutCreerDans(ctx: Contexte, ongletId: string) {
  return roleDans(ctx, ongletId) !== null;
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

/** Onglets dans lesquels je peux créer une tâche. */
export function ongletsCreables(ctx: Contexte) {
  return ctx.onglets.filter((o) => peutCreerDans(ctx, o.id));
}
