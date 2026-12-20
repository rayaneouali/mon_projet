-- =============================================================================
-- TESTS — SECTEUR COMMERCIAL, TÂCHES SUR PLUSIEURS JOURS / SECTEURS,
--         COMPTES INVITÉS PAR SMS
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- Secteur Commercial
-- -----------------------------------------------------------------------------
select results_eq(
  $$ select nom, champs, parent_id is null from public.onglets where slug = 'commercial' $$,
  $$ values ('Commercial'::text, '{client,lieu,commercial,observations}'::text[], true) $$,
  'L''onglet Commercial existe, avec ses cases : client, lieu, commercial, observations'
);
select has_column('public', 'taches', 'lieu', 'Colonne « lieu »');
select has_column('public', 'taches', 'commercial', 'Colonne « nom du commercial »');

-- emp.r (Rack) devient aussi employé du Commercial ; resp.transport n'y a aucun rôle.
insert into public.acces_onglets (profil_id, onglet_id, role)
values (tests.id('emp.r@rls.test'), tests.onglet('commercial'), 'employe');

insert into public.taches (onglet_id, titre, debut, assignee_id, cree_par, client, lieu, commercial)
values (tests.onglet('commercial'), 'C1 rendez-vous assigné à emp.r', now() + interval '1 day',
        tests.id('emp.r@rls.test'), tests.id('admin@rls.test'), 'Client C1', 'Salon de Lyon', 'Karim');

select tests.se_connecter('emp.r@rls.test');

select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, client, lieu, commercial, observations)
     values (tests.onglet('commercial'), 'C2 créée par emp.r', now(), '  Client C2 ', 'Showroom', '  Moi  ', 'RAS') $$,
  'Un employé du Commercial peut créer une tâche avec les nouvelles cases'
);
select results_eq(
  $$ select client, commercial from public.taches where titre = 'C2 créée par emp.r' $$,
  $$ values ('Client C2'::text, 'Moi'::text) $$,
  'Les cases lieu / commercial sont nettoyées par la base'
);
select throws_ok(
  $$ update public.taches set commercial = 'Quelqu''un d''autre' where titre = 'C1 rendez-vous assigné à emp.r' $$,
  '42501', 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.',
  'Sur une tâche assignée par l''admin, un employé ne peut pas changer le commercial'
);
select throws_ok(
  $$ update public.taches set lieu = 'Ailleurs' where titre = 'C1 rendez-vous assigné à emp.r' $$,
  '42501', 'Sur une tâche qui vous a été assignée, vous ne pouvez changer que le statut.',
  'Ni le lieu'
);

select tests.se_connecter('resp.transport@rls.test');
select is_empty($$ select 1 from public.taches where onglet_id = tests.onglet('commercial') $$,
  'Sans rôle dans le Commercial, on n''en voit aucune tâche');
select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut) values (tests.onglet('commercial'), 'Intrus', now()) $$,
  '42501', null,
  'Sans rôle dans le Commercial, on ne peut pas y créer de tâche'
);

-- -----------------------------------------------------------------------------
-- Une tâche sur plusieurs jours et plusieurs secteurs (occurrences liées)
-- -----------------------------------------------------------------------------
select tests.se_connecter('resp.transport@rls.test');

select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, groupe_id) values
       (tests.onglet('poids-lourd'), 'G1 livraison', now() + interval '1 day', 'a1111111-1111-4111-8111-111111111111'),
       (tests.onglet('poids-lourd'), 'G1 livraison', now() + interval '3 day', 'a1111111-1111-4111-8111-111111111111'),
       (tests.onglet('poids-leger'), 'G1 livraison', now() + interval '1 day', 'a1111111-1111-4111-8111-111111111111') $$,
  'Une tâche peut être posée sur plusieurs jours et plusieurs onglets (une occurrence chacun)'
);
select is((select count(*)::int from public.taches where groupe_id = 'a1111111-1111-4111-8111-111111111111'), 3,
  'Les 3 occurrences sont reliées');

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut, groupe_id) values
       (tests.onglet('poids-lourd'), 'G2 avec un onglet interdit', now(), 'a2222222-2222-4222-8222-222222222222'),
       (tests.onglet('rack'),        'G2 avec un onglet interdit', now(), 'a2222222-2222-4222-8222-222222222222') $$,
  '42501', null,
  'Si un des onglets est interdit, aucune occurrence n''est créée'
);
select is_empty($$ select 1 from public.taches where groupe_id = 'a2222222-2222-4222-8222-222222222222' $$,
  'Tout ou rien : pas d''occurrence orpheline');

select throws_ok(
  $$ update public.taches set groupe_id = gen_random_uuid() where titre = 'G1 livraison' $$,
  '42501', null,
  'Une occurrence ne peut pas changer de groupe après coup'
);

select tests.se_connecter('emp.t1@rls.test');
select lives_ok(
  $$ insert into public.taches (onglet_id, titre, debut, assignee_id, groupe_id) values
       (tests.onglet('poids-lourd'), 'G3 emp.t1', now() + interval '1 day', tests.id('emp.t1@rls.test'), 'a3333333-3333-4333-8333-333333333333'),
       (tests.onglet('poids-lourd'), 'G3 emp.t1', now() + interval '2 day', tests.id('emp.t1@rls.test'), 'a3333333-3333-4333-8333-333333333333') $$,
  'Un employé peut poser sa tâche sur plusieurs jours'
);
select is_empty($$ select 1 from public.taches where groupe_id = 'a1111111-1111-4111-8111-111111111111' $$,
  'Un employé ne voit pas les occurrences liées qui ne le concernent pas');

-- -----------------------------------------------------------------------------
-- Comptes invités par SMS : connexion par numéro
-- -----------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', true);

insert into public.coordonnees (profil_id, telephone) values
  (tests.id('emp.t1@rls.test'),   '+33611111111'),
  (tests.id('inactif@rls.test'),  '+33655555555');

select throws_ok(
  $$ insert into public.coordonnees (profil_id, telephone) values (tests.id('emp.t2@rls.test'), '+33611111111') $$,
  '23505', null,
  'Un numéro ne peut appartenir qu''à une seule personne'
);
select is(public.email_du_telephone('+33611111111'), 'emp.t1@rls.test',
  'Le serveur retrouve le compte d''un numéro');
select is(public.email_du_telephone('+33655555555'), null,
  'Un compte désactivé ne peut pas se connecter par son numéro');
select is(public.email_du_telephone('+33699999999'), null,
  'Numéro inconnu : rien');

select tests.se_connecter('emp.t2@rls.test');
select throws_ok($$ select public.email_du_telephone('+33611111111') $$, '42501', null,
  'Impossible de retrouver le compte d''un numéro depuis l''application');
select tests.anonyme();
select throws_ok($$ select public.email_du_telephone('+33611111111') $$, '42501', null,
  'Ni sans être connecté');

select * from finish();
rollback;
