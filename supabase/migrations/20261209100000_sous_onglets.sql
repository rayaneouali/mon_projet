-- =============================================================================
-- 5. SOUS-ONGLETS
-- =============================================================================
-- Un onglet peut contenir des sous-onglets (un seul niveau). Exemple :
--   Transport → Poids lourd, Poids léger
--
-- Règles, appliquées par la base elle-même :
--   - une tâche appartient toujours à un onglet « final » (un onglet sans
--     sous-onglet), jamais directement à « Transport » ;
--   - un accès (employé / responsable) se donne sur un onglet final ;
--   - un onglet parent est visible dès qu'on a accès à l'un de ses sous-onglets.
--
-- Ajouter un sous-onglet plus tard = UNE ligne (dans une nouvelle migration) :
--   insert into public.onglets (slug, nom, ordre, parent_id)
--   values ('frigo', 'Frigorifique', 3, (select id from public.onglets where slug = 'transport'));
--
-- Si l'onglet parent avait déjà des tâches et des accès (un onglet qu'on
-- découpe après coup), son PREMIER sous-onglet les reprend automatiquement.
-- =============================================================================

alter table public.onglets
  add column parent_id uuid references public.onglets (id) on delete restrict,
  add constraint onglets_pas_son_propre_parent check (parent_id is distinct from id);

create index onglets_parent_idx on public.onglets (parent_id);

comment on column public.onglets.parent_id is
  'Vide = onglet principal. Rempli = sous-onglet de cet onglet (un seul niveau).';
comment on table public.onglets is
  'Une ligne par activité. Une ligne avec parent_id = un sous-onglet (ex. Poids lourd dans Transport).';


-- -----------------------------------------------------------------------------
-- Fonctions d'aide
-- -----------------------------------------------------------------------------

-- Vrai si l'onglet n'a aucun sous-onglet : c'est là que vivent tâches et accès.
create or replace function prive.est_onglet_final(p_onglet uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (select 1 from public.onglets o where o.parent_id = p_onglet);
$$;

-- Les onglets que la personne connectée peut voir : ceux où elle a un accès,
-- plus leurs onglets parents (pour afficher « Transport » à un employé de
-- « Poids lourd »).
create or replace function prive.onglets_visibles()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select m.id from prive.mes_onglets() as m(id)
  union
  select o.parent_id
  from public.onglets o
  where o.parent_id is not null
    and o.id in (select prive.mes_onglets());
$$;


-- -----------------------------------------------------------------------------
-- Déclencheurs : la forme de l'arbre des onglets
-- -----------------------------------------------------------------------------

-- AVANT : un seul niveau de sous-onglets.
create or replace function prive.onglets_verifier_parent()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;

  if exists (select 1 from public.onglets p where p.id = new.parent_id and p.parent_id is not null) then
    raise exception 'Un sous-onglet ne peut pas contenir lui-même de sous-onglets (un seul niveau).'
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' and exists (select 1 from public.onglets e where e.parent_id = new.id) then
    raise exception 'L''onglet « % » contient des sous-onglets : il ne peut pas devenir lui-même un sous-onglet.', new.nom
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger onglets_verifier_parent
  before insert or update of parent_id on public.onglets
  for each row execute function prive.onglets_verifier_parent();

-- APRÈS : le premier sous-onglet reprend les accès puis les tâches du parent.
-- (Les accès d'abord : la personne assignée à une tâche doit avoir accès à
-- son onglet.)
create or replace function prive.onglets_reprendre_contenu_du_parent()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.parent_id is null then
    return null;
  end if;

  insert into public.acces_onglets (profil_id, onglet_id, role, cree_le)
  select a.profil_id, new.id, a.role, a.cree_le
  from public.acces_onglets a
  where a.onglet_id = new.parent_id
  on conflict (profil_id, onglet_id) do nothing;

  update public.taches set onglet_id = new.id where onglet_id = new.parent_id;

  delete from public.acces_onglets where onglet_id = new.parent_id;

  return null;
end;
$$;

create trigger onglets_reprendre_contenu_du_parent
  after insert or update of parent_id on public.onglets
  for each row execute function prive.onglets_reprendre_contenu_du_parent();


-- -----------------------------------------------------------------------------
-- Déclencheurs : tâches et accès uniquement sur un onglet final
-- -----------------------------------------------------------------------------
create or replace function prive.taches_onglet_final()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not prive.est_onglet_final(new.onglet_id) then
    raise exception 'Une tâche se range dans un sous-onglet (par exemple Poids lourd ou Poids léger), pas directement dans un onglet qui en contient.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Le nom commence par « a_ » pour passer avant les autres déclencheurs de la
-- table (PostgreSQL les exécute par ordre alphabétique).
create trigger a_taches_onglet_final
  before insert or update of onglet_id on public.taches
  for each row execute function prive.taches_onglet_final();

create or replace function prive.acces_onglet_final()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not prive.est_onglet_final(new.onglet_id) then
    raise exception 'Un accès se donne sur un sous-onglet, pas directement sur un onglet qui en contient.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger acces_onglet_final
  before insert or update of onglet_id on public.acces_onglets
  for each row execute function prive.acces_onglet_final();


-- -----------------------------------------------------------------------------
-- Modification d'une tâche : même règles qu'avant, avec une seule exception.
-- Quand un onglet est découpé, ses tâches descendent dans son premier
-- sous-onglet. Une tâche assignée à un compte désactivé doit pouvoir suivre
-- (sinon le découpage échouerait). Ce cas ne se produit qu'au découpage : un
-- onglet qui a des sous-onglets ne peut plus contenir de tâches.
-- -----------------------------------------------------------------------------
create or replace function prive.taches_avant_modification()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_descend_dans_sous_onglet boolean;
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

  v_descend_dans_sous_onglet :=
    new.assignee_id is not distinct from old.assignee_id
    and exists (select 1 from public.onglets o where o.id = new.onglet_id and o.parent_id = old.onglet_id);

  if new.assignee_id is not null
     and (new.assignee_id is distinct from old.assignee_id or new.onglet_id is distinct from old.onglet_id)
     and not v_descend_dans_sous_onglet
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


-- -----------------------------------------------------------------------------
-- Règle de lecture des onglets : on voit aussi le parent de ses sous-onglets.
-- -----------------------------------------------------------------------------
drop policy "onglets : lecture" on public.onglets;

create policy "onglets : lecture"
  on public.onglets for select to authenticated
  using (
    (select prive.est_admin())
    or id in (select prive.onglets_visibles())
  );


-- -----------------------------------------------------------------------------
-- Droits d'exécution des nouvelles fonctions
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema prive from public, anon;
grant execute on all functions in schema prive to authenticated, service_role;


-- -----------------------------------------------------------------------------
-- Les onglets de la V1 : Rack, Transport (Poids lourd, Poids léger), TP
-- -----------------------------------------------------------------------------
update public.onglets set slug = 'rack', nom = 'Rack', ordre = 1 where slug = 'rayonnage';
update public.onglets set ordre = 2 where slug = 'transport';

insert into public.onglets (slug, nom, ordre) values ('tp', 'TP', 3)
on conflict (slug) do nothing;

-- Poids lourd est créé en premier : il reprend les tâches et accès existants
-- de Transport (bases déjà remplies).
insert into public.onglets (slug, nom, ordre, parent_id)
select 'poids-lourd', 'Poids lourd', 1, t.id from public.onglets t where t.slug = 'transport'
on conflict (slug) do nothing;

insert into public.onglets (slug, nom, ordre, parent_id)
select 'poids-leger', 'Poids léger', 2, t.id from public.onglets t where t.slug = 'transport'
on conflict (slug) do nothing;

-- Un accès « Transport » donnait accès à toute l'activité : on le recopie sur
-- Poids léger, avec le même rôle.
insert into public.acces_onglets (profil_id, onglet_id, role, cree_le)
select a.profil_id, leger.id, a.role, a.cree_le
from public.acces_onglets a
join public.onglets lourd on lourd.id = a.onglet_id and lourd.slug = 'poids-lourd'
join public.onglets leger on leger.slug = 'poids-leger'
on conflict (profil_id, onglet_id) do nothing;
