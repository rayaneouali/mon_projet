-- =============================================================================
-- TESTS RLS — FONCTIONS ADMIN : rôles, accès aux onglets, profils
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Un employé ne peut pas toucher aux rôles ni aux accès
-- -----------------------------------------------------------------------------
select tests.se_connecter('emp.t1@rls.test');

select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role)
     values (tests.id('emp.t1@rls.test'), tests.onglet('rack'), 'employe') $$,
  '42501', null,
  'Un employé ne peut pas s''ajouter à un onglet'
);

update public.acces_onglets set role = 'responsable' where profil_id = tests.id('emp.t1@rls.test');
delete from public.acces_onglets where profil_id = tests.id('emp.t2@rls.test');

select throws_ok(
  $$ update public.profils set est_admin = true where id = tests.id('emp.t1@rls.test') $$,
  '42501', null,
  'Un employé ne peut pas se nommer admin'
);

select throws_ok(
  $$ update public.profils set actif = false where id = tests.id('emp.t2@rls.test') $$,
  '42501', null,
  'Un employé ne peut pas désactiver un compte'
);

select lives_ok(
  $$ update public.profils set nom = 'Lucas B.' where id = tests.id('emp.t1@rls.test') $$,
  'Un employé peut modifier son propre nom'
);

update public.profils set nom = 'Renommé par emp.t1' where id = tests.id('emp.t2@rls.test');

reset role;
select is((select role::text from public.acces_onglets where profil_id = tests.id('emp.t1@rls.test')), 'employe',
  'Un employé ne peut pas modifier son propre rôle');
select is((select count(*)::int from public.acces_onglets where profil_id = tests.id('emp.t2@rls.test')), 1,
  'Un employé ne peut pas retirer l''accès d''un collègue');
select isnt((select nom from public.profils where id = tests.id('emp.t2@rls.test')), 'Renommé par emp.t1',
  'Un employé ne peut pas modifier le nom d''un autre');

-- -----------------------------------------------------------------------------
-- Un responsable n'a pas accès aux fonctions admin (il peut seulement ajouter un employé chez lui)
-- -----------------------------------------------------------------------------
select tests.se_connecter('resp.transport@rls.test');

select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role)
     values (tests.id('emp.r@rls.test'), tests.onglet('poids-lourd'), 'responsable') $$,
  '42501', null,
  'Un responsable ne peut pas nommer un autre responsable (ajouter un employé : voir 10_equipe_responsable)'
);

update public.acces_onglets set role = 'responsable' where profil_id = tests.id('emp.t1@rls.test');
delete from public.acces_onglets where profil_id = tests.id('emp.t2@rls.test');

select throws_ok(
  $$ update public.profils set est_admin = true where id = tests.id('resp.transport@rls.test') $$,
  '42501', null,
  'Un responsable ne peut pas se nommer admin'
);

reset role;
select is((select role::text from public.acces_onglets where profil_id = tests.id('emp.t1@rls.test')), 'employe',
  'Un responsable ne peut pas changer le rôle d''un employé');
select is((select count(*)::int from public.acces_onglets where profil_id = tests.id('emp.t2@rls.test')), 1,
  'Un responsable ne peut pas retirer l''accès d''un employé');

-- -----------------------------------------------------------------------------
-- L'admin gère les accès
-- -----------------------------------------------------------------------------
select tests.se_connecter('admin@rls.test');

select lives_ok(
  $$ update public.acces_onglets set role = 'responsable'
     where profil_id = tests.id('emp.t1@rls.test') and onglet_id = tests.onglet('poids-lourd') $$,
  'L''admin peut changer un rôle en un clic'
);

select lives_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role)
     values (tests.id('emp.r@rls.test'), tests.onglet('poids-lourd'), 'employe') $$,
  'L''admin peut donner accès à un onglet'
);

select lives_ok(
  $$ delete from public.acces_onglets
     where profil_id = tests.id('emp.t2@rls.test') and onglet_id = tests.onglet('poids-lourd') $$,
  'L''admin peut retirer l''accès à un onglet'
);

select throws_ok(
  $$ update public.profils set est_admin = true where id = tests.id('emp.r@rls.test') $$,
  '42501', null,
  'Même l''admin ne peut pas nommer un autre admin via l''API (uniquement par script)'
);

-- -----------------------------------------------------------------------------
-- Conséquences des changements de droits
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('emp.t1@rls.test');
select is((select count(*)::int from public.taches where onglet_id = tests.onglet('poids-lourd')), 5,
  'Passé responsable, emp.t1 voit maintenant tout Poids lourd');
select is((select origine::text from public.taches where titre = 'T3 créée par emp.t1'), 'employe',
  'Ses anciennes tâches gardent la couleur « employé » (origine figée)');

reset role;
select tests.se_connecter('emp.t2@rls.test');
select is_empty($$ select 1 from public.taches $$,
  'Accès retiré : emp.t2 ne voit plus aucune tâche de Poids lourd');

reset role;
update public.profils set actif = false where id = tests.id('emp.r@rls.test');
select tests.se_connecter('emp.r@rls.test');
select is_empty($$ select 1 from public.taches $$,
  'Compte désactivé : plus aucune tâche visible, même avec une connexion encore ouverte');

reset role;
select * from finish();
rollback;
