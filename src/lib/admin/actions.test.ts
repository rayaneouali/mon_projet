import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Tests du garde des actions admin.
 *
 * On remplace les clients Supabase par des doublures qui enregistrent chaque
 * appel. On vérifie que, pour toute personne qui n'est pas l'admin actif :
 *  - chaque action est refusée ;
 *  - le client « super-pouvoirs » (clé secrète) n'est JAMAIS créé ;
 *  - aucune écriture n'est tentée.
 */

vi.mock("@/lib/supabase/serveur", () => ({ supabaseServeur: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { supabaseServeur } from "@/lib/supabase/serveur";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { changerActivation, changerRole, changerTelephone, inviter, renvoyerInvitation } from "./actions";

const ADMIN = "a0000000-0000-4000-8000-000000000001";
const AUTRE = "a0000000-0000-4000-8000-000000000003";
/** Un compte d'une AUTRE entreprise : la base ne le montre pas à cet admin. */
const AILLEURS = "a0000000-0000-4000-8000-000000000009";
const ENTREPRISE = "e0000000-0000-4000-8000-000000000001";
const AUTRE_ENTREPRISE = "e0000000-0000-4000-8000-000000000002";
const ONGLET = "b0000000-0000-4000-8000-000000000001";
const TRANSPORT = "b0000000-0000-4000-8000-000000000002";
const POIDS_LOURD = "b0000000-0000-4000-8000-000000000003";
const POIDS_LEGER = "b0000000-0000-4000-8000-000000000004";

/** Les onglets en base : Rack (ONGLET) et Transport, qui contient Poids lourd et Poids léger. */
const ONGLETS_EN_BASE = [
  { id: ONGLET, nom: "Rack", parent_id: null },
  { id: TRANSPORT, nom: "Transport", parent_id: null },
  { id: POIDS_LOURD, nom: "Poids lourd", parent_id: TRANSPORT },
  { id: POIDS_LEGER, nom: "Poids léger", parent_id: TRANSPORT },
];

type Journal = string[];

/** Requête factice : chaque méthode est enregistrée, l'objet est « attendable ». */
function requete(journal: Journal, table: string, resultat: (appels: string[]) => unknown) {
  const appels: string[] = [];
  const cible: Record<string | symbol, unknown> = {};
  const q: unknown = new Proxy(cible, {
    get(_, prop) {
      if (prop === "then") {
        return (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(resultat(appels)).then(ok, ko);
      }
      return (...args: unknown[]) => {
        appels.push(`${String(prop)}(${JSON.stringify(args)})`);
        journal.push(`${table}.${String(prop)}(${JSON.stringify(args)})`);
        return q;
      };
    },
  });
  return q;
}

type Profil = { est_admin: boolean; actif: boolean; entreprise_id?: string | null };

/** Client « session » factice : qui est connecté, et son profil. Comme la base, il ne montre pas les comptes d'ailleurs. */
function clientSession(journal: Journal, uid: string | null, profil: Profil | null, responsableDe: string[] = [], membresDe: string[] = []) {
  return {
    auth: { getClaims: async () => ({ data: uid ? { claims: { sub: uid } } : null, error: null }) },
    from: (table: string) =>
      requete(journal, table, (appels) => {
        if (table === "profils") {
          if (appels.includes(`eq(["id","${AILLEURS}"])`)) return { data: null, error: null };
          return { data: profil && uid ? { id: uid, entreprise_id: ENTREPRISE, ...profil } : null, error: null };
        }
        if (table === "onglets") return { data: ONGLETS_EN_BASE, error: null };
        if (table === "acces_onglets" && appels.includes('eq(["role","responsable"])')) {
          return { data: responsableDe.map((onglet_id) => ({ onglet_id })), error: null };
        }
        if (table === "acces_onglets" && appels[0]?.startsWith("select")) return { data: membresDe.map((onglet_id) => ({ onglet_id })), error: null };
        return { data: null, error: null };
      }),
  };
}

type Existant = { entreprise_id: string | null; id?: string; est_admin?: boolean; actif?: boolean };

/** Client « super-pouvoirs » factice. `existant` : le compte déjà en base pour l'adresse invitée. */
function clientAdmin(journal: Journal, existant: Existant | null = null, active = false) {
  return {
    auth: {
      admin: {
        inviteUserByEmail: vi.fn(async (email: string, options: unknown) => {
          journal.push(`auth.inviteUserByEmail(${email}, ${JSON.stringify(options)})`);
          return { data: { user: { id: AUTRE } }, error: null };
        }),
        getUserById: vi.fn(async () => ({ data: { user: { id: AUTRE, email: "x@agenda.test", email_confirmed_at: active ? "2027-01-01" : null } }, error: null })),
        updateUserById: vi.fn(async (id: string, attrs: unknown) => {
          journal.push(`auth.updateUserById(${id}, ${JSON.stringify(attrs)})`);
          return { data: {}, error: null };
        }),
      },
    },
    from: (table: string) =>
      requete(journal, `admin:${table}`, (appels) => {
        if (appels.some((a) => a.startsWith('eq(["email"'))) return { data: existant, error: null };
        return { data: { email: "x@agenda.test", entreprise_id: ENTREPRISE }, error: null };
      }),
  };
}

let journal: Journal;

function connecter(uid: string | null, profil: Profil | null) {
  vi.mocked(supabaseServeur).mockResolvedValue(clientSession(journal, uid, profil) as never);
  vi.mocked(supabaseAdmin).mockReturnValue(clientAdmin(journal) as never);
}

const toutesLesActions = {
  inviter: () => inviter({ email: "nouveau@agenda.test", nom: "Nouveau", acces: [{ ongletId: ONGLET, role: "employe" }] }),
  renvoyerInvitation: () => renvoyerInvitation(AUTRE),
  changerRole: () => changerRole(AUTRE, ONGLET, "responsable"),
  retirerAcces: () => changerRole(AUTRE, ONGLET, null),
  desactiver: () => changerActivation(AUTRE, false),
  reactiver: () => changerActivation(AUTRE, true),
  changerTelephone: () => changerTelephone(AUTRE, "06 12 34 56 78"),
};

beforeEach(() => {
  journal = [];
  vi.mocked(supabaseServeur).mockReset();
  vi.mocked(supabaseAdmin).mockReset();
});

describe("seul l'admin accède aux fonctions admin", () => {
  const nonAdmins = [
    { cas: "personne non connectée", uid: null, profil: null, message: /pas connecté/ },
    { cas: "employé", uid: AUTRE, profil: { est_admin: false, actif: true }, message: /réservée à l'administrateur/ },
    { cas: "responsable", uid: AUTRE, profil: { est_admin: false, actif: true }, message: /réservée à l'administrateur/ },
    { cas: "admin désactivé", uid: ADMIN, profil: { est_admin: true, actif: false }, message: /réservée à l'administrateur/ },
    { cas: "admin sans entreprise", uid: ADMIN, profil: { est_admin: true, actif: true, entreprise_id: null }, message: /réservée à l'administrateur/ },
    { cas: "profil invisible (compte désactivé)", uid: AUTRE, profil: null, message: /réservée à l'administrateur/ },
  ];

  for (const { cas, uid, profil, message } of nonAdmins) {
    for (const [nom, action] of Object.entries(toutesLesActions)) {
      it(`${cas} : « ${nom} » est refusé sans toucher à la clé secrète`, async () => {
        connecter(uid, profil);
        const r = await action();
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.erreur).toMatch(message);
        expect(supabaseAdmin).not.toHaveBeenCalled();
        expect(journal.filter((l) => /insert|update|upsert|delete|auth\./.test(l))).toEqual([]);
      });
    }
  }
});

describe("numéro de portable (rappels SMS)", () => {
  beforeEach(() => connecter(ADMIN, { est_admin: true, actif: true }));

  it("l'admin enregistre un numéro : converti au format international, écrit avec sa session (RLS)", async () => {
    const r = await changerTelephone(AUTRE, " 06 12 34 56 78 ");
    expect(r).toEqual({ ok: true, message: "Numéro enregistré : 06 12 34 56 78." });
    expect(journal.some((l) => l.startsWith("coordonnees.upsert") && l.includes('"telephone":"+33612345678"'))).toBe(true);
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("un numéro invalide est refusé sans rien écrire", async () => {
    const r = await changerTelephone(AUTRE, "12345");
    expect(r.ok).toBe(false);
    expect(journal.filter((l) => l.startsWith("coordonnees"))).toEqual([]);
  });

  it("une saisie vide retire le numéro", async () => {
    const r = await changerTelephone(AUTRE, "  ");
    expect(r).toEqual({ ok: true, message: "Numéro retiré." });
    expect(journal.some((l) => l.startsWith("coordonnees.upsert") && l.includes('"telephone":null'))).toBe(true);
  });
});

describe("garde-fous côté admin", () => {
  beforeEach(() => connecter(ADMIN, { est_admin: true, actif: true }));

  it("l'admin ne peut pas désactiver son propre compte", async () => {
    const r = await changerActivation(ADMIN, false);
    expect(r).toEqual({ ok: false, erreur: "Vous ne pouvez pas désactiver votre propre compte." });
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it.each([
    ["email invalide", { email: "pas-un-email", nom: "", acces: [{ ongletId: ONGLET, role: "employe" }] }],
    ["aucun onglet", { email: "a@b.fr", nom: "", acces: [] }],
    ["rôle inventé (admin)", { email: "a@b.fr", nom: "", acces: [{ ongletId: ONGLET, role: "admin" }] }],
    ["onglet non valide", { email: "a@b.fr", nom: "", acces: [{ ongletId: "'; drop table--", role: "employe" }] }],
  ])("invitation refusée : %s", async (_, saisie) => {
    const r = await inviter(saisie);
    expect(r.ok).toBe(false);
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("on ne peut pas donner le rôle admin via changerRole", async () => {
    const r = await changerRole(AUTRE, ONGLET, "admin");
    expect(r).toEqual({ ok: false, erreur: "Rôle invalide." });
    expect(journal.filter((l) => l.startsWith("acces_onglets"))).toEqual([]);
  });

  it("invitation valide : email normalisé, accès écrits avec la session de l'admin (RLS)", async () => {
    const r = await inviter({ email: "  Julie.Roux@Agenda.TEST ", nom: " Julie  Roux ", acces: [{ ongletId: ONGLET, role: "employe" }] });
    expect(r).toEqual({ ok: true, message: "Invitation envoyée à julie.roux@agenda.test." });
    expect(journal.some((l) => l.startsWith("auth.inviteUserByEmail(julie.roux@agenda.test") && l.includes("Julie Roux") && l.includes("/auth/confirmer?type=invite"))).toBe(true);
    expect(journal.some((l) => l.startsWith("acces_onglets.insert"))).toBe(true);
    expect(journal.some((l) => l.startsWith("admin:acces_onglets"))).toBe(false);
  });

  it("accès « Transport » en 1 clic : le même rôle sur les deux sous-onglets, en une seule requête", async () => {
    const r = await changerRole(AUTRE, TRANSPORT, "responsable");
    expect(r).toEqual({ ok: true, message: "Désormais responsable sur tout Transport." });
    const ecritures = journal.filter((l) => /^acces_onglets\.(insert|upsert|update|delete)/.test(l));
    expect(ecritures).toHaveLength(1);
    expect(ecritures[0]).toContain(`{"profil_id":"${AUTRE}","onglet_id":"${POIDS_LOURD}","role":"responsable"}`);
    expect(ecritures[0]).toContain(`{"profil_id":"${AUTRE}","onglet_id":"${POIDS_LEGER}","role":"responsable"}`);
    expect(ecritures[0]).not.toContain(TRANSPORT);
  });

  it("retirer l'accès « Transport » le retire des deux sous-onglets", async () => {
    const r = await changerRole(AUTRE, TRANSPORT, null);
    expect(r).toEqual({ ok: true, message: "Accès retiré sur tout Transport." });
    expect(journal).toContain(`acces_onglets.in(["onglet_id",["${POIDS_LOURD}","${POIDS_LEGER}"]])`);
  });

  it("un sous-onglet se règle seul", async () => {
    const r = await changerRole(AUTRE, POIDS_LEGER, "employe");
    expect(r).toEqual({ ok: true, message: "Désormais employé." });
    expect(journal.some((l) => l.startsWith("acces_onglets.upsert") && l.includes(POIDS_LEGER) && !l.includes(POIDS_LOURD))).toBe(true);
  });

  it("un onglet inconnu est refusé", async () => {
    const r = await changerRole(AUTRE, "b0000000-0000-4000-8000-0000000000ff", "employe");
    expect(r).toEqual({ ok: false, erreur: "Onglet inconnu." });
    expect(journal.filter((l) => l.startsWith("acces_onglets"))).toEqual([]);
  });

  it("invitation avec l'accès « Transport » : accès créés sur les deux sous-onglets", async () => {
    const r = await inviter({ email: "a@b.fr", nom: "", acces: [{ ongletId: TRANSPORT, role: "employe" }] });
    expect(r.ok).toBe(true);
    const insertion = journal.find((l) => l.startsWith("acces_onglets.insert"));
    expect(insertion).toContain(POIDS_LOURD);
    expect(insertion).toContain(POIDS_LEGER);
    expect(insertion).not.toContain(TRANSPORT);
  });

  it("désactivation : profil marqué inactif ET connexion bloquée", async () => {
    const r = await changerActivation(AUTRE, false);
    expect(r.ok).toBe(true);
    expect(journal).toContain(`admin:profils.update([{"actif":false}])`);
    expect(journal).toContain(`auth.updateUserById(${AUTRE}, {"ban_duration":"876000h"})`);
  });
});

describe("l'admin d'une entreprise n'agit jamais sur une autre", () => {
  beforeEach(() => connecter(ADMIN, { est_admin: true, actif: true }));

  it.each([
    ["désactiver", () => changerActivation(AILLEURS, false)],
    ["réactiver", () => changerActivation(AILLEURS, true)],
    ["renvoyer l'invitation", () => renvoyerInvitation(AILLEURS)],
  ])("%s un compte d'une autre entreprise : refusé sans toucher à la clé secrète", async (_, action) => {
    expect(await action()).toEqual({ ok: false, erreur: "Personne inconnue." });
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("la désactivation est aussi limitée à l'entreprise dans la requête elle-même", async () => {
    await changerActivation(AUTRE, false);
    expect(journal).toContain(`admin:profils.eq(["entreprise_id","${ENTREPRISE}"])`);
  });

  it("une adresse déjà utilisée ailleurs est refusée, sans renvoyer d'invitation", async () => {
    vi.mocked(supabaseAdmin).mockReturnValue(clientAdmin(journal, { entreprise_id: AUTRE_ENTREPRISE }) as never);
    const r = await inviter({ email: "a@b.fr", nom: "", acces: [{ ongletId: ONGLET, role: "employe" }] });
    expect(r).toEqual({ ok: false, erreur: "Un compte existe déjà avec cette adresse email." });
    expect(journal.filter((l) => /^auth\.|\.(insert|update)/.test(l))).toEqual([]);
  });

  it("un compte invité est rattaché à l'entreprise de l'admin, avant de recevoir ses accès", async () => {
    await inviter({ email: "a@b.fr", nom: "", acces: [{ ongletId: ONGLET, role: "employe" }] });
    const rattachement = journal.indexOf(`admin:profils.update([{"entreprise_id":"${ENTREPRISE}"}])`);
    const acces = journal.findIndex((l) => l.startsWith("acces_onglets.insert"));
    expect(rattachement).toBeGreaterThan(-1);
    expect(acces).toBeGreaterThan(rattachement);
  });
});

describe("un responsable ajoute quelqu'un dans ses onglets, et rien de plus", () => {
  const RESPONSABLE = "a0000000-0000-4000-8000-000000000002";
  const SECRET = /^auth\.|^admin:|\.(insert|update|upsert|delete)\(/;
  const ajouter = (ongletId: string, role = "employe") => inviter({ email: "nouveau@agenda.test", nom: "", acces: [{ ongletId, role }] });

  /** Responsable de Poids lourd seulement. */
  function commeResponsable(existant: Existant | null = null, active = false, membresDe: string[] = []) {
    vi.mocked(supabaseServeur).mockResolvedValue(
      clientSession(journal, RESPONSABLE, { est_admin: false, actif: true }, [POIDS_LOURD], membresDe) as never,
    );
    vi.mocked(supabaseAdmin).mockReturnValue(clientAdmin(journal, existant, active) as never);
  }

  it("invite un employé dans son onglet : accès écrit avec SA session, sans pouvoir changer un rôle existant", async () => {
    commeResponsable();
    expect(await ajouter(POIDS_LOURD)).toEqual({ ok: true, message: "Invitation envoyée à nouveau@agenda.test." });
    const ecriture = journal.find((l) => l.startsWith("acces_onglets.upsert"))!;
    expect(ecriture).toContain(`{"profil_id":"${AUTRE}","onglet_id":"${POIDS_LOURD}","role":"employe"}`);
    expect(ecriture).toContain('"ignoreDuplicates":true');
    expect(journal.some((l) => l.startsWith("admin:acces_onglets"))).toBe(false);
  });

  it.each([
    ["nommer un responsable, même chez lui", POIDS_LOURD, "responsable", /Seul l'administrateur/],
    ["ajouter dans un onglet qui n'est pas le sien", ONGLET, "employe", /seulement dans vos onglets/],
    ["ajouter dans tout Transport quand il n'a que Poids lourd", TRANSPORT, "employe", /seulement dans vos onglets/],
    ["inventer un rôle admin", POIDS_LOURD, "admin", /Choisissez/],
  ])("refusé : %s, sans toucher à la clé secrète", async (_, ongletId, role, message) => {
    commeResponsable();
    const r = await ajouter(ongletId, role);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur).toMatch(message);
    expect(supabaseAdmin).not.toHaveBeenCalled();
    expect(journal.filter((l) => SECRET.test(l))).toEqual([]);
  });

  it.each([
    ["changer un rôle", () => changerRole(AUTRE, POIDS_LOURD, "responsable")],
    ["retirer un accès", () => changerRole(AUTRE, POIDS_LOURD, null)],
    ["désactiver un compte", () => changerActivation(AUTRE, false)],
    ["changer un numéro", () => changerTelephone(AUTRE, "06 12 34 56 78")],
  ])("refusé : %s", async (_, action) => {
    commeResponsable();
    expect(await action()).toEqual({ ok: false, erreur: "Cette action est réservée à l'administrateur." });
    expect(supabaseAdmin).not.toHaveBeenCalled();
    expect(journal.filter((l) => SECRET.test(l))).toEqual([]);
  });

  it("un collègue qui a déjà un compte est ajouté sans nouvel email", async () => {
    commeResponsable({ id: AUTRE, entreprise_id: ENTREPRISE, est_admin: false, actif: true }, true);
    expect(await ajouter(POIDS_LOURD)).toEqual({ ok: true, message: "nouveau@agenda.test a déjà un compte : accès ajouté." });
    expect(journal.some((l) => l.startsWith("auth.inviteUserByEmail"))).toBe(false);
    expect(journal.some((l) => l.startsWith("acces_onglets.upsert") && l.includes(AUTRE))).toBe(true);
  });

  it.each([
    ["d'un admin", { id: ADMIN, entreprise_id: ENTREPRISE, est_admin: true, actif: true }, /administrateur/],
    ["désactivé", { id: AUTRE, entreprise_id: ENTREPRISE, est_admin: false, actif: false }, /désactivé/],
    ["d'une autre entreprise", { id: AILLEURS, entreprise_id: AUTRE_ENTREPRISE, est_admin: false, actif: true }, /existe déjà/],
  ])("le compte %s n'est pas touché", async (_, existant, message) => {
    commeResponsable(existant, true);
    const r = await ajouter(POIDS_LOURD);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur).toMatch(message);
    expect(journal.filter((l) => /^auth\.|\.(insert|update|upsert)\(/.test(l))).toEqual([]);
  });

  it("renvoie une invitation à quelqu'un de son onglet, pas aux autres", async () => {
    commeResponsable(null, false, [POIDS_LOURD]);
    expect((await renvoyerInvitation(AUTRE)).ok).toBe(true);
    journal = [];
    vi.mocked(supabaseAdmin).mockClear();
    commeResponsable();
    expect(await renvoyerInvitation(AUTRE)).toEqual({ ok: false, erreur: "Personne inconnue." });
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });
});
