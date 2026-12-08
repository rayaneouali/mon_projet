-- =============================================================================
-- 1. SCHÉMA : les tables de l'agenda
-- =============================================================================
-- Vocabulaire :
--   onglet        = une entreprise (Rayonnage, Transport, ...)
--   profil        = une personne qui peut se connecter
--   acces_onglets = qui a accès à quel onglet, avec quel rôle
--   tache         = un événement du calendrier
-- Les règles de sécurité (RLS) sont dans la migration « regles_rls ».
-- =============================================================================

-- Rôle d'une personne dans un onglet. « Aucun accès » = pas de ligne.
create type public.role_onglet as enum ('employe', 'responsable');

-- Statut d'une tâche.
create type public.statut_tache as enum ('a_faire', 'en_cours', 'terminee', 'annulee');

-- Qui a créé la tâche : un employé, ou l'encadrement (admin / responsable).
-- C'est cette valeur qui donne la couleur de la tâche dans l'interface.
create type public.origine_tache as enum ('employe', 'encadrement');


-- -----------------------------------------------------------------------------
-- Onglets (une ligne = une entreprise). Ajouter un onglet = ajouter une ligne.
-- -----------------------------------------------------------------------------
create table public.onglets (
  id       uuid primary key default gen_random_uuid(),
  slug     text not null unique
           constraint onglets_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nom      text not null
           constraint onglets_nom_non_vide check (length(btrim(nom)) between 1 and 60),
  ordre    integer not null default 0,
  cree_le  timestamptz not null default now()
);

comment on table public.onglets is 'Une ligne par entreprise ; chaque ligne devient un onglet de l''application.';
comment on column public.onglets.slug is 'Identifiant court utilisé dans l''adresse web : /onglet/<slug>.';


-- -----------------------------------------------------------------------------
-- Profils (une ligne par compte, créée automatiquement à la création du compte).
-- -----------------------------------------------------------------------------
create table public.profils (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  nom        text
             constraint profils_nom_longueur check (nom is null or length(btrim(nom)) between 1 and 80),
  est_admin  boolean not null default false,
  actif      boolean not null default true,
  cree_le    timestamptz not null default now()
);

comment on column public.profils.est_admin is 'Le patron : voit et gère tout. Ne se change que par script/SQL, jamais depuis l''application.';
comment on column public.profils.actif is 'Faux = compte désactivé : la personne ne voit plus rien.';


-- -----------------------------------------------------------------------------
-- Accès aux onglets : un seul rôle par personne et par onglet.
-- -----------------------------------------------------------------------------
create table public.acces_onglets (
  profil_id  uuid not null references public.profils (id) on delete cascade,
  onglet_id  uuid not null references public.onglets (id) on delete cascade,
  role       public.role_onglet not null default 'employe',
  cree_le    timestamptz not null default now(),
  primary key (profil_id, onglet_id)
);

create index acces_onglets_onglet_idx on public.acces_onglets (onglet_id);


-- -----------------------------------------------------------------------------
-- Tâches.
-- Seuls le titre et la date/heure de début sont obligatoires.
-- -----------------------------------------------------------------------------
create table public.taches (
  id           uuid primary key default gen_random_uuid(),
  onglet_id    uuid not null references public.onglets (id) on delete restrict,
  titre        text not null
               constraint taches_titre_non_vide check (length(btrim(titre)) between 1 and 200),
  debut        timestamptz not null,
  fin          timestamptz,
  vehicule     text constraint taches_vehicule_longueur check (vehicule is null or length(vehicule) <= 120),
  client       text constraint taches_client_longueur check (client is null or length(client) <= 160),
  adresse      text constraint taches_adresse_longueur check (adresse is null or length(adresse) <= 300),
  statut       public.statut_tache not null default 'a_faire',
  urgente      boolean not null default false,
  assignee_id  uuid references public.profils (id) on delete set null,
  -- Rempli par la base (déclencheur) : impossible de se faire passer pour un autre.
  cree_par     uuid not null default auth.uid() references public.profils (id) on delete restrict,
  -- Calculé par la base à la création, puis figé.
  origine      public.origine_tache not null default 'employe',
  cree_le      timestamptz not null default now(),
  modifie_le   timestamptz not null default now(),
  constraint taches_fin_apres_debut check (fin is null or fin >= debut)
);

comment on column public.taches.origine is 'employe = créée par un employé (couleur ambre) ; encadrement = créée par l''admin ou un responsable (couleur violette). Figée à la création.';

create index taches_onglet_debut_idx on public.taches (onglet_id, debut);
create index taches_assignee_idx on public.taches (assignee_id);
create index taches_cree_par_idx on public.taches (cree_par);
create index taches_ouvertes_debut_idx on public.taches (debut) where statut in ('a_faire', 'en_cours');
