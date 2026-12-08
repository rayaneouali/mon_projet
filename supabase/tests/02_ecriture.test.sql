-- =============================================================================
-- TESTS RLS — ÉCRITURE : qui peut créer / modifier / supprimer quoi ?
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Employé Transport (emp.t1)
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.t1@rls.test');

select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, assignee_id)
     values (tests.onglet('transport'), 'Créée par emp.t1 pour lui-même', now(), tests.id('emp.t1@rls.test')) $$,
  'Un employé peut créer une tâche pour lui-même'
);

select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('transport'), 'Créée par emp.t1 sans assigné', now()) $$,
  'Un employé peut créer une tâche avec seulement titre + date de début'
);

select results_eq(
  $$ select cree_par, origine::text from public.taches where titre = 'Créée par emp.t1 pour lui-même' $$,
  $$ values (tests.id('emp.t1@rls.test'), 'employe') $$,
  '« Créée par » est rempli automatiquement et l''origine vaut « employé »'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut, cree_par)
     values (tests.onglet('transport'), 'Usurpation', now(), tests.id('resp.transport@rls.test')) $$,
  '42501', null,
  'Un employé ne peut pas choisir le champ « créée par »'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut, origine)
     values (tests.onglet('transport'), 'Fausse couleur', now(), 'encadrement') $$,
  '42501', null,
  'Un employé ne peut pas choisir l''origine (la couleur)'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('rayonnage'), 'Intrusion Rayonnage', now()) $$,
  '42501', null,
  'Un employé Transport ne peut pas créer de tâche dans le Rayonnage'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut, assignee_id)
     values (tests.onglet('transport'), 'Pour un collègue', now(), tests.id('emp.t2@rls.test')) $$,
  '42501', null,
  'Un employé ne peut pas assigner une tâche à un autre employé'
);

select lives_ok(
  $$ update public.taches set statut = 'en_cours' where titre = 'T1 assignée à emp.t1' $$,
  'Un employé peut changer le statut d''une tâche qui lui est assignée'
);

select throws_ok(
  $$ update public.taches set titre = 'Titre modifié' where titre = 'T1 assignée à emp.t1' $$,
  '42501', 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.',
  'Un employé ne peut changer QUE le statut d''une tâche assignée par le responsable'
);

select throws_ok(
  $$ update public.taches set assignee_id = null where titre = 'T1 assignée à emp.t1' $$,
  '42501', null,
  'Un employé ne peut pas se retirer une tâche assignée par le responsable'
);

select lives_ok(
  $$ update public.taches set titre = 'T3 renommée', client = 'Client ajouté', urgente = true
     where titre = 'T3 créée par emp.t1' $$,
  'Un employé peut modifier entièrement une tâche qu''il a créée'
);

select throws_ok(
  $$ update public.taches set assignee_id = tests.id('emp.t2@rls.test') where titre = 'T3 renommée' $$,
  '42501', null,
  'Un employé ne peut pas réassigner sa tâche à un collègue'
);

select throws_ok(
  $$ update public.taches set cree_par = tests.id('emp.t2@rls.test') where titre = 'T3 renommée' $$,
  '42501', null,
  'Personne ne peut modifier « créée par » via l''API'
);

select throws_ok(
  $$ update public.taches set onglet_id = tests.onglet('rayonnage') where titre = 'T3 renommée' $$,
  '42501', null,
  'Un employé ne peut pas déplacer une tâche vers un autre onglet'
);

-- Tentatives sur des tâches hors de son périmètre : aucune ligne touchée.
update public.taches set titre = 'piraté' where titre in ('T2 assignée à emp.t2', 'R1 assignée à emp.r', 'T4 sans assigné');
delete from public.taches where titre in ('T3 renommée', 'T1 assignée à emp.t1', 'T2 assignée à emp.t2');

reset role;
select is((select count(*)::int from public.taches where titre = 'piraté'), 0,
  'Un employé ne peut pas modifier les tâches d''un autre employé ni d''un autre onglet');
select is((select count(*)::int from public.taches where titre in ('T3 renommée', 'T1 assignée à emp.t1', 'T2 assignée à emp.t2')), 3,
  'Un employé ne peut supprimer aucune tâche (il passe la tâche en « annulée »)');
select is((select statut::text from public.taches where titre = 'T1 assignée à emp.t1'), 'en_cours',
  'Le changement de statut de l''employé a bien été enregistré');

-- -----------------------------------------------------------------------------
-- Responsable Transport
-- -----------------------------------------------------------------------------
select tests.se_connecter('resp.transport@rls.test');

select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, assignee_id, urgente)
     values (tests.onglet('transport'), 'Créée par le responsable', now(), tests.id('emp.t2@rls.test'), true) $$,
  'Un responsable peut créer une tâche et l''assigner à un employé de son onglet'
);

select is((select origine::text from public.taches where titre = 'Créée par le responsable'), 'encadrement',
  'Une tâche créée par un responsable a l''origine « encadrement »');

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut, assignee_id)
     values (tests.onglet('transport'), 'Pour quelqu''un du Rayonnage', now(), tests.id('emp.r@rls.test')) $$,
  '23514', 'La personne assignée n''a pas accès à cet onglet.',
  'Un responsable ne peut pas assigner une tâche à quelqu''un qui n''a pas accès à l''onglet'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('rayonnage'), 'Intrusion Rayonnage', now()) $$,
  '42501', null,
  'Un responsable Transport ne peut pas créer de tâche dans le Rayonnage'
);

select lives_ok(
  $$ update public.taches set titre = 'T3 modifiée par le responsable', assignee_id = tests.id('emp.t2@rls.test')
     where titre = 'T3 renommée' $$,
  'Un responsable peut modifier et réassigner une tâche créée par un employé'
);

select is((select origine::text from public.taches where titre = 'T3 modifiée par le responsable'), 'employe',
  'La couleur « employé » reste figée même après modification par le responsable');

select lives_ok(
  $$ delete from public.taches where titre = 'T4 sans assigné' $$,
  'Un responsable peut supprimer une tâche de son onglet'
);

update public.taches set titre = 'piraté' where titre = 'R1 assignée à emp.r';
delete from public.taches where titre = 'R2 créée par emp.r';

reset role;
select is((select count(*)::int from public.taches where titre = 'piraté' or titre = 'R2 créée par emp.r'), 1,
  'Un responsable ne peut ni modifier ni supprimer les tâches de l''autre onglet');
select is((select count(*)::int from public.taches where titre = 'T4 sans assigné'), 0,
  'La suppression du responsable a bien été appliquée');

-- -----------------------------------------------------------------------------
-- Admin et compte désactivé
-- -----------------------------------------------------------------------------
select tests.se_connecter('admin@rls.test');

select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, assignee_id)
     values (tests.onglet('rayonnage'), 'Créée par l''admin', now(), tests.id('emp.r@rls.test')) $$,
  'L''admin peut créer une tâche dans n''importe quel onglet'
);

select lives_ok(
  $$ update public.taches set onglet_id = tests.onglet('rayonnage'), assignee_id = null
     where titre = 'T2 assignée à emp.t2' $$,
  'L''admin peut déplacer une tâche vers un autre onglet'
);

select lives_ok(
  $$ delete from public.taches where titre = 'R2 créée par emp.r' $$,
  'L''admin peut supprimer n''importe quelle tâche'
);

reset role;
select tests.se_connecter('inactif@rls.test');

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('transport'), 'Depuis un compte désactivé', now()) $$,
  '42501', null,
  'Un compte désactivé ne peut plus créer de tâche'
);

update public.taches set statut = 'terminee' where titre = 'T5 assignée au désactivé';

reset role;
select is((select statut::text from public.taches where titre = 'T5 assignée au désactivé'), 'a_faire',
  'Un compte désactivé ne peut plus modifier ses tâches');

select * from finish();
rollback;
