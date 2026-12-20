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
vi.mock("@/lib/sms/envoi", () => ({ envoyerSms: vi.fn() }));

import { supabaseServeur } from "@/lib/supabase/serveur";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { envoyerSms } from "@/lib/sms/envoi";
import {
  changerActivation,
  changerRole,
  changerTelephone,
  envoyerLienSms,
  inviter,
  inviterParTelephone,
  renvoyerInvitation,
} from "./actions";

const ADMIN = "a0000000-0000-4000-8000-000000000001";
const AUTRE = "a0000000-0000-4000-8000-000000000003";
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
  const cible: Record<string | symbol, unknown> = {};
  const appels: string[] = [];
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

/** Client « session » factice : qui est connecté, et son profil. `donnees` remplace le résultat d'une table. */
function clientSession(
  journal: Journal,
  uid: string | null,
  profil: { est_admin: boolean; actif: boolean } | null,
  donnees: Record<string, unknown> = {},
) {
  return {
    auth: { getClaims: async () => ({ data: uid ? { claims: { sub: uid } } : null, error: null }) },
    from: (table: string) =>
      requete(journal, table, (appels) => {
        // Le profil de la personne connectée (garde admin), ou celui d'une autre personne.
        const surMoi = appels.some((a) => a === `eq(${JSON.stringify(["id", uid])})`);
        if (table === "profils" && (surMoi || !("profils" in donnees))) return { data: profil && uid ? { id: uid, ...profil } : null, error: null };
        if (table in donnees) return { data: donnees[table], error: null };
        if (table === "onglets") return { data: ONGLETS_EN_BASE, error: null };
        return { data: null, error: null };
      }),
  };
}

/** Client « super-pouvoirs » factice. */
function clientAdmin(journal: Journal) {
  return {
    auth: {
      admin: {
        inviteUserByEmail: vi.fn(async (email: string, options: unknown) => {
          journal.push(`auth.inviteUserByEmail(${email}, ${JSON.stringify(options)})`);
          return { data: { user: { id: AUTRE } }, error: null };
        }),
        getUserById: vi.fn(async () => ({
          data: { user: { id: AUTRE, email: "x@agenda.test", email_confirmed_at: null, last_sign_in_at: dejaConnecte ? "2026-12-01T08:00:00Z" : null } },
          error: null,
        })),
        createUser: vi.fn(async (attrs: unknown) => {
          journal.push(`auth.createUser(${JSON.stringify(attrs)})`);
          return { data: { user: { id: AUTRE } }, error: null };
        }),
        generateLink: vi.fn(async (attrs: unknown) => {
          journal.push(`auth.generateLink(${JSON.stringify(attrs)})`);
          return { data: { properties: { hashed_token: "jeton123" } }, error: null };
        }),
        deleteUser: vi.fn(async (id: string) => {
          journal.push(`auth.deleteUser(${id})`);
          return { data: {}, error: null };
        }),
        updateUserById: vi.fn(async (id: string, attrs: unknown) => {
          journal.push(`auth.updateUserById(${id}, ${JSON.stringify(attrs)})`);
          return { data: {}, error: null };
        }),
      },
    },
    from: (table: string) => requete(journal, `admin:${table}`, () => ({ data: { email: "x@agenda.test" }, error: null })),
  };
}

let journal: Journal;
let dejaConnecte = false;

function connecter(uid: string | null, profil: { est_admin: boolean; actif: boolean } | null, donnees: Record<string, unknown> = {}) {
  vi.mocked(supabaseServeur).mockResolvedValue(clientSession(journal, uid, profil, donnees) as never);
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
  inviterParTelephone: () => inviterParTelephone({ telephone: "06 12 34 56 78", nom: "Nouveau", acces: [{ ongletId: ONGLET, role: "employe" }] }),
  envoyerLienSms: () => envoyerLienSms(AUTRE),
};

beforeEach(() => {
  journal = [];
  dejaConnecte = false;
  vi.mocked(supabaseServeur).mockReset();
  vi.mocked(supabaseAdmin).mockReset();
  vi.mocked(envoyerSms).mockReset();
  vi.mocked(envoyerSms).mockResolvedValue({ ok: true, simule: false, detail: "envoyé" });
});

describe("seul l'admin accède aux fonctions admin", () => {
  const nonAdmins = [
    { cas: "personne non connectée", uid: null, profil: null, message: /pas connecté/ },
    { cas: "employé", uid: AUTRE, profil: { est_admin: false, actif: true }, message: /réservée à l'administrateur/ },
    { cas: "responsable", uid: AUTRE, profil: { est_admin: false, actif: true }, message: /réservée à l'administrateur/ },
    { cas: "admin désactivé", uid: ADMIN, profil: { est_admin: true, actif: false }, message: /réservée à l'administrateur/ },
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
        expect(envoyerSms).not.toHaveBeenCalled();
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

describe("invitation par SMS", () => {
  const ACCES = [{ ongletId: ONGLET, role: "employe" }];

  it("crée un compte sans email réel, écrit accès et numéro avec la session de l'admin, puis envoie le lien par SMS", async () => {
    connecter(ADMIN, { est_admin: true, actif: true });
    const r = await inviterParTelephone({ telephone: " 06 12 34 56 78 ", nom: " Samir ", acces: ACCES });
    expect(r).toEqual({ ok: true, message: "Invitation envoyée par SMS au 06 12 34 56 78." });

    const creation = journal.find((l) => l.startsWith("auth.createUser"));
    expect(creation).toMatch(/"email":"tel-[a-z0-9]{12}@comptes\.teamlink\.invalid"/);
    expect(creation).toContain('"email_confirm":true');
    expect(creation).not.toContain("0612345678");
    expect(creation).not.toContain("33612345678");
    expect(journal.some((l) => l.startsWith("acces_onglets.insert"))).toBe(true);
    expect(journal.some((l) => l.startsWith("coordonnees.insert") && l.includes('"telephone":"+33612345678"'))).toBe(true);
    expect(journal.some((l) => l.startsWith("admin:acces_onglets") || l.startsWith("admin:coordonnees"))).toBe(false);
    expect(journal.some((l) => l.startsWith("auth.generateLink") && l.includes('"type":"recovery"'))).toBe(true);

    expect(envoyerSms).toHaveBeenCalledTimes(1);
    const [numero, texte] = vi.mocked(envoyerSms).mock.calls[0];
    expect(numero).toBe("+33612345678");
    expect(texte).toContain("Samir");
    expect(texte).toContain("/auth/confirmer?token_hash=jeton123&type=recovery&bienvenue=1");
  });

  it("SMS non activés sur le serveur : le compte est créé et le message le dit", async () => {
    connecter(ADMIN, { est_admin: true, actif: true });
    vi.mocked(envoyerSms).mockResolvedValue({ ok: true, simule: true, detail: "journal" });
    const r = await inviterParTelephone({ telephone: "0612345678", nom: "Samir", acces: ACCES });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.message).toMatch(/SMS simulé/);
  });

  it("SMS refusé par l'opérateur : le compte reste créé, et le message dit comment renvoyer le lien", async () => {
    connecter(ADMIN, { est_admin: true, actif: true });
    vi.mocked(envoyerSms).mockResolvedValue({ ok: false, simule: false, detail: "refusé par OVH." });
    const r = await inviterParTelephone({ telephone: "0612345678", nom: "Samir", acces: ACCES });
    expect(r).toEqual({
      ok: true,
      attention: true,
      message: "Le compte de Samir est créé, mais le SMS n'est pas parti (refusé par OVH). Cliquez « Renvoyer » sur sa fiche dans Équipe dès que les SMS fonctionnent.",
    });
    expect(journal.some((l) => l.startsWith("auth.deleteUser"))).toBe(false);
    expect(journal.some((l) => l.startsWith("coordonnees.insert"))).toBe(true);
  });

  it.each([
    ["numéro invalide", { telephone: "12345", nom: "Samir", acces: ACCES }],
    ["nom manquant", { telephone: "0612345678", nom: "  ", acces: ACCES }],
    ["aucun onglet", { telephone: "0612345678", nom: "Samir", acces: [] }],
    ["rôle admin", { telephone: "0612345678", nom: "Samir", acces: [{ ongletId: ONGLET, role: "admin" }] }],
  ])("refusée sans rien créer : %s", async (_, saisie) => {
    connecter(ADMIN, { est_admin: true, actif: true });
    const r = await inviterParTelephone(saisie);
    expect(r.ok).toBe(false);
    expect(supabaseAdmin).not.toHaveBeenCalled();
    expect(envoyerSms).not.toHaveBeenCalled();
  });

  it("un numéro déjà utilisé est refusé avant de créer quoi que ce soit", async () => {
    connecter(ADMIN, { est_admin: true, actif: true }, { coordonnees: { profil_id: AUTRE } });
    const r = await inviterParTelephone({ telephone: "0612345678", nom: "Samir", acces: ACCES });
    expect(r).toEqual({ ok: false, erreur: "Ce numéro est déjà utilisé par un autre compte." });
    expect(supabaseAdmin).not.toHaveBeenCalled();
    expect(envoyerSms).not.toHaveBeenCalled();
  });
});

describe("lien de mot de passe par SMS", () => {
  const PERSONNE = { profils: { email: "tel-abcdefghijkl@comptes.teamlink.invalid", nom: "Samir", actif: true } };

  it("première connexion pas encore faite : nouveau lien d'invitation", async () => {
    connecter(ADMIN, { est_admin: true, actif: true }, { ...PERSONNE, coordonnees: { telephone: "+33612345678" } });
    const r = await envoyerLienSms(AUTRE);
    expect(r).toEqual({ ok: true, message: "Lien envoyé par SMS au 06 12 34 56 78." });
    const [numero, texte] = vi.mocked(envoyerSms).mock.calls[0];
    expect(numero).toBe("+33612345678");
    expect(texte).toContain("&bienvenue=1");
  });

  it("compte déjà utilisé : lien de réinitialisation (mot de passe oublié)", async () => {
    dejaConnecte = true;
    connecter(ADMIN, { est_admin: true, actif: true }, { ...PERSONNE, coordonnees: { telephone: "+33612345678" } });
    const r = await envoyerLienSms(AUTRE);
    expect(r.ok).toBe(true);
    const [, texte] = vi.mocked(envoyerSms).mock.calls[0];
    expect(texte).toContain("type=recovery");
    expect(texte).not.toContain("bienvenue");
  });

  it("sans numéro enregistré : refusé, aucun lien préparé", async () => {
    connecter(ADMIN, { est_admin: true, actif: true }, { ...PERSONNE, coordonnees: null });
    const r = await envoyerLienSms(AUTRE);
    expect(r).toEqual({ ok: false, erreur: "Aucun numéro de portable pour cette personne." });
    expect(supabaseAdmin).not.toHaveBeenCalled();
    expect(envoyerSms).not.toHaveBeenCalled();
  });

  it("compte désactivé : refusé", async () => {
    connecter(ADMIN, { est_admin: true, actif: true }, { profils: { ...PERSONNE.profils, actif: false }, coordonnees: { telephone: "+33612345678" } });
    const r = await envoyerLienSms(AUTRE);
    expect(r).toEqual({ ok: false, erreur: "Ce compte est désactivé : réactivez-le d'abord." });
    expect(envoyerSms).not.toHaveBeenCalled();
  });
});
