-- =============================================================================
-- TESTS — SOUS-ONGLETS : Transport → Poids lourd / Poids léger / TP
-- =============================================================================
begin;
\ir outils/jeu_de_test.psql
select no_plan();

-- -----------------------------------------------------------------------------
-- L'arbre : TP est un sous-onglet de Transport, plus un onglet principal
-- -----------------------------------------------------------------------------
select results_eq(
  $$ select slug from public.onglets where parent_id is null order by ordre $$,
  array['rack', 'transport', 'commercial'],
  'Les onglets principaux sont Rack, Transport et Commercial'
);

select results_eq(
  $$ select slug from public.onglets where parent_id = tests.onglet('transport') order by ordre $$,
  array['poids-lourd', 'poids-leger', 'tp'],
  'Transport contient Poids lourd, Poids léger et TP, dans cet ordre'
);

-- Responsable de TP seulement : TP et Transport qui le contient, rien d'autre.
insert into public.acces_onglets (profil_id, onglet_id, role)
values (tests.id('sans.acces@rls.test'), tests.onglet('tp'), 'responsable');
select tests.se_connecter('sans.acces@rls.test');

select results_eq(
  $$ select slug from public.onglets order by slug $$,
  array['tp', 'transport'],
  'Un responsable TP voit Transport et TP, ni Poids lourd ni Poids léger'
);

select results_eq(
  $$ select titre from public.taches $$,
  array['P1 créée par l''admin'],
  'Un responsable TP voit les tâches de TP, aucune autre tâche de Transport'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('poids-lourd'), 'Intrusion Poids lourd', now()) $$,
  '42501', null,
  'Un responsable TP ne peut pas créer de tâche dans Poids lourd'
);

-- L'inverse : un rôle dans les autres sous-onglets de Transport n'ouvre pas TP.
reset role;
select tests.se_connecter('resp.transport@rls.test');

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('tp'), 'Intrusion TP', now()) $$,
  '42501', null,
  'Un responsable de Poids lourd et Poids léger ne peut pas créer de tâche dans TP'
);

select throws_ok(
  $$ update public.taches set onglet_id = tests.onglet('tp') where titre = 'T4 sans assigné' $$,
  '42501', 'Seul un responsable des deux onglets peut déplacer une tâche vers un autre onglet.',
  'Un responsable de Poids lourd et Poids léger ne peut pas envoyer une tâche dans TP'
);

-- -----------------------------------------------------------------------------
-- Employé Poids léger : il ne voit que son sous-onglet
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('emp.leger@rls.test');

select results_eq(
  $$ select slug from public.onglets order by slug $$,
  array['poids-leger', 'transport'],
  'Un employé Poids léger voit Transport et Poids léger, pas Poids lourd'
);

select results_eq(
  $$ select titre from public.taches $$,
  array['L1 assignée à emp.leger'],
  'Un employé Poids léger ne voit que sa tâche, aucune tâche de Poids lourd'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('poids-lourd'), 'Intrusion Poids lourd', now()) $$,
  '42501', null,
  'Un employé Poids léger ne peut pas créer de tâche dans Poids lourd'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('transport'), 'Directement dans Transport', now()) $$,
  '23514', null,
  'Un employé ne peut pas créer de tâche directement dans Transport'
);

-- -----------------------------------------------------------------------------
-- Les onglets ne se créent pas par l'API (uniquement par une ligne en base)
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('admin@rls.test');

select throws_ok(
  $$ insert into public.onglets (slug, nom, parent_id)
     values ('frigo', 'Frigorifique', tests.onglet('transport')) $$,
  '42501', null,
  'Même l''admin ne peut pas créer un onglet via l''API'
);

select throws_ok(
  $$ update public.onglets set parent_id = null where slug = 'poids-lourd' $$,
  '42501', null,
  'Même l''admin ne peut pas déplacer un sous-onglet via l''API'
);

-- -----------------------------------------------------------------------------
-- Tâches et accès : toujours sur un onglet final, jamais sur Transport
-- -----------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('transport'), 'Directement dans Transport', now()) $$,
  '23514',
  'Une tâche se range dans un sous-onglet (par exemple Poids lourd ou Poids léger), pas directement dans un onglet qui en contient.',
  'Même l''admin ne peut pas mettre une tâche directement dans Transport'
);

select throws_ok(
  $$ update public.taches set onglet_id = tests.onglet('transport') where titre = 'R1 assignée à emp.r' $$,
  '23514', null,
  'On ne peut pas déplacer une tâche vers Transport (seulement vers un sous-onglet)'
);

select throws_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role)
     values (tests.id('emp.r@rls.test'), tests.onglet('transport'), 'employe') $$,
  '23514',
  'Un accès se donne sur un sous-onglet, pas directement sur un onglet qui en contient.',
  'Un accès ne se donne pas directement sur Transport'
);

-- « Accès Transport en 1 clic » : une seule requête donne le même rôle sur
-- tous les sous-onglets (c'est ce que fait l'écran admin).
select lives_ok(
  $$ insert into public.acces_onglets (profil_id, onglet_id, role)
     select tests.id('emp.r@rls.test'), o.id, 'employe'
     from public.onglets o where o.parent_id = tests.onglet('transport') $$,
  'L''admin peut donner l''accès à tout Transport en une fois'
);

reset role;
select tests.se_connecter('emp.r@rls.test');
select results_eq(
  $$ select slug from public.onglets order by slug $$,
  array['poids-leger', 'poids-lourd', 'rack', 'tp', 'transport'],
  'Avec l''accès à tout Transport, emp.r voit maintenant les trois sous-onglets'
);

-- -----------------------------------------------------------------------------
-- Déplacer une tâche entre Poids lourd et Poids léger
-- -----------------------------------------------------------------------------
reset role;
select tests.se_connecter('resp.lourd@rls.test');

select throws_ok(
  $$ update public.taches set onglet_id = tests.onglet('poids-leger'), assignee_id = null
     where titre = 'T4 sans assigné' $$,
  '42501', 'Seul un responsable des deux onglets peut déplacer une tâche vers un autre onglet.',
  'Un responsable de Poids lourd seulement ne peut pas envoyer une tâche dans Poids léger'
);

select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut)
     values (tests.onglet('poids-leger'), 'Intrusion Poids léger', now()) $$,
  '42501', null,
  'Un responsable de Poids lourd seulement ne peut pas créer de tâche dans Poids léger'
);

reset role;
select tests.se_connecter('resp.transport@rls.test');

select lives_ok(
  $$ update public.taches set onglet_id = tests.onglet('poids-leger')
     where titre = 'T4 sans assigné' $$,
  'Un responsable de Poids lourd et Poids léger peut déplacer une tâche de l''un à l''autre'
);

select throws_ok(
  $$ update public.taches set onglet_id = tests.onglet('poids-leger')
     where titre = 'T1 assignée à emp.t1' $$,
  '23514', 'La personne assignée n''a pas accès à cet onglet.',
  'Une tâche ne change pas de sous-onglet si la personne assignée n''y a pas accès'
);

-- -----------------------------------------------------------------------------
-- Forme de l'arbre (opérations faites en base, comme une migration)
-- -----------------------------------------------------------------------------
reset role;

select throws_ok(
  $$ insert into public.onglets (slug, nom, parent_id) values ('trop-profond', 'Trop profond', tests.onglet('poids-lourd')) $$,
  '23514', 'Un sous-onglet ne peut pas contenir lui-même de sous-onglets (un seul niveau).',
  'Un seul niveau : pas de sous-onglet dans un sous-onglet'
);

select throws_ok(
  $$ update public.onglets set parent_id = tests.onglet('rack') where slug = 'transport' $$,
  '23514', null,
  'Un onglet qui a des sous-onglets ne peut pas devenir lui-même un sous-onglet'
);

select throws_ok(
  $$ update public.onglets set parent_id = id where slug = 'rack' $$,
  '23514', null,
  'Un onglet ne peut pas être son propre parent'
);

-- Ajouter un sous-onglet = une ligne. Personne n'y a accès au départ.
select lives_ok(
  $$ insert into public.onglets (slug, nom, ordre, parent_id)
     values ('frigo', 'Frigorifique', 4, tests.onglet('transport')) $$,
  'Ajouter un sous-onglet se fait avec une simple ligne'
);

select tests.se_connecter('resp.transport@rls.test');
select is_empty(
  $$ select 1 from public.onglets where slug = 'frigo' $$,
  'Un nouveau sous-onglet n''est visible que de ceux qui y ont un accès'
);

reset role;
select tests.se_connecter('admin@rls.test');
select isnt_empty(
  $$ select 1 from public.onglets where slug = 'frigo' $$,
  'L''admin voit immédiatement le nouveau sous-onglet'
);

-- Découper un onglet qui a déjà des tâches : le 1er sous-onglet reprend tout,
-- y compris une tâche assignée à un compte désactivé depuis.
reset role;
update public.profils set actif = true where email = 'inactif@rls.test';
insert into public.acces_onglets (profil_id, onglet_id, role)
  values (tests.id('inactif@rls.test'), tests.onglet('rack'), 'employe');
update public.taches set assignee_id = tests.id('inactif@rls.test') where titre = 'R2 créée par emp.r';
update public.profils set actif = false where email = 'inactif@rls.test';

select lives_ok(
  $$ insert into public.onglets (slug, nom, ordre, parent_id)
     values ('rack-atelier', 'Atelier', 1, tests.onglet('rack')) $$,
  'On peut découper un onglet qui contient déjà des tâches'
);

select is(
  (select count(*)::int from public.taches where onglet_id = tests.onglet('rack-atelier')), 2,
  'Les tâches de l''onglet découpé passent dans son premier sous-onglet'
);

select is(
  (select role::text from public.acces_onglets
   where profil_id = tests.id('emp.r@rls.test') and onglet_id = tests.onglet('rack-atelier')), 'employe',
  'Les accès de l''onglet découpé passent dans son premier sous-onglet, avec le même rôle'
);

select is_empty(
  $$ select 1 from public.acces_onglets where onglet_id = tests.onglet('rack') $$,
  'Plus aucun accès ne reste sur l''onglet découpé'
);

select tests.se_connecter('emp.r@rls.test');
select set_eq(
  $$ select titre from public.taches where onglet_id = tests.onglet('rack-atelier') $$,
  array['R1 assignée à emp.r', 'R2 créée par emp.r'],
  'Après le découpage, l''employé voit toujours ses tâches'
);

reset role;
select throws_ok(
  $$ insert into public.taches (onglet_id, titre, debut, cree_par)
     values (tests.onglet('rack'), 'Dans Rack découpé', now(), tests.id('admin@rls.test')) $$,
  '23514', null,
  'Une fois découpé, l''onglet n''accepte plus de tâche directement'
);

select * from finish();
rollback;
