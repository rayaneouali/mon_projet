-- =============================================================================
-- 8. SECTEUR COMMERCIAL
-- =============================================================================
-- Nouvel onglet « Commercial », avec ses propres cases de tâche :
--   client, lieu, nom du commercial, observations.
-- Deux nouvelles colonnes (lieu, commercial), suivant exactement les mêmes
-- règles que les autres (un employé ne change que le statut d'une tâche
-- qu'on lui a assignée).
-- =============================================================================

alter table public.taches
  add column lieu text
    constraint taches_lieu_longueur check (lieu is null or length(lieu) <= 300),
  add column commercial text
    constraint taches_commercial_longueur check (commercial is null or length(commercial) <= 120);

-- Cases autorisées dans la liste d'un onglet : + lieu, commercial.
alter table public.onglets drop constraint onglets_champs_connus;
alter table public.onglets add constraint onglets_champs_connus check (
  champs <@ array['vehicule', 'immatriculation', 'client', 'adresse', 'chauffeur', 'code_tournee',
                  'chef_equipe', 'adresse_chargement', 'adresse_livraison', 'observations',
                  'lieu', 'commercial']::text[]
);

grant insert (lieu, commercial) on public.taches to authenticated;
grant update (lieu, commercial) on public.taches to authenticated;

-- L'onglet (après Rack, Transport et TP). Personne n'y a encore de rôle :
-- l'admin le donne dans Équipe.
insert into public.onglets (slug, nom, ordre, champs)
values ('commercial', 'Commercial', 4, '{client,lieu,commercial,observations}')
on conflict (slug) do nothing;

-- -----------------------------------------------------------------------------
-- Déclencheurs des tâches : mêmes règles, avec les deux nouvelles colonnes.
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
  new.chauffeur := prive.texte_ou_null(new.chauffeur);
  new.code_tournee := prive.texte_ou_null(new.code_tournee);
  new.chef_equipe := prive.texte_ou_null(new.chef_equipe);
  new.adresse_chargement := prive.texte_ou_null(new.adresse_chargement);
  new.adresse_livraison := prive.texte_ou_null(new.adresse_livraison);
  new.observations := prive.texte_ou_null(new.observations);
  new.lieu := prive.texte_ou_null(new.lieu);
  new.commercial := prive.texte_ou_null(new.commercial);
  new.cree_le := now();
  new.modifie_le := now();

  if new.assignee_id is not null and not prive.peut_etre_assigne(new.assignee_id, new.onglet_id) then
    raise exception 'La personne assignée n''a pas accès à cet onglet.' using errcode = '23514';
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Modification d'une tâche : mêmes règles qu'avant (voir la migration des
-- sous-onglets). Les nouveaux champs sont aussi verrouillés pour un employé sur
-- une tâche qu'un autre lui a assignée : il ne peut toujours changer QUE le statut.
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
            new.chauffeur, new.code_tournee, new.chef_equipe, new.adresse_chargement,
            new.adresse_livraison, new.observations, new.lieu, new.commercial,
            new.urgente, new.assignee_id, new.onglet_id)
           is distinct from
           (old.titre, old.debut, old.fin, old.vehicule, old.client, old.adresse,
            old.chauffeur, old.code_tournee, old.chef_equipe, old.adresse_chargement,
            old.adresse_livraison, old.observations, old.lieu, old.commercial,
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
  new.chauffeur := prive.texte_ou_null(new.chauffeur);
  new.code_tournee := prive.texte_ou_null(new.code_tournee);
  new.chef_equipe := prive.texte_ou_null(new.chef_equipe);
  new.adresse_chargement := prive.texte_ou_null(new.adresse_chargement);
  new.adresse_livraison := prive.texte_ou_null(new.adresse_livraison);
  new.observations := prive.texte_ou_null(new.observations);
  new.lieu := prive.texte_ou_null(new.lieu);
  new.commercial := prive.texte_ou_null(new.commercial);
  new.modifie_le := now();
  return new;
end;
$$;
