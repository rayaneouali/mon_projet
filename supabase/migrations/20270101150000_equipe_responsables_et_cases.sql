-- =============================================================================
-- ÉQUIPE OUVERTE AUX RESPONSABLES, ET NOUVELLES CASES DE TÂCHE
-- =============================================================================
-- 1. « Responsable de site » : nouvelle case, proposée en Poids léger.
-- 2. « Nom du chauffeur » est proposé en TP (la colonne existait déjà).
-- 3. « Observations » est proposée dans TOUS les onglets, y compris les futurs.
-- 4. Un responsable peut AJOUTER quelqu'un, comme employé, dans les onglets dont
--    il est responsable. Rien d'autre : ni changer un rôle, ni retirer un accès,
--    ni nommer un responsable ou un admin, ni toucher à un autre onglet.
-- S'applique à toutes les entreprises. Aucune tâche existante n'est modifiée.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Nouvelle colonne
-- -----------------------------------------------------------------------------
alter table public.taches
  add column responsable_site text
  constraint taches_responsable_site_longueur check (responsable_site is null or length(responsable_site) <= 120);

grant insert (responsable_site), update (responsable_site) on public.taches to authenticated;

alter table public.onglets drop constraint onglets_champs_connus;
alter table public.onglets add constraint onglets_champs_connus check (
  champs <@ array['vehicule', 'immatriculation', 'client', 'adresse', 'chauffeur', 'code_tournee', 'chef_equipe',
                  'adresse_chargement', 'adresse_livraison', 'observations', 'lieu', 'commercial', 'responsable_site']
);

-- -----------------------------------------------------------------------------
-- 2. Les cases de chaque onglet (toutes les entreprises)
-- -----------------------------------------------------------------------------
-- Observations partout, en dernier.
alter table public.onglets alter column champs set default '{vehicule,client,adresse,observations}';
update public.onglets set champs = champs || '{observations}'::text[] where not champs @> '{observations}';

-- TP : le chauffeur, juste après le véhicule.
update public.onglets set champs = champs[1:1] || '{chauffeur}'::text[] || champs[2:]
where slug = 'tp' and not champs @> '{chauffeur}';

-- Poids léger : le responsable de site, juste avant les observations.
update public.onglets set champs = array_remove(champs, 'observations') || '{responsable_site,observations}'::text[]
where slug = 'poids-leger' and not champs @> '{responsable_site}';

-- -----------------------------------------------------------------------------
-- 3. Déclencheurs des tâches : la nouvelle colonne suit les mêmes règles
--    (nettoyée ; non modifiable par un employé sur une tâche qu'on lui a assignée)
-- -----------------------------------------------------------------------------
create or replace function prive.taches_avant_creation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  new.responsable_site := prive.texte_ou_null(new.responsable_site);
  new.cree_le := now();
  new.modifie_le := now();

  if new.assignee_id is not null and not prive.peut_etre_assigne(new.assignee_id, new.onglet_id) then
    raise exception 'La personne assignée n''a pas accès à cet onglet.' using errcode = '23514';
  end if;

  return new;
end;
$function$;

create or replace function prive.taches_avant_modification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
            new.adresse_livraison, new.observations, new.lieu, new.commercial, new.responsable_site,
            new.urgente, new.assignee_id, new.onglet_id)
           is distinct from
           (old.titre, old.debut, old.fin, old.vehicule, old.client, old.adresse,
            old.chauffeur, old.code_tournee, old.chef_equipe, old.adresse_chargement,
            old.adresse_livraison, old.observations, old.lieu, old.commercial, old.responsable_site,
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
  new.responsable_site := prive.texte_ou_null(new.responsable_site);
  new.modifie_le := now();
  return new;
end;
$function$;

-- -----------------------------------------------------------------------------
-- 4. Un responsable ajoute quelqu'un dans SES onglets
-- -----------------------------------------------------------------------------
-- La personne peut-elle être ajoutée par un responsable ? Compte actif de la même
-- entreprise, et pas un admin (qui voit déjà tout).
create function prive.peut_rejoindre(p_profil uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profils p
    where p.id = p_profil and p.actif and not p.est_admin and p.entreprise_id = (select prive.mon_entreprise())
  );
$$;

revoke all on function prive.peut_rejoindre(uuid) from public;
grant execute on function prive.peut_rejoindre(uuid) to authenticated;

-- S'ajoute à la règle de l'admin. La cloison entre entreprises (règle restrictive)
-- et le contrôle « onglet final » s'appliquent toujours par-dessus.
create policy "acces : ajout d'un employé par un responsable"
  on public.acces_onglets for insert to authenticated
  with check (
    role = 'employe'
    and onglet_id in (select prive.onglets_responsable())
    and prive.peut_rejoindre(profil_id)
  );
