-- =============================================================================
-- DONNÉES DE TEST (développement local uniquement)
-- =============================================================================
-- Chargé automatiquement par « supabase db reset ».
-- Mot de passe de tous les comptes : Agenda2026!
--
--   patron@agenda.test   Admin (tous les onglets)
--   sophie@agenda.test   Responsable Transport (Poids lourd + Poids léger)
--   lucas@agenda.test    Employé Transport · Poids lourd
--   nadia@agenda.test    Employée Transport · Poids léger
--   thomas@agenda.test   Employé Rack
--
-- Onglets : Rack, Transport (sous-onglets Poids lourd, Poids léger et TP), Commercial.
-- TP et Commercial n'ont encore personne : seul l'admin y voit leurs tâches.
--
-- Les dates des tâches sont calculées par rapport à AUJOURD'HUI (heure de
-- Paris) : il y a donc toujours des tâches manquées, du jour et à venir.
-- =============================================================================

-- Petite fonction temporaire : « dans N jours à HH:MM, heure de Paris ».
create function pg_temp.a(jours integer, heure text)
returns timestamptz
language sql
as $$
  select (date_trunc('day', now() at time zone 'Europe/Paris')
          + make_interval(days => jours)
          + heure::time) at time zone 'Europe/Paris';
$$;

-- -----------------------------------------------------------------------------
-- Comptes (le profil est créé automatiquement par le déclencheur)
-- -----------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('Agenda2026!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('nom', u.nom), now(), now(),
  '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'patron@agenda.test', 'Rayane Moreau'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'sophie@agenda.test', 'Sophie Martin'),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'lucas@agenda.test',  'Lucas Bernard'),
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'nadia@agenda.test',  'Nadia Haddad'),
  ('a0000000-0000-4000-8000-000000000005'::uuid, 'thomas@agenda.test', 'Thomas Petit')
) as u(id, email, nom);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@agenda.test';

-- -----------------------------------------------------------------------------
-- Rôles
-- -----------------------------------------------------------------------------
update public.profils set est_admin = true where email = 'patron@agenda.test';

insert into public.acces_onglets (profil_id, onglet_id, role)
select p.id, o.id, r.role::public.role_onglet
from (values
  ('sophie@agenda.test', 'poids-lourd', 'responsable'),
  ('sophie@agenda.test', 'poids-leger', 'responsable'),
  ('lucas@agenda.test',  'poids-lourd', 'employe'),
  ('nadia@agenda.test',  'poids-leger', 'employe'),
  ('thomas@agenda.test', 'rack',        'employe')
) as r(email, onglet, role)
join public.profils p on p.email = r.email
join public.onglets o on o.slug = r.onglet;

-- -----------------------------------------------------------------------------
-- Tâches (l'origine / la couleur est calculée par la base selon le créateur)
-- -----------------------------------------------------------------------------
insert into public.taches
  (onglet_id, titre, debut, fin, vehicule, client, adresse, statut, urgente, assignee_id, cree_par)
select
  (select id from public.onglets where slug = t.onglet),
  t.titre, t.debut, t.fin, t.vehicule, t.client, t.adresse,
  t.statut::public.statut_tache, t.urgente,
  (select id from public.profils where email = t.assignee),
  (select id from public.profils where email = t.createur)
from (values
  -- TRANSPORT : Poids lourd (Lucas) et Poids léger (Nadia) ---------------------
  ('poids-lourd', 'Livraison palettes entrepôt Bonneuil', pg_temp.a(0, '08:00'), pg_temp.a(0, '10:30'),
   'Camion 19 t — FG-482-KL', 'Leroy Merlin Bonneuil', 'Rue de l''Échat, 94380 Bonneuil-sur-Marne',
   'a_faire', true, 'lucas@agenda.test', 'sophie@agenda.test'),

  ('poids-leger', 'Enlèvement retour client', pg_temp.a(-1, '14:00'), null,
   'Fourgon 20 m³', 'Mobilier Durand', '12 avenue Jean Jaurès, 94200 Ivry-sur-Seine',
   'a_faire', false, 'nadia@agenda.test', 'sophie@agenda.test'),

  ('poids-lourd', 'Contrôle technique du porteur', pg_temp.a(-3, '09:00'), pg_temp.a(-3, '10:00'),
   'Porteur 12 t — GH-114-PA', null, 'Autosur Créteil',
   'a_faire', false, 'lucas@agenda.test', 'patron@agenda.test'),

  ('poids-lourd', 'Chargement quai 3', pg_temp.a(0, '06:30'), pg_temp.a(0, '07:30'),
   'Camion 19 t — FG-482-KL', null, null,
   'en_cours', false, 'lucas@agenda.test', 'sophie@agenda.test'),

  ('poids-lourd', 'Plein et lavage du camion', pg_temp.a(0, '17:30'), null,
   'Camion 19 t — FG-482-KL', null, 'Station Total, Valenton',
   'a_faire', false, 'lucas@agenda.test', 'lucas@agenda.test'),

  ('poids-leger', 'Tournée Rungis', pg_temp.a(1, '05:30'), pg_temp.a(1, '12:00'),
   'Fourgon frigorifique 12 m³', 'Halles de Rungis', '1 rue de la Tour, 94150 Rungis',
   'a_faire', false, 'nadia@agenda.test', 'sophie@agenda.test'),

  ('poids-lourd', 'Livraison urgente pièces détachées', pg_temp.a(1, '10:00'), null,
   'Porteur 12 t — GH-114-PA', 'Garage Duval', '8 rue des Artisans, 94000 Créteil',
   'a_faire', true, 'lucas@agenda.test', 'patron@agenda.test'),

  ('poids-leger', 'Récupérer les bons signés chez le client', pg_temp.a(1, '15:00'), null,
   null, 'Mobilier Durand', null,
   'a_faire', false, 'nadia@agenda.test', 'nadia@agenda.test'),

  ('poids-lourd', 'Rendez-vous assurance flotte', pg_temp.a(2, '11:00'), null,
   null, null, null,
   'a_faire', false, null, 'sophie@agenda.test'),

  ('poids-leger', 'Déménagement bureaux Créteil', pg_temp.a(3, '08:00'), pg_temp.a(3, '18:00'),
   '2 fourgons 20 m³', 'Cabinet Morel', '3 place Salvador Allende, 94000 Créteil',
   'a_faire', false, 'nadia@agenda.test', 'sophie@agenda.test'),

  ('poids-lourd', 'Livraison longue distance Lyon', pg_temp.a(5, '06:00'), pg_temp.a(6, '14:00'),
   'Semi-remorque — KL-902-ZT', 'Rayonnages du Rhône', 'ZI Mi-Plaine, 69800 Saint-Priest',
   'a_faire', false, 'lucas@agenda.test', 'patron@agenda.test'),

  ('poids-lourd', 'Livraison magasin Thiais', pg_temp.a(-1, '09:00'), pg_temp.a(-1, '11:00'),
   'Camion 19 t — FG-482-KL', 'Belle Épine', 'Centre commercial Belle Épine, 94320 Thiais',
   'terminee', false, 'lucas@agenda.test', 'sophie@agenda.test'),

  ('poids-leger', 'Navette aéroport annulée', pg_temp.a(-2, '07:00'), null,
   'Fourgon 12 m³', 'Orly Fret', null,
   'annulee', false, 'nadia@agenda.test', 'sophie@agenda.test'),

  -- RACK ----------------------------------------------------------------------
  ('rack', 'Installation rayonnage entrepôt', pg_temp.a(0, '09:00'), pg_temp.a(0, '16:00'),
   'Utilitaire atelier', 'Brico Dépôt Vitry', '45 quai Jules Guesde, 94400 Vitry-sur-Seine',
   'en_cours', true, 'thomas@agenda.test', 'patron@agenda.test'),

  ('rack', 'Démontage des racks', pg_temp.a(-1, '08:00'), pg_temp.a(-1, '12:00'),
   null, 'Imprimerie Lenoir', '27 rue de Paris, 94800 Villejuif',
   'a_faire', false, 'thomas@agenda.test', 'patron@agenda.test'),

  ('rack', 'Prise de cotes magasin', pg_temp.a(2, '10:00'), null,
   null, 'Pharmacie du Marché', null,
   'a_faire', true, 'thomas@agenda.test', 'thomas@agenda.test'),

  ('rack', 'Devis rayonnage cave', pg_temp.a(4, '14:00'), null,
   null, null, null,
   'a_faire', false, null, 'patron@agenda.test'),

  ('rack', 'Commande de lisses et échelles', pg_temp.a(9, '09:30'), null,
   null, 'Fournisseur Mecalux', null,
   'a_faire', false, 'thomas@agenda.test', 'patron@agenda.test'),

  -- TRANSPORT : TP (travaux publics), pas encore d'équipe, tâches de l'admin ---
  ('tp', 'Visite de chantier VRD', pg_temp.a(0, '13:30'), pg_temp.a(0, '15:00'),
   null, 'Mairie de Choisy-le-Roi', 'Avenue de Villeneuve-Saint-Georges, 94600 Choisy-le-Roi',
   'a_faire', false, null, 'patron@agenda.test'),

  ('tp', 'Location mini-pelle', pg_temp.a(2, '07:30'), pg_temp.a(4, '17:00'),
   'Mini-pelle 2,5 t', 'Kiloutou Créteil', null,
   'a_faire', false, null, 'patron@agenda.test'),

  ('tp', 'Réponse appel d''offres voirie', pg_temp.a(-1, '18:00'), null,
   null, 'Conseil départemental 94', null,
   'a_faire', true, null, 'patron@agenda.test')
) as t(onglet, titre, debut, fin, vehicule, client, adresse, statut, urgente, assignee, createur);

-- -----------------------------------------------------------------------------
-- Champs propres à chaque onglet (migration « champs par onglet »).
-- Certaines tâches restent volontairement incomplètes.
-- -----------------------------------------------------------------------------
-- Poids léger : véhicule, chauffeur, code tournée, observations.
update public.taches t
set chauffeur = v.chauffeur, code_tournee = v.code, observations = v.obs, client = null, adresse = null
from (values
  ('Enlèvement retour client', 'Nadia Haddad', 'VL-IVR-02', 'Mobilier Durand, 12 avenue Jean Jaurès à Ivry. Retour de 3 colis : faire signer le bon de reprise.'),
  ('Tournée Rungis', 'Nadia Haddad', 'VL-RUN-01', 'Fourgon frigorifique : vérifier la température avant le départ (entre 2 et 4 °C).'),
  ('Récupérer les bons signés chez le client', 'Nadia Haddad', null, 'Chez Mobilier Durand.'),
  ('Déménagement bureaux Créteil', 'Nadia Haddad', 'VL-CRE-07', 'Cabinet Morel. Accès par le parking souterrain, badge à demander à l''accueil.'),
  ('Navette aéroport annulée', null, 'VL-ORY-03', 'Annulée par le client la veille.')
) as v(titre, chauffeur, code, obs)
where t.titre = v.titre and t.onglet_id = (select id from public.onglets where slug = 'poids-leger');

-- Rack : véhicule, client, adresse, chef d'équipe.
update public.taches t
set chef_equipe = v.chef
from (values
  ('Installation rayonnage entrepôt', 'Thomas Petit'),
  ('Démontage des racks', 'Thomas Petit'),
  ('Prise de cotes magasin', 'Thomas Petit')
) as v(titre, chef)
where t.titre = v.titre and t.onglet_id = (select id from public.onglets where slug = 'rack');

-- Poids lourd et TP : immatriculation, client, adresse, adresses de chargement et de livraison, observations.
update public.taches t
set adresse_chargement = v.chargement, adresse_livraison = v.livraison, observations = v.obs
from (values
  ('Livraison palettes entrepôt Bonneuil', 'Entrepôt, quai 2, Valenton', 'Rue de l''Échat, 94380 Bonneuil-sur-Marne', '24 palettes filmées. Prévenir le magasin 30 min avant.'),
  ('Livraison urgente pièces détachées', 'Pièces Pro, Rungis', '8 rue des Artisans, 94000 Créteil', 'À livrer avant midi : appeler le garage en arrivant.'),
  ('Livraison longue distance Lyon', 'Entrepôt, Valenton', 'ZI Mi-Plaine, 69800 Saint-Priest', 'Pause obligatoire à Mâcon. Retour à vide le lendemain.'),
  ('Livraison magasin Thiais', 'Entrepôt, Valenton', 'Centre commercial Belle Épine, 94320 Thiais', null),
  ('Location mini-pelle', 'Kiloutou Créteil', 'Chantier avenue de Villeneuve-Saint-Georges, 94600 Choisy-le-Roi', 'Prévoir le porte-engin.'),
  ('Visite de chantier VRD', null, null, 'Apporter les plans et le métré.')
) as v(titre, chargement, livraison, obs)
where t.titre = v.titre and t.onglet_id in (select id from public.onglets where slug in ('poids-lourd', 'tp'));

-- -----------------------------------------------------------------------------
-- COMMERCIAL (onglet ajouté par la migration « secteur commercial ») :
-- pas encore d'équipe, tâches de l'admin.
-- -----------------------------------------------------------------------------
insert into public.taches (onglet_id, titre, debut, fin, client, lieu, commercial, observations, urgente, cree_par)
select
  (select id from public.onglets where slug = 'commercial'),
  t.titre, t.debut, t.fin, t.client, t.lieu, t.commercial, t.obs, t.urgente,
  (select id from public.profils where email = 'patron@agenda.test')
from (values
  ('Rendez-vous client entrepôt Rungis', pg_temp.a(1, '14:00'), pg_temp.a(1, '15:30'),
   'Logistique Rungis', 'MIN de Rungis, 94150 Rungis', 'Karim Benali', 'Présenter l''offre racks + transport.', false),
  ('Salon de l''intralogistique', pg_temp.a(4, '09:00'), pg_temp.a(4, '18:00'),
   null, 'Paris Expo Porte de Versailles, 75015 Paris', 'Karim Benali', 'Stand B12. Prévoir les brochures et le catalogue racks.', false),
  ('Relance devis Pharmacie du Marché', pg_temp.a(0, '17:00'), null,
   'Pharmacie du Marché', null, 'Karim Benali', null, true)
) as t(titre, debut, fin, client, lieu, commercial, obs, urgente);
