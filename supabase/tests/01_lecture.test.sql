-- =============================================================================
-- TESTS RLS — LECTURE : qui voit quoi ?
-- Lancer : npx supabase test db
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Employé Transport (emp.t1)
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.t1@rls.test');

select is_empty(
  $$ select 1 from public.taches where onglet_id = tests.onglet('rayonnage') $$,
  'Un employé Transport ne voit AUCUNE tâche du Rayonnage'
);

select results_eq(
  $$ select slug from public.onglets order by slug $$,
  array['transport'],
  'Un employé Transport ne voit que l''onglet Transport'
);

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['T1 assignée à emp.t1', 'T3 créée par emp.t1'],
  'Un employé voit uniquement ses tâches assignées et celles qu''il a créées'
);

select is_empty(
  $$ select 1 from public.taches where titre = 'T2 assignée à emp.t2' $$,
  'Un employé ne voit PAS les tâches d''un autre employé'
);

select is_empty(
  $$ select 1 from public.taches where titre = 'T4 sans assigné' $$,
  'Un employé ne voit pas les tâches non assignées créées par le responsable'
);

select results_eq(
  $$ select profil_id from public.acces_onglets $$,
  array[tests.id('emp.t1@rls.test')],
  'Un employé ne voit que sa propre ligne d''accès'
);

select set_eq(
  $$ select email from public.profils $$,
  array['emp.t1@rls.test', 'emp.t2@rls.test', 'resp.transport@rls.test', 'inactif@rls.test', 'admin@rls.test'],
  'Un employé voit les profils de son onglet + l''admin, et personne d''autre'
);

-- -----------------------------------------------------------------------------
-- Employé Rayonnage (emp.r)
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('emp.r@rls.test');

select is_empty(
  $$ select 1 from public.taches where onglet_id = tests.onglet('transport') $$,
  'Un employé Rayonnage ne voit AUCUNE tâche du Transport'
);

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['R1 assignée à emp.r', 'R2 créée par emp.r'],
  'Un employé Rayonnage voit ses deux tâches'
);

select is_empty(
  $$ select 1 from public.profils where email = 'emp.t1@rls.test' $$,
  'Un employé Rayonnage ne voit pas le profil d''un employé Transport'
);

-- -----------------------------------------------------------------------------
-- Responsable Transport
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('resp.transport@rls.test');

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['T1 assignée à emp.t1', 'T2 assignée à emp.t2', 'T3 créée par emp.t1',
        'T4 sans assigné', 'T5 assignée au désactivé'],
  'Un responsable voit TOUTES les tâches de son onglet'
);

select is_empty(
  $$ select 1 from public.taches where onglet_id = tests.onglet('rayonnage') $$,
  'Un responsable Transport ne voit RIEN du Rayonnage'
);

select results_eq(
  $$ select slug from public.onglets $$,
  array['transport'],
  'Un responsable ne voit que son onglet'
);

select is(
  (select count(*)::int from public.acces_onglets where onglet_id = tests.onglet('transport')),
  4,
  'Un responsable voit tous les accès de son onglet (pour pouvoir assigner)'
);

select is_empty(
  $$ select 1 from public.acces_onglets where onglet_id = tests.onglet('rayonnage') $$,
  'Un responsable ne voit pas les accès de l''autre onglet'
);

-- -----------------------------------------------------------------------------
-- Admin
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('admin@rls.test');

select is((select count(*)::int from public.taches), 7, 'L''admin voit toutes les tâches de tous les onglets');
select is((select count(*)::int from public.onglets), 2, 'L''admin voit tous les onglets');
select is((select count(*)::int from public.profils where email like '%@rls.test'), 7, 'L''admin voit tous les profils');

-- -----------------------------------------------------------------------------
-- Compte désactivé, compte sans accès, visiteur non connecté
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('inactif@rls.test');

select is_empty($$ select 1 from public.taches $$, 'Un compte désactivé ne voit aucune tâche (même celles qui lui sont assignées)');
select is_empty($$ select 1 from public.onglets $$, 'Un compte désactivé ne voit aucun onglet');
select is_empty($$ select 1 from public.profils $$, 'Un compte désactivé ne voit aucun profil');
select is_empty($$ select 1 from public.acces_onglets $$, 'Un compte désactivé ne voit aucun accès');

reset role;
select tests.se_connecter('sans.acces@rls.test');

select is_empty($$ select 1 from public.taches $$, 'Un compte sans onglet ne voit aucune tâche');
select is_empty($$ select 1 from public.onglets $$, 'Un compte sans onglet ne voit aucun onglet');

reset role;
select tests.anonyme();

select throws_ok($$ select * from public.taches $$, '42501', null, 'Un visiteur non connecté ne peut pas lire les tâches');
select throws_ok($$ select * from public.profils $$, '42501', null, 'Un visiteur non connecté ne peut pas lire les profils');
select throws_ok($$ select * from public.onglets $$, '42501', null, 'Un visiteur non connecté ne peut pas lire les onglets');
select throws_ok($$ select prive.est_admin() $$, '42501', null, 'Un visiteur non connecté ne peut pas appeler les fonctions internes');

reset role;
select * from finish();
rollback;
