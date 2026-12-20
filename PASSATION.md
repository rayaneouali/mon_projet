# Passation : héberger et déployer TEAMLINK (agenda multisecteur)

Document destiné à la personne (ou à l'agent) qui reprend le projet pour l'héberger sur un serveur (VPS). Le **README.md** reste la référence pour le fonctionnement, les rôles et les tests. Ce document se concentre sur ce qu'il faut savoir **pour déployer sans casser la sécurité**.

---

## 1. En bref

| Élément | Valeur |
| --- | --- |
| Dépôt | `rayaneouali/mon_projet`, branche **`claude/great-mayer-pauahs`** (la branche `main` ne contient que le commit initial) |
| Application | Agenda d'équipe multisecteur : un onglet par activité (Rack ; Transport avec ses sous-onglets Poids lourd et Poids léger ; TP ; Commercial), calendrier par onglet, vue combinée de Transport, espace admin « Équipe » |
| Front + serveur | Next.js **16.5.1** (App Router, rendu à la demande), React 19.3, TypeScript |
| Données + comptes | Supabase : Postgres, Auth (email ou numéro de portable + mot de passe, invitations par email ou SMS), Realtime, règles **RLS** |
| Autres bibliothèques | FullCalendar 7, Tailwind CSS 4 ; décor en particules dessiné sur un `<canvas>`, sans bibliothèque 3D |
| Node.js | **20.9 ou plus récent** |
| État | Fonctionnel et vérifié : 176 tests pgTAP (règles d'accès), 136 tests Vitest, lint, typecheck et build sans erreur |
| Hébergement choisi | **Supabase Cloud** pour la base et les comptes (région européenne), dans un projet **séparé** de celui du rayonnage ; le VPS n'héberge que l'application Next.js |

La version mono-activité « rayonnage » vit dans un autre dépôt (`AGENDA_MDC`). Les deux applications ne partagent ni base, ni comptes, ni clés.

---

## 2. Architecture

```
Navigateur ──HTTPS──▶ Next.js (Node, port 3000 par défaut)
    │                      │  pages rendues côté serveur avec la session de la personne
    │                      │  actions serveur de l'espace Équipe (seul endroit qui utilise la clé secrète)
    │                      ▼
    └──────HTTPS──────▶ Supabase (API REST/Auth/Realtime) ──▶ Postgres + RLS
```

- **Le navigateur parle aussi directement à Supabase** (lecture et écriture des tâches, temps réel), avec la clé **publique**. C'est voulu : toute la sécurité est dans la base (RLS + déclencheurs). L'URL Supabase doit donc être joignable publiquement en HTTPS.
- **La clé secrète** (`SUPABASE_SECRET_KEY`) n'est lue que dans `src/lib/supabase/admin.ts` (marqué `server-only`). Elle sert à : envoyer une invitation (email, ou création du compte et du lien pour une invitation par SMS), bloquer ou débloquer un compte, retrouver le compte d'un numéro à la connexion par numéro. Elle ne doit **jamais** être exposée au navigateur ni préfixée `NEXT_PUBLIC_`.
- `src/proxy.ts` (l'équivalent du « middleware » dans Next 16) rafraîchit la session et renvoie vers `/connexion` quand on n'est pas connecté.
- Aucun stockage de fichiers. Une seule tâche planifiée : les rappels SMS (section 7). Services tiers : Supabase, l'envoi d'emails (SMTP) et OVHcloud SMS (rappels et invitations par SMS).

Modèle de données (détail dans `supabase/migrations/`) :

| Table | Rôle |
| --- | --- |
| `onglets` | Les onglets et sous-onglets (slug, nom, ordre, `parent_id` pour un sous-onglet, `champs` : cases de tâche proposées dans cet onglet). Un onglet s'ajoute avec une ligne SQL (README, section 5). Tâches et accès vont toujours dans un onglet « final » (jamais directement dans Transport). |
| `profils` | Une ligne par compte (nom, `est_admin`, `actif`), créée automatiquement à la création du compte Auth. |
| `acces_onglets` | Rôle d'une personne dans un onglet final : `employe` ou `responsable`. |
| `taches` | Les tâches (onglet, titre, début/fin, statut, urgente, assignée à, créée par, origine, et les cases propres aux onglets : véhicule, client, adresse, chauffeur, code tournée, chef d'équipe, adresses de chargement et de livraison, observations). |

---

## 3. Variables d'environnement

| Variable | Où | Valeur |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | navigateur + serveur | URL publique HTTPS de l'API Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | navigateur + serveur | clé publique (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | **serveur uniquement** | clé secrète (`sb_secret_…`) |
| `NEXT_PUBLIC_SITE_URL` | serveur | URL publique de l'application, sans `/` final (sert aux liens d'invitation) |

⚠️ **Les variables `NEXT_PUBLIC_*` sont figées dans le code au moment du `next build`.** Elles doivent donc avoir leurs valeurs de production **pendant la construction** (et pas seulement au démarrage). Avec Docker, les passer en arguments de construction, ou construire sur le serveur avec le bon fichier d'environnement.

Le modèle est dans `.env.example`. Ne jamais committer de fichier `.env*` contenant de vraies clés (déjà ignorés par git).

---

## 4. Base de données

### Migrations (à appliquer dans l'ordre)

```
supabase/migrations/20261208150000_schema.sql                     tables, contraintes, index
supabase/migrations/20261208150100_fonctions_et_declencheurs.sql  fonctions prive.*, déclencheurs de contrôle
supabase/migrations/20261208150200_regles_rls.sql                 toutes les règles d'accès
supabase/migrations/20261208150300_onglets_initiaux.sql           premiers onglets + publication temps réel de `taches`
supabase/migrations/20261209100000_sous_onglets.sql               sous-onglets : Rack, Transport (Poids lourd, Poids léger), TP
supabase/migrations/20261220100000_champs_par_onglet.sql          cases de tâche propres à chaque onglet (chauffeur, code tournée, adresses de chargement / livraison, observations…)
supabase/migrations/20261220110000_rappels_sms.sql                rappels SMS : numéros (table coordonnees), journal des envois, fonctions réservées au serveur
supabase/migrations/20261221100000_secteur_commercial.sql         onglet Commercial ; cases « lieu » et « nom du commercial »
supabase/migrations/20261221110000_taches_liees.sql               une tâche sur plusieurs jours / secteurs : colonne groupe_id
supabase/migrations/20261221120000_comptes_telephone.sql          comptes invités par SMS : numéro unique, fonction email_du_telephone (serveur seul)
```

- Avec **Supabase Cloud** : `npx supabase link --project-ref …` puis `npx supabase db push` (README, section 6a).
- Avec **Supabase auto-hébergé** : appliquer les 10 fichiers dans l'ordre (par exemple avec `psql`) sur la base, ou utiliser `npx supabase db push --db-url postgresql://…`. La migration `onglets_initiaux` ajoute `taches` à la publication `supabase_realtime` si elle existe : vérifier que le temps réel est actif.

### Ce qu'il ne faut PAS envoyer en production

- `supabase/seed.sql` : comptes et tâches **de démonstration** (mot de passe connu). Uniquement en local.
- `supabase/config.jsonc` : réglages du Supabase **local** (ports 543xx, URL `localhost:3000`). Ils ne s'appliquent pas à un projet en ligne : voir la section 5.

### Vérifier les règles d'accès

`npm run db:test` lance les 176 tests pgTAP sur un Supabase **local** (Docker). À relancer après toute modification du schéma ou des règles, avant de pousser en production.

---

## 5. Réglages d'authentification à refaire en production

À faire dans le tableau de bord Supabase (Cloud) ou dans la configuration de GoTrue (auto-hébergé : variables `GOTRUE_*` / `.env` du docker-compose Supabase) :

| Réglage | Valeur | Pourquoi |
| --- | --- | --- |
| Inscriptions libres | **désactivées** | Seules les personnes invitées entrent |
| Site URL | `https://<domaine de l'appli>` | Les emails utilisent `{{ .SiteURL }}/auth/confirmer?token_hash=…` |
| Redirect URLs | `https://<domaine de l'appli>/**` | Retour après invitation / mot de passe oublié |
| Durée des liens email (OTP) | `86400` s (24 h) | Une invitation reste valable une journée |
| Modèle « Invite user » | `supabase/templates/invitation.html`, sujet « Vous êtes invité·e sur TEAMLINK » | Email en français |
| Modèle « Reset password » | `supabase/templates/mot-de-passe.html`, sujet « TEAMLINK : réinitialisation de votre mot de passe » | Email en français |
| SMTP | un vrai service (Resend, Brevo…) avec domaine validé | Indispensable avant d'inviter l'équipe |

---

## 6. Déployer l'application Next.js

```bash
npm ci
npm run build
npm start
```

- `npm start` écoute sur le **port 3000** (défaut de Next.js). Pour un autre port et n'écouter qu'en local : `npx next start -H 127.0.0.1 -p <port>`.
- Mettre un **reverse proxy HTTPS** devant (Caddy, Nginx, Traefik…) : les cookies de session et l'installation sur téléphone (PWA) demandent HTTPS.
- Faire tourner le processus avec un gestionnaire qui le relance (systemd, PM2, ou un conteneur avec `restart: unless-stopped`).
- Pour une image Docker légère, on peut ajouter `output: "standalone"` dans `next.config.ts` (pas activé aujourd'hui).
- Les en-têtes de sécurité (X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy) sont déjà posés par `next.config.ts`.

> **Next.js 16 diffère des versions précédentes** (par exemple `proxy.ts` au lieu de `middleware.ts`, `params` et `searchParams` asynchrones). Avant de modifier le code ou la configuration Next, lire la documentation livrée dans `node_modules/next/dist/docs/` (voir `AGENTS.md`).

### Créer le premier admin

Une seule fois, une fois la base en place :

```bash
npm run creer-admin -- patron@entreprise.fr "Prénom Nom"
```

Le script lit `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` et `NEXT_PUBLIC_SITE_URL` (variables d'environnement ou `.env.local`). Option `--mot-de-passe "…"` si les emails ne partent pas encore. Personne ne peut devenir admin depuis l'application.

---

## 7. Rappels SMS des tâches urgentes

Pour chaque tâche **urgente** non terminée, un SMS **24 h avant** son début, puis un **1 h avant**. Le SMS va à la personne assignée ; s'il n'y en a pas, aux responsables de l'onglet. Seuls les comptes actifs qui ont un numéro et n'ont pas coupé les SMS sont concernés. Un même rappel n'est jamais envoyé deux fois ; une tâche déplacée repart avec de nouveaux rappels.

- **Numéros** : chacun saisit le sien dans « Mon profil » (et peut couper les SMS), l'admin peut le saisir dans Équipe. Ils sont rangés dans la table `coordonnees`, lisible seulement par la personne et l'admin.
- **Envoi** : le script `scripts/envoyer-rappels.mjs` (`npm run rappels`), à lancer **chaque minute** sur le serveur (minuteur systemd, sous l'utilisateur de l'appli). Il demande la liste à la base (`rappels_a_envoyer`), envoie par l'**API OVHcloud SMS**, puis note chaque envoi (`noter_rappel`). Ces deux fonctions et le journal `rappels_envoyes` ne sont accessibles qu'avec la clé secrète.
- **Texte** : toujours **1 seul SMS** (160 caractères, accents convertis au besoin), par exemple : « TEAMLINK - URGENT demain 08h00 : Livraison palettes Bonneuil (Transport - Poids lourd). teamlink.gleamly.fr ».

### Variables du script (en plus de celles de l'appli)

| Variable | Rôle |
| --- | --- |
| `SMS_MODE` | `journal` (défaut) : affiche les SMS dans les journaux **sans les envoyer** ; `envoi` : envoie réellement |
| `SMS_MAX_PAR_PASSAGE` | garde-fou contre un emballement (défaut 30 SMS par minute) |
| `OVH_APP_KEY`, `OVH_APP_SECRET`, `OVH_CONSUMER_KEY` | clés de l'API OVHcloud, limitées si possible au droit `POST /sms/<service>/jobs` |
| `OVH_SMS_SERVICE` | le compte SMS OVH, par exemple `sms-ab12345-1` |
| `OVH_SMS_EXPEDITEUR` | facultatif : `TEAMLINK` une fois l'expéditeur validé par OVH ; vide = OVH envoie depuis un numéro court |

Ces clés sont **secrètes** : un fichier d'environnement en 600, lisible par l'utilisateur de l'appli seul, jamais préfixées `NEXT_PUBLIC_`.

### Mise en place sur le serveur

1. Appliquer la migration `20261220110000_rappels_sms.sql`, puis redéployer l'appli.
2. Créer le compte SMS OVH, acheter un premier pack de crédits, créer les clés d'API ; demander l'expéditeur `TEAMLINK` (validation par OVH).
3. Un service systemd `oneshot` qui lance `node scripts/envoyer-rappels.mjs` dans le dossier de l'appli, sous son utilisateur, avec les fichiers d'environnement ; et un minuteur toutes les minutes.
4. Laisser d'abord `SMS_MODE=journal` et lire les journaux, puis passer à `envoi`.
5. Test réel : saisir son numéro dans « Mon profil », créer une tâche urgente qui commence dans moins de 24 h et se l'assigner : le SMS part à la minute suivante.

### Invitations par SMS (l'application elle-même envoie des SMS)

Dans **Équipe → Inviter une personne → Par SMS**, l'admin saisit le numéro, le nom et les accès :

- le compte est créé **sans adresse email réelle** : Supabase en exige une, l'appli fabrique une adresse technique `tel-<aléatoire>@comptes.teamlink.invalid` (elle ne contient **pas** le numéro, car le profil est lisible par les collègues ; le domaine `.invalid` ne reçoit jamais de mail). Elle n'est affichée nulle part ;
- un SMS (2 SMS concaténés) part avec un lien valable 24 h : « TEAMLINK : Bonjour Lina, votre acces est pret. Choisissez votre mot de passe (lien valable 24 h) : https://teamlink.gleamly.fr/auth/confirmer?… » ;
- la personne se connecte ensuite avec **son numéro de portable** et son mot de passe (même champ que l'email sur la page de connexion) ;
- mot de passe oublié : l'admin clique « Lien par SMS » sur sa fiche dans Équipe (pas de demande publique par SMS, pour éviter qu'un inconnu fasse envoyer des SMS payants).

Ces SMS partent depuis l'**application** (actions serveur), pas depuis le script des rappels : le service systemd de l'appli doit donc lire **le même fichier d'environnement SMS** (`EnvironmentFile=/etc/teamlink/sms.env` dans l'unité de l'appli, en plus de son fichier habituel), puis redémarrer l'appli. Sans `SMS_MODE=envoi`, le compte est créé et le SMS est seulement écrit dans les journaux de l'appli (`journalctl`), avec le lien : l'admin voit « SMS simulé ».

---

## 8. Serveur partagé : protéger la clé secrète

D'autres personnes ont accès au VPS. Avec Supabase Cloud, les données ne sont pas stockées sur le VPS, mais le fichier d'environnement de l'application contient `SUPABASE_SECRET_KEY`, qui **ignore toutes les règles RLS** : quiconque la lit peut lire et modifier toutes les données. Donc :

- faire tourner l'application sous un **utilisateur système dédié**, propriétaire du dossier de l'application ;
- fichier d'environnement en `chmod 600`, lisible par ce seul utilisateur, jamais dans le dépôt ;
- les autres comptes du VPS ne doivent avoir ni `sudo`, ni appartenance au groupe `docker` (équivalent à `root`) ; un compte `root` peut tout lire, aucune règle de fichier ne l'en empêche ;
- accès GitHub par **clé de déploiement SSH en lecture seule**, propre à ce dépôt ;
- ne jamais coller de clé dans une conversation : écrire les valeurs directement dans le fichier sur le serveur ;
- en cas de doute sur une fuite : régénérer la clé secrète dans Supabase (*Project Settings* → *API Keys*) puis redémarrer l'application.

---

## 9. Vérifications après le déploiement

1. `https://<domaine>/` renvoie vers `/connexion`, qui s'affiche.
2. L'admin se connecte, ouvre **Équipe**, invite une adresse de test : l'email arrive, le lien ouvre la page de choix du mot de passe sur le **bon domaine**.
3. La personne invitée (employée d'un seul onglet) ne voit que cet onglet ; `/onglet/<autre-onglet>` affiche « Page introuvable ».
4. Une tâche créée dans un navigateur apparaît sans recharger dans un autre (temps réel).
5. Dans les outils du navigateur, aucune requête ni aucun fichier JavaScript ne contient la clé secrète (`sb_secret_…`).
6. Un compte désactivé dans **Équipe** ne peut plus se connecter.
7. Invitation **par SMS** vers son propre portable : le SMS arrive, le lien ouvre « Bienvenue, … » sur le bon domaine ; après le choix du mot de passe, la connexion avec le numéro fonctionne.

---

## 10. Décisions qui restent à prendre (hors du code)

- ~~Supabase Cloud ou auto-hébergé~~ : **Supabase Cloud** (choisi). Attention : l'offre gratuite met le projet en pause après une semaine sans aucune activité.
- Nom de domaine et certificat HTTPS.
- Fournisseur SMTP.
- Sauvegardes de la base : l'offre gratuite n'en fournit pas de téléchargeables ; prévoir `npx supabase db dump --data-only -f sauvegarde.sql` à intervalle régulier, stocké hors du VPS partagé.
- Éventuellement : intégration continue (lint, typecheck, tests, build à chaque push) et supervision.
