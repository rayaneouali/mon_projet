-- =============================================================================
-- TESTS RLS — LECTURE : qui voit quoi ?
-- Lancer : npx supabase test db
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Employé Transport · Poids lourd (emp.t1)
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.t1@rls.test');

select is_empty(
  $$ select 1 from public.taches where onglet_id in (tests.onglet('rack'), tests.onglet('tp')) $$,
  'Un employé Poids lourd ne voit AUCUNE tâche de Rack ni de TP'
);

select is_empty(
  $$ select 1 from public.taches where onglet_id = tests.onglet('poids-leger') $$,
  'Un employé Poids lourd ne voit AUCUNE tâche de Poids léger'
);

select results_eq(
  $$ select slug from public.onglets order by slug $$,
  array['poids-lourd', 'transport'],
  'Un employé Poids lourd voit son sous-onglet et l''onglet Transport qui le contient, rien d''autre'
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
  array['emp.t1@rls.test', 'emp.t2@rls.test', 'resp.transport@rls.test', 'resp.lourd@rls.test',
        'inactif@rls.test', 'admin@rls.test'],
  'Un employé voit les profils de son onglet + l''admin, et personne d''autre'
);

-- -----------------------------------------------------------------------------
-- Employé Rack (emp.r)
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('emp.r@rls.test');

select is_empty(
  $$ select 1 from public.taches t join public.onglets o on o.id = t.onglet_id
     where o.parent_id = tests.onglet('transport') $$,
  'Un employé Rack ne voit AUCUNE tâche du Transport (ni Poids lourd, ni Poids léger)'
);

select results_eq(
  $$ select slug from public.onglets $$,
  array['rack'],
  'Un employé Rack ne voit que l''onglet Rack'
);

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['R1 assignée à emp.r', 'R2 créée par emp.r'],
  'Un employé Rack voit ses deux tâches'
);

select is_empty(
  $$ select 1 from public.profils where email = 'emp.t1@rls.test' $$,
  'Un employé Rack ne voit pas le profil d''un employé Transport'
);

-- -----------------------------------------------------------------------------
-- Responsable de Poids lourd et de Poids léger, sans rôle dans TP
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('resp.transport@rls.test');

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['L1 assignée à emp.leger', 'T1 assignée à emp.t1', 'T2 assignée à emp.t2', 'T3 créée par emp.t1',
        'T4 sans assigné', 'T5 assignée au désactivé'],
  'Un responsable voit TOUTES les tâches de ses sous-onglets (Poids lourd ET Poids léger)'
);

select is_empty(
  $$ select 1 from public.taches where onglet_id in (tests.onglet('rack'), tests.onglet('tp')) $$,
  'Un responsable de Poids lourd et Poids léger ne voit RIEN de Rack ni de TP'
);

select results_eq(
  $$ select slug from public.onglets order by slug $$,
  array['poids-leger', 'poids-lourd', 'transport'],
  'Un responsable de Poids lourd et Poids léger voit Transport et ces deux sous-onglets, rien d''autre'
);

select is(
  (select count(*)::int from public.acces_onglets where onglet_id = tests.onglet('poids-lourd')),
  5,
  'Un responsable voit tous les accès de son onglet (pour pouvoir assigner)'
);

select is_empty(
  $$ select 1 from public.acces_onglets where onglet_id = tests.onglet('rack') $$,
  'Un responsable ne voit pas les accès de l''autre onglet'
);

-- -----------------------------------------------------------------------------
-- Responsable d'un seul sous-onglet (Poids lourd)
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('resp.lourd@rls.test');

select results_eq(
  $$ select titre from public.taches order by titre $$,
  array['T1 assignée à emp.t1', 'T2 assignée à emp.t2', 'T3 créée par emp.t1',
        'T4 sans assigné', 'T5 assignée au désactivé'],
  'Un responsable Poids lourd voit toutes les tâches de Poids lourd'
);

select is_empty(
  $$ select 1 from public.taches where onglet_id = tests.onglet('poids-leger') $$,
  'Un responsable Poids lourd ne voit RIEN de Poids léger'
);

select results_eq(
  $$ select slug from public.onglets order by slug $$,
  array['poids-lourd', 'transport'],
  'Un responsable Poids lourd ne voit pas l''onglet Poids léger'
);

select is_empty(
  $$ select 1 from public.acces_onglets where onglet_id = tests.onglet('poids-leger') $$,
  'Un responsable Poids lourd ne voit pas les accès de Poids léger'
);

select is_empty(
  $$ select 1 from public.profils where email = 'emp.leger@rls.test' $$,
  'Un responsable Poids lourd ne voit pas le profil d''un employé Poids léger'
);

-- -----------------------------------------------------------------------------
-- Admin
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('admin@rls.test');

select is((select count(*)::int from public.taches), 9, 'L''admin voit toutes les tâches de tous les onglets');
select set_eq(
  $$ select slug from public.onglets $$,
  array['rack', 'transport', 'poids-lourd', 'poids-leger', 'tp', 'commercial'],
  'L''admin voit tous les onglets et sous-onglets'
);
select is((select count(*)::int from public.profils where email like '%@rls.test'), 9, 'L''admin voit tous les profils');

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
