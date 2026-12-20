-- =============================================================================
-- 6. CHAMPS DE TÂCHE PROPRES À CHAQUE ONGLET
-- =============================================================================
-- Chaque onglet a sa propre liste de champs à remplir (en plus du titre, de
-- l'heure, du statut, de l'urgence et de la personne assignée) :
--   Rack         : véhicule, client, adresse, chef d'équipe
--   Poids léger  : véhicule, nom du chauffeur, code tournée, observations
--   Poids lourd  : véhicule (immatriculation), client, adresse,
--                  adresse de chargement, adresse de livraison, observations
--   TP           : comme Poids lourd
--
-- La liste est rangée dans `onglets.champs`, dans l'ordre d'affichage. Un
-- nouvel onglet reçoit par défaut véhicule, client, adresse ; on peut lui
-- donner sa propre liste avec une ligne, par exemple :
--   update public.onglets set champs = '{vehicule,client,observations}' where slug = 'location';
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Nouveaux champs des tâches (tous facultatifs).
-- -----------------------------------------------------------------------------
alter table public.taches
  add column chauffeur text
    constraint taches_chauffeur_longueur check (chauffeur is null or length(chauffeur) <= 120),
  add column code_tournee text
    constraint taches_code_tournee_longueur check (code_tournee is null or length(code_tournee) <= 60),
  add column chef_equipe text
    constraint taches_chef_equipe_longueur check (chef_equipe is null or length(chef_equipe) <= 120),
  add column adresse_chargement text
    constraint taches_adresse_chargement_longueur check (adresse_chargement is null or length(adresse_chargement) <= 300),
  add column adresse_livraison text
    constraint taches_adresse_livraison_longueur check (adresse_livraison is null or length(adresse_livraison) <= 300),
  add column observations text
    constraint taches_observations_longueur check (observations is null or length(observations) <= 4000);

comment on column public.taches.vehicule is 'Véhicule ; affiché « Véhicule (immatriculation) » sur les onglets dont la liste contient immatriculation.';

-- -----------------------------------------------------------------------------
-- Liste des champs de chaque onglet.
-- `immatriculation` est le champ véhicule présenté comme une immatriculation :
-- il utilise la même colonne `vehicule`, donc un onglet a l'un OU l'autre.
-- -----------------------------------------------------------------------------
alter table public.onglets
  add column champs text[] not null default '{vehicule,client,adresse}'
    constraint onglets_champs_connus check (
      champs <@ array['vehicule', 'immatriculation', 'client', 'adresse', 'chauffeur', 'code_tournee',
                      'chef_equipe', 'adresse_chargement', 'adresse_livraison', 'observations']::text[]
    )
    constraint onglets_un_seul_champ_vehicule check (not (champs @> array['vehicule', 'immatriculation']::text[]));

comment on column public.onglets.champs is 'Champs proposés pour une tâche de cet onglet, dans l''ordre d''affichage (en plus du titre, des heures, du statut, de l''urgence et de la personne assignée).';

update public.onglets set champs = '{vehicule,client,adresse,chef_equipe}' where slug = 'rack';
update public.onglets set champs = '{vehicule,chauffeur,code_tournee,observations}' where slug = 'poids-leger';
update public.onglets set champs = '{immatriculation,client,adresse,adresse_chargement,adresse_livraison,observations}'
  where slug in ('poids-lourd', 'tp');

-- -----------------------------------------------------------------------------
-- Droits : l'application peut écrire les nouveaux champs (les règles RLS et
-- les déclencheurs décident toujours QUELLES tâches chacun peut modifier).
-- -----------------------------------------------------------------------------
grant insert (chauffeur, code_tournee, chef_equipe, adresse_chargement, adresse_livraison, observations)
  on public.taches to authenticated;
grant update (chauffeur, code_tournee, chef_equipe, adresse_chargement, adresse_livraison, observations)
  on public.taches to authenticated;

-- -----------------------------------------------------------------------------
-- Création d'une tâche : mêmes règles, nouveaux champs nettoyés (vide → null).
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
            new.adresse_livraison, new.observations,
            new.urgente, new.assignee_id, new.onglet_id)
           is distinct from
           (old.titre, old.debut, old.fin, old.vehicule, old.client, old.adresse,
            old.chauffeur, old.code_tournee, old.chef_equipe, old.adresse_chargement,
            old.adresse_livraison, old.observations,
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
  new.modifie_le := now();
  return new;
end;
$$;
