-- =============================================================================
-- TESTS — CHAMPS DE TÂCHE PROPRES À CHAQUE ONGLET
-- =============================================================================
-- Chaque onglet a sa liste de champs (onglets.champs). Les nouveaux champs
-- suivent exactement les mêmes règles d'accès que les anciens : en particulier,
-- un employé ne peut toujours changer QUE le statut d'une tâche qu'on lui a assignée.
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Structure
-- -----------------------------------------------------------------------------
select has_column('public', 'taches', 'chauffeur', 'Colonne « nom du chauffeur »');
select has_column('public', 'taches', 'code_tournee', 'Colonne « code tournée »');
select has_column('public', 'taches', 'chef_equipe', 'Colonne « chef d''équipe »');
select has_column('public', 'taches', 'adresse_chargement', 'Colonne « adresse de chargement »');
select has_column('public', 'taches', 'adresse_livraison', 'Colonne « adresse de livraison »');
select has_column('public', 'taches', 'observations', 'Colonne « observations »');
select has_column('public', 'taches', 'responsable_site', 'Colonne « responsable de site »');

select results_eq(
  $$ select slug, champs from public.onglets where slug in ('rack', 'poids-leger', 'poids-lourd', 'tp') order by slug $$,
  $$ values
       ('poids-leger', '{vehicule,chauffeur,code_tournee,responsable_site,observations}'::text[]),
       ('poids-lourd', '{immatriculation,client,adresse,adresse_chargement,adresse_livraison,observations}'::text[]),
       ('rack',        '{vehicule,client,adresse,chef_equipe,observations}'::text[]),
       ('tp',          '{immatriculation,chauffeur,client,adresse,adresse_chargement,adresse_livraison,observations}'::text[]) $$,
  'Chaque onglet a sa liste de champs, dans l''ordre d''affichage'
);

select is_empty(
  $$ select slug from public.onglets where not champs @> '{observations}' $$,
  'La case « observations » est proposée dans tous les onglets'
);

insert into public.onglets (slug, nom) values ('onglet-futur', 'Onglet futur');
select ok((select champs @> '{observations}' from public.onglets where slug = 'onglet-futur'),
  'Un onglet créé plus tard propose aussi les observations');
delete from public.onglets where slug = 'onglet-futur';

select throws_ok(
  $$ update public.onglets set champs = '{vehicule,champ_invente}' where slug = 'tp' $$,
  '23514', null,
  'Un onglet ne peut proposer que des champs connus'
);

select throws_ok(
  $$ update public.onglets set champs = '{vehicule,immatriculation}' where slug = 'tp' $$,
  '23514', null,
  'Un onglet propose « véhicule » OU « immatriculation » (même colonne), pas les deux'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut, cree_par, observations)
     values (tests.onglet('tp'), 'Trop long', now(), tests.id('admin@rls.test'), repeat('x', 4001)) $$,
  '23514', null,
  'Les observations sont limitées à 4 000 caractères'
);

-- -----------------------------------------------------------------------------
-- Employé Poids lourd (emp.t1)
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.t1@rls.test');

select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, vehicule, client, adresse_chargement, adresse_livraison, observations, chauffeur)
     values (tests.onglet('poids-lourd'), 'PL créée par emp.t1', now(), 'FG-482-KL', 'Client PL',
             '  Quai 2  ', 'Saint-Priest', '  Prévenir le client  ', '   ') $$,
  'Un employé peut remplir les nouveaux champs en créant une tâche'
);

select results_eq(
  $$ select adresse_chargement, observations, chauffeur from public.taches where titre = 'PL créée par emp.t1' $$,
  $$ values ('Quai 2'::text, 'Prévenir le client'::text, null::text) $$,
  'Les nouveaux champs sont nettoyés par la base (espaces retirés, vide = rien)'
);

select lives_ok(
  $$ update public.taches set observations = 'Mise à jour', adresse_livraison = 'Lyon' where titre = 'T3 créée par emp.t1' $$,
  'Un employé peut modifier les nouveaux champs d''une tâche qu''il a créée'
);

select throws_ok(
  $$ update public.taches set observations = 'Je réécris les consignes' where titre = 'T1 assignée à emp.t1' $$,
  '42501', 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.',
  'Sur une tâche assignée par le responsable, un employé ne peut pas changer les observations'
);

select throws_ok(
  $$ update public.taches set adresse_chargement = 'Ailleurs' where titre = 'T1 assignée à emp.t1' $$,
  '42501', 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.',
  'Ni l''adresse de chargement'
);

select throws_ok(
  $$ update public.taches set chauffeur = 'Moi', code_tournee = 'X1', chef_equipe = 'Moi', adresse_livraison = 'Ailleurs'
     where titre = 'T1 assignée à emp.t1' $$,
  '42501', 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.',
  'Ni aucun des autres nouveaux champs'
);

select throws_ok(
  $$ update public.taches set responsable_site = 'Moi' where titre = 'T1 assignée à emp.t1' $$,
  '42501', 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.',
  'Ni le responsable de site'
);

select lives_ok(
  $$ update public.taches set statut = 'en_cours' where titre = 'T1 assignée à emp.t1' $$,
  'Il peut toujours changer le statut de cette tâche'
);

-- -----------------------------------------------------------------------------
-- Responsable Transport : modifie tout dans ses sous-onglets
-- -----------------------------------------------------------------------------
select tests.se_connecter('resp.transport@rls.test');

select lives_ok(
  $$ update public.taches set observations = 'Consignes du responsable', adresse_chargement = 'Quai 4'
     where titre = 'T1 assignée à emp.t1' $$,
  'Le responsable peut remplir les nouveaux champs d''une tâche de son onglet'
);

select results_eq(
  $$ select observations, adresse_chargement from public.taches where titre = 'T1 assignée à emp.t1' $$,
  $$ values ('Consignes du responsable'::text, 'Quai 4'::text) $$,
  'Les valeurs du responsable sont bien enregistrées'
);

select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, responsable_site)
     values (tests.onglet('poids-leger'), 'VL avec responsable de site', now(), '  Prénom Nom  ') $$,
  'Le responsable de site se remplit à la création d''une tâche Poids léger'
);
select is((select responsable_site from public.taches where titre = 'VL avec responsable de site'), 'Prénom Nom',
  'Le responsable de site est enregistré et nettoyé');
select lives_ok($$ update public.taches set responsable_site = '  ' where titre = 'VL avec responsable de site' $$, 'Il se modifie');
select is((select responsable_site from public.taches where titre = 'VL avec responsable de site'), null, 'Vide = rien');

select * from finish();
rollback;
