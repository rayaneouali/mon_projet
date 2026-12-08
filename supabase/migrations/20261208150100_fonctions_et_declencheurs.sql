-- =============================================================================
-- 2. FONCTIONS ET DÉCLENCHEURS
-- =============================================================================
-- Un « déclencheur » est un petit programme stocké dans la base qui s'exécute
-- tout seul à chaque création / modification. Le navigateur ne peut pas le
-- contourner.
--
-- Les fonctions sont rangées dans un schéma « prive » qui n'est PAS exposé par
-- l'API : on ne peut pas les appeler directement depuis le navigateur, elles
-- servent uniquement aux règles RLS et aux déclencheurs.
-- =============================================================================

create schema if not exists prive;
revoke all on schema prive from public;
grant usage on schema prive to authenticated, service_role;


-- -----------------------------------------------------------------------------
-- Fonctions « qui suis-je ? » (utilisées par les règles RLS)
-- SECURITY DEFINER : elles lisent les tables sans repasser par les règles RLS,
-- ce qui évite les boucles infinies (une règle qui lit une table protégée par
-- une règle qui lit la même table...).
-- -----------------------------------------------------------------------------

-- Vrai si la personne connectée est l'admin ET que son compte est actif.
create or replace function prive.est_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select p.est_admin and p.actif from public.profils p where p.id = (select auth.uid())),
    false
  );
$$;

-- Vrai si le compte de la personne connectée est actif.
create or replace function prive.est_actif()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.actif from public.profils p where p.id = (select auth.uid())), false);
$$;

-- Les onglets auxquels la personne connectée a accès (quel que soit le rôle).
create or replace function prive.mes_onglets()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select a.onglet_id
  from public.acces_onglets a
  join public.profils p on p.id = a.profil_id
  where a.profil_id = (select auth.uid()) and p.actif;
$$;

-- Les onglets dont la personne connectée est responsable.
create or replace function prive.onglets_responsable()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select a.onglet_id
  from public.acces_onglets a
  join public.profils p on p.id = a.profil_id
  where a.profil_id = (select auth.uid()) and p.actif and a.role = 'responsable';
$$;

-- Les personnes qui partagent au moins un onglet avec la personne connectée.
create or replace function prive.collegues()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select distinct autre.profil_id
  from public.acces_onglets moi_acces
  join public.profils moi on moi.id = moi_acces.profil_id
  join public.acces_onglets autre on autre.onglet_id = moi_acces.onglet_id
  where moi_acces.profil_id = (select auth.uid()) and moi.actif;
$$;

-- Vrai si la personne fait partie de « l'encadrement » de l'onglet :
-- admin, ou responsable de cet onglet.
create or replace function prive.est_encadrement(p_profil uuid, p_onglet uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profils p
    where p.id = p_profil
      and (
        p.est_admin
        or exists (
          select 1 from public.acces_onglets a
          where a.profil_id = p_profil and a.onglet_id = p_onglet and a.role = 'responsable'
        )
      )
  );
$$;

-- Vrai si la personne peut recevoir une tâche de cet onglet :
-- compte actif, et admin ou membre de l'onglet.
create or replace function prive.peut_etre_assigne(p_profil uuid, p_onglet uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profils p
    where p.id = p_profil
      and p.actif
      and (
        p.est_admin
        or exists (
          select 1 from public.acces_onglets a
          where a.profil_id = p_profil and a.onglet_id = p_onglet
        )
      )
  );
$$;


-- -----------------------------------------------------------------------------
-- Déclencheur : création d'un compte → création du profil.
-- Le nom peut être fourni lors de l'invitation (métadonnée « nom »).
-- -----------------------------------------------------------------------------
create or replace function prive.creer_profil()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profils (id, email, nom)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'nom', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger profil_a_la_creation_du_compte
  after insert on auth.users
  for each row execute function prive.creer_profil();

-- Si l'email du compte change, on le recopie dans le profil.
create or replace function prive.synchroniser_email()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profils set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger profil_email_synchronise
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function prive.synchroniser_email();


-- -----------------------------------------------------------------------------
-- Petite fonction : transforme un texte vide ou fait d'espaces en « rien ».
-- -----------------------------------------------------------------------------
create or replace function prive.texte_ou_null(p text)
returns text
language sql immutable set search_path = ''
as $$
  select nullif(btrim(p), '');
$$;


-- -----------------------------------------------------------------------------
-- Déclencheur : AVANT la création d'une tâche.
--   1. « Créée par » = la personne connectée (impossible de mentir).
--   2. L'origine (couleur) est calculée selon son rôle dans l'onglet.
--   3. La personne assignée doit avoir accès à l'onglet.
-- -----------------------------------------------------------------------------
create or replace function prive.taches_avant_creation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  -- Appel depuis l'application : le créateur est forcément la personne connectée.
  -- (Sans utilisateur connecté, c'est un script d'administration ou le seed.)
  if v_uid is not null then
    new.cree_par := v_uid;
  end if;

  if new.cree_par is null then
    raise exception 'Le créateur de la tâche est inconnu.' using errcode = '23502';
  end if;

  new.origine := case
    when prive.est_encadrement(new.cree_par, new.onglet_id) then 'encadrement'::public.origine_tache
    else 'employe'::public.origine_tache
  end;

  new.titre := btrim(new.titre);
  new.vehicule := prive.texte_ou_null(new.vehicule);
  new.client := prive.texte_ou_null(new.client);
  new.adresse := prive.texte_ou_null(new.adresse);
  new.cree_le := now();
  new.modifie_le := now();

  if new.assignee_id is not null and not prive.peut_etre_assigne(new.assignee_id, new.onglet_id) then
    raise exception 'La personne assignée n''a pas accès à cet onglet.' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger taches_avant_creation
  before insert on public.taches
  for each row execute function prive.taches_avant_creation();


-- -----------------------------------------------------------------------------
-- Déclencheur : AVANT la modification d'une tâche.
--   1. « Créée par », origine et date de création ne changent jamais.
--   2. Déplacer une tâche vers un autre onglet : admin, ou responsable des deux.
--   3. Un employé, sur une tâche qu'un autre lui a assignée, ne peut changer
--      QUE le statut.
--   4. La personne assignée doit avoir accès à l'onglet.
-- (Les règles RLS décident en plus QUELLES tâches chacun peut modifier.)
-- -----------------------------------------------------------------------------
create or replace function prive.taches_avant_modification()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if new.cree_par is distinct from old.cree_par
     or new.origine is distinct from old.origine
     or new.cree_le is distinct from old.cree_le then
    raise exception 'Le créateur, l''origine et la date de création d''une tâche ne peuvent pas être modifiés.'
      using errcode = '42501';
  end if;

  if v_uid is not null and not prive.est_admin() then
    if new.onglet_id is distinct from old.onglet_id
       and not (
         old.onglet_id in (select prive.onglets_responsable())
         and new.onglet_id in (select prive.onglets_responsable())
       ) then
      raise exception 'Seul un responsable des deux onglets peut déplacer une tâche vers un autre onglet.'
        using errcode = '42501';
    end if;

    if old.onglet_id not in (select prive.onglets_responsable())
       and old.cree_par <> v_uid
       and (new.titre, new.debut, new.fin, new.vehicule, new.client, new.adresse,
            new.urgente, new.assignee_id, new.onglet_id)
           is distinct from
           (old.titre, old.debut, old.fin, old.vehicule, old.client, old.adresse,
            old.urgente, old.assignee_id, old.onglet_id) then
      raise exception 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.'
        using errcode = '42501';
    end if;
  end if;

  if new.assignee_id is not null
     and (new.assignee_id is distinct from old.assignee_id or new.onglet_id is distinct from old.onglet_id)
     and not prive.peut_etre_assigne(new.assignee_id, new.onglet_id) then
    raise exception 'La personne assignée n''a pas accès à cet onglet.' using errcode = '23514';
  end if;

  new.titre := btrim(new.titre);
  new.vehicule := prive.texte_ou_null(new.vehicule);
  new.client := prive.texte_ou_null(new.client);
  new.adresse := prive.texte_ou_null(new.adresse);
  new.modifie_le := now();
  return new;
end;
$$;

create trigger taches_avant_modification
  before update on public.taches
  for each row execute function prive.taches_avant_modification();


-- -----------------------------------------------------------------------------
-- Droits d'exécution : uniquement les utilisateurs connectés (et le serveur).
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema prive from public, anon;
grant execute on all functions in schema prive to authenticated, service_role;
