-- =============================================================================
-- TESTS — UN RESPONSABLE AJOUTE QUELQU'UN DANS SES ONGLETS
-- =============================================================================
-- Comme s'il appelait l'API directement, sans passer par l'écran : il peut
-- ajouter un EMPLOYÉ dans un onglet dont il est responsable, et rien d'autre.
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- resp.lourd : responsable de Poids lourd, et simple employé du Rack.
insert into public.acces_onglets (profil_id, onglet_id, role)
values (tests.id('resp.lourd@rls.test'), tests.onglet('rack'), 'employe');

select tests.se_connecter('resp.lourd@rls.test');

select lives_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role)
     values (tests.id('sans.acces@rls.test'), tests.onglet('poids-lourd'), 'employe') $$,
  'Un responsable ajoute un employé dans son onglet'
);
select is((select role::text from public.acces_onglets where profil_id = tests.id('sans.acces@rls.test')), 'employe', 'L''accès est bien enregistré');

-- Ce qu'il ne peut pas faire --------------------------------------------------
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('emp.r@rls.test'), tests.onglet('poids-lourd'), 'responsable') $$,
  '42501', null, 'Il ne peut pas nommer un responsable, même chez lui');
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('sans.acces@rls.test'), tests.onglet('poids-leger'), 'employe') $$,
  '42501', null, 'Il ne peut ajouter personne dans un onglet où il n''a aucun accès');
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('sans.acces@rls.test'), tests.onglet('rack'), 'employe') $$,
  '42501', null, 'Ni dans un onglet où il est simple employé');
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (auth.uid(), tests.onglet('tp'), 'employe') $$,
  '42501', null, 'Il ne peut pas s''ajouter lui-même ailleurs');
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('admin@rls.test'), tests.onglet('poids-lourd'), 'employe') $$,
  '42501', null, 'Il ne peut pas donner d''accès à un admin');
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('inactif@rls.test'), tests.onglet('poids-lourd'), 'employe') $$,
  '42501', null, 'Ni à un compte désactivé');
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('emp.t1@rls.test'), tests.onglet('poids-lourd'), 'responsable')
     on conflict (profil_id, onglet_id) do update set role = excluded.role $$,
  '42501', null, 'Il ne peut pas promouvoir quelqu''un en passant par un ajout');

update public.acces_onglets set role = 'responsable' where profil_id = tests.id('sans.acces@rls.test');
update public.acces_onglets set role = 'responsable' where profil_id = auth.uid();
update public.acces_onglets set role = 'employe' where profil_id = tests.id('resp.transport@rls.test');
delete from public.acces_onglets where profil_id <> auth.uid();
select throws_ok($$ update public.profils set est_admin = true where id = auth.uid() $$, '42501', null, 'Il ne peut pas se nommer admin');
select throws_ok($$ update public.profils set actif = false where id = tests.id('emp.t1@rls.test') $$, '42501', null, 'Il ne peut pas désactiver un compte');

reset role;
select results_eq(
  $$ select p.email, o.slug, a.role::text from public.acces_onglets a join public.profils p on p.id = a.profil_id join public.onglets o on o.id = a.onglet_id
     where p.email in ('resp.lourd@rls.test', 'resp.transport@rls.test', 'sans.acces@rls.test', 'emp.t1@rls.test') order by 1, 2 $$,
  $$ values ('emp.t1@rls.test'::text, 'poids-lourd'::text, 'employe'::text), ('resp.lourd@rls.test', 'poids-lourd', 'responsable'), ('resp.lourd@rls.test', 'rack', 'employe'),
            ('resp.transport@rls.test', 'poids-leger', 'responsable'), ('resp.transport@rls.test', 'poids-lourd', 'responsable'), ('sans.acces@rls.test', 'poids-lourd', 'employe') $$,
  'Après ces tentatives : aucun rôle changé, aucun accès retiré, seul l''ajout permis est resté'
);

-- La personne ajoutée voit ses tâches, et seulement les siennes ---------------
insert into public.taches (onglet_id, titre, debut, assignee_id, cree_par)
values (tests.onglet('poids-lourd'), 'Pour le nouveau', now(), tests.id('sans.acces@rls.test'), tests.id('admin@rls.test'));
select tests.se_connecter('sans.acces@rls.test');
select results_eq($$ select titre from public.taches $$, array['Pour le nouveau'], 'Le nouvel employé voit sa tâche, et rien d''autre');
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('emp.r@rls.test'), tests.onglet('poids-lourd'), 'employe') $$,
  '42501', null, 'Un employé, lui, ne peut ajouter personne');

-- Un responsable désactivé ou rétrogradé perd ce droit ------------------------
reset role;
update public.acces_onglets set role = 'employe' where profil_id = tests.id('resp.lourd@rls.test');
select tests.se_connecter('resp.lourd@rls.test');
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('emp.r@rls.test'), tests.onglet('poids-lourd'), 'employe') $$,
  '42501', null, 'Redevenu employé, il n''ajoute plus personne');
reset role;
update public.profils set actif = false where email = 'resp.transport@rls.test';
select tests.se_connecter('resp.transport@rls.test');
select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('emp.r@rls.test'), tests.onglet('poids-lourd'), 'employe') $$,
  '42501', null, 'Un responsable désactivé n''ajoute plus personne');

-- L'admin confie une tâche à un autre admin, et à un responsable d'ailleurs ---
reset role;
update public.profils set actif = true where email = 'resp.transport@rls.test';
update public.profils set est_admin = true where email = 'sans.acces@rls.test';
select tests.se_connecter('admin@rls.test');
select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, assignee_id) values (tests.onglet('rack'), 'Pour un autre admin', now(), tests.id('sans.acces@rls.test')) $$,
  'Un admin confie une tâche à un autre admin');
select lives_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role) values (tests.id('resp.transport@rls.test'), tests.onglet('rack'), 'employe')
     on conflict (profil_id, onglet_id) do nothing $$,
  'Il ajoute un responsable du Transport au Rack, comme employé');
select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, assignee_id) values (tests.onglet('rack'), 'Pour un responsable du Transport', now(), tests.id('resp.transport@rls.test')) $$,
  'Puis lui confie une tâche du Rack');
select tests.se_connecter('resp.transport@rls.test');
select results_eq(
  $$ select titre from public.taches where onglet_id = tests.onglet('rack') $$, array['Pour un responsable du Transport'],
  'Ce responsable voit SA tâche du Rack, et aucune autre tâche du Rack');
select is((select count(*)::int from public.acces_onglets where profil_id = auth.uid() and role = 'responsable'), 2, 'Il reste responsable de ses propres onglets');

select * from finish();
rollback;
