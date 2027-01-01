# HYPHEN by RAYN STUDIO

**HYPHEN** est l'agenda connecté des sociétés de la famille, conçu par RAYN STUDIO. **Un onglet par activité**, qui peut contenir des **sous-onglets**. V1 :

- **Rack** ;
- **Transport**, avec trois sous-onglets : **Poids lourd**, **Poids léger** et **TP** ;
- **Commercial**.

Un nouvel onglet ou sous-onglet s'ajoute avec **une seule ligne en base**.

> Héberger l'application sur un serveur : voir **[PASSATION.md](PASSATION.md)** (architecture, variables, base de données, réglages d'authentification, vérifications).

- **Accueil** : tâches urgentes, tâches manquées et tâches des 7 prochains jours, avec un changement de statut en un clic.
- **Calendrier** par onglet : vues Jour, Semaine, Mois et Liste, glisser-déposer, création d'une tâche en sélectionnant un créneau.
- **Transport** affiche ensemble ses sous-onglets, avec un filtre **Tout / Poids lourd / Poids léger / TP** ; chaque tâche indique sa catégorie.
- **Tâches** : titre, début, fin, statut, badge **URGENT**, personne assignée, plus des **cases propres à chaque onglet** (les adresses ont un lien itinéraire) :

  | Onglet | Cases à remplir |
  | --- | --- |
  | Rack | véhicule, client, adresse, chef d'équipe, observations |
  | Transport · Poids léger | véhicule, nom du chauffeur, code tournée, responsable de site, observations |
  | Transport · Poids lourd | véhicule (immatriculation), client, adresse, adresse de chargement, adresse de livraison, observations |
  | Transport · TP | comme Poids lourd, plus le nom du chauffeur |
  | Commercial | client, lieu, nom du commercial, observations |

  La date se choisit dans un **calendrier qui défile** et l'heure dans deux colonnes qui défilent (minutes de 5 en 5) : rien à taper.

  La couleur indique l'origine :
  - ◆ violet : créée par l'encadrement ;
  - ◆ ambre : créée par un employé.
- **Une tâche sur plusieurs jours et plusieurs secteurs** : à la création, « Aussi dans d'autres secteurs » et « Ajouter un autre jour » créent d'un coup une occurrence par jour et par secteur (par exemple 2 jours × Rack + Poids lourd = 4 occurrences), liées entre elles (icône 🔗). Chaque occurrence a son propre statut et sa propre personne assignée ; la fiche liste les autres occurrences, et la suppression propose de tout supprimer.
- **Rappels** des tâches urgentes : 24 h puis 1 h avant le début, à la personne assignée (sinon aux responsables de l'onglet). D'abord par **notification** (gratuite : bouton « Activer les notifications » dans « Mon profil »), et par **SMS** seulement en secours. Chacun saisit son portable dans « Mon profil » et peut couper les SMS ; l'admin peut saisir les numéros dans Équipe. Envoi par OVHcloud SMS (voir PASSATION.md).
- **Équipe** : un **responsable** voit les personnes de ses onglets et peut en **ajouter** (par email, toujours comme employé, seulement dans ses onglets). L'**admin** peut tout y faire : inviter par email, changer un rôle en un clic (y compris sur **tout Transport** d'un coup), retirer un accès, désactiver ou réactiver un compte.
- Interface en français, heures de **Paris** (même sur un téléphone réglé sur un autre fuseau), installable sur l'écran d'accueil du téléphone : une bannière montre comment faire sur iPhone et iPad (Safari ne le propose jamais de lui-même) et donne un bouton « Installer » sur Android ; les emails d'invitation et de mot de passe le rappellent.

Technique : Next.js 16 (App Router) + TypeScript, Supabase (Postgres, Auth, RLS), FullCalendar, Tailwind CSS. Le tout tient dans l'offre gratuite de Supabase.

---

## Sommaire

1. [Qui peut faire quoi](#1-qui-peut-faire-quoi)
2. [Lancer en local](#2-lancer-en-local)
3. [Lancer les tests](#3-lancer-les-tests)
4. [Créer le premier admin](#4-créer-le-premier-admin)
5. [Ajouter un onglet ou un sous-onglet](#5-ajouter-un-onglet-ou-un-sous-onglet)
6. [Mettre en ligne](#6-mettre-en-ligne)
7. [Architecture et sécurité](#7-architecture-et-sécurité)

---

## 1. Qui peut faire quoi

Les rôles se donnent **onglet par onglet** : une personne peut être responsable du Transport et employée du Rack.

**Sous-onglets.** Une tâche appartient toujours à un onglet « final » (Rack, Poids lourd, Poids léger, TP ou Commercial), jamais directement à Transport. Les rôles aussi se donnent sur un onglet final : on peut être employé de Poids lourd sans rien voir de Poids léger ni de TP. Dans l'espace Équipe, le sélecteur « Transport » donne **le même rôle sur tous ses sous-onglets en un clic** ; la flèche à côté permet de régler chaque sous-onglet séparément. Dans le tableau ci-dessous, « son onglet » veut donc dire : les sous-onglets où la personne a ce rôle.

|                            | Admin                    | Responsable de l'onglet                 | Employé de l'onglet                                                                 |
| -------------------------- | ------------------------ | --------------------------------------- | ----------------------------------------------------------------------------------- |
| Voir les tâches            | tout, dans tous les onglets | toutes les tâches de son onglet      | seulement celles **qui lui sont assignées** ou **qu'il a créées**                     |
| Créer une tâche            | partout, pour un membre de l'onglet, un autre admin ou un responsable d'un autre onglet (qui est alors ajouté à l'onglet comme employé, pour pouvoir voir sa tâche) | dans son onglet, pour un membre de l'onglet | dans son onglet, pour **lui-même** (ou sans personne assignée)                  |
| Modifier une tâche         | tout                     | toutes les tâches de son onglet         | entièrement : ses propres tâches. Seulement le **statut** : les tâches qu'on lui a assignées |
| Supprimer une tâche        | partout                  | dans son onglet                         | jamais (il la passe en « annulée »)                                                  |
| Espace **Équipe**          | ✅                        | voir ses onglets et y ajouter un employé |                                     | ❌                                                                                    |
| Changer un rôle / un accès | ✅                        | ❌                                       | ❌ (ni le sien, ni celui des autres)                                                  |

Autres règles :

- Une tâche est **manquée** quand son début est passé et qu'elle est encore « à faire ».
- L'**origine** (encadrement ou employé) est fixée à la création et ne change plus.
- Le premier admin se crée **uniquement par script** (voir la section 4). Les comptes ne sont jamais supprimés : on les **désactive**, et un compte désactivé ne peut plus se connecter ni rien lire.

Ces règles ne sont pas de simples boutons cachés : elles sont appliquées **par la base de données elle-même** (voir la section 7).

---

## 2. Lancer en local

### Prérequis

- **Node.js 20.9 ou plus récent**.
- **Docker** (Docker Desktop sur Mac ou Windows), installé et **démarré** : Supabase tourne en local dans des conteneurs.
- Le reste (la ligne de commande Supabase comprise) s'installe avec le projet.

### Étapes

Installer les dépendances :

```bash
npm install
```

Démarrer Supabase en local. La première fois, le téléchargement prend plusieurs minutes. La base est alors créée avec les migrations et les données de démonstration.

```bash
npx supabase start
```

Copier le modèle de configuration :

```bash
cp .env.example .env.local
```

Afficher les clés locales :

```bash
npx supabase status -o env
```

Recopier dans `.env.local` :

- `PUBLISHABLE_KEY` → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ;
- `SECRET_KEY` → `SUPABASE_SECRET_KEY`.

Les autres valeurs par défaut conviennent en local.

Lancer l'application :

```bash
npm run dev
```

Ouvrir **http://localhost:3000**.

### Comptes de démonstration

Tous les comptes ont le mot de passe **`Agenda2026!`**.

| Email                 | Rôle                        |
| --------------------- | --------------------------- |
| `patron@agenda.test`  | Admin                       |
| `sophie@agenda.test`  | Responsable Transport (Poids lourd et Poids léger) |
| `lucas@agenda.test`   | Employé Transport · Poids lourd |
| `nadia@agenda.test`   | Employée Transport · Poids léger |
| `thomas@agenda.test`  | Employé Rack                |

TP (dans Transport) et Commercial n'ont encore personne : leurs tâches de démonstration sont visibles par l'admin seulement.

Une quinzaine de tâches sont réparties autour d'aujourd'hui : urgentes, manquées, terminées, créées par un employé ou par l'encadrement.

### Outils utiles en local

- **Emails** (invitations, mot de passe oublié) : aucun email ne part vraiment. Ils arrivent tous dans Mailpit : **http://127.0.0.1:54324**
- **Supabase Studio** (tables, utilisateurs) : **http://127.0.0.1:54323**

Remettre la base à zéro (migrations + données de démo) :

```bash
npm run db:reset
```

Arrêter Supabase :

```bash
npm run db:stop
```

---

## 3. Lancer les tests

Supabase doit être démarré pour les tests de la base.

**Tests des règles d'accès (RLS)** : 385 tests pgTAP, exécutés dans Postgres avec les vrais comptes et les vraies règles.

```bash
npm run db:test
```

Ils vérifient notamment :

- un employé Transport ne voit **rien** des autres onglets (tâches, onglet, collègues) ;
- un employé Poids lourd ne voit **rien** de Poids léger ;
- un employé ne voit **pas** les tâches d'un autre employé ;
- un responsable voit **tout son onglet**, mais **rien** de l'autre ;
- aucune tâche et aucun accès ne peuvent être mis directement sur Transport, même par l'admin ;
- **seul l'admin** accède aux fonctions admin : gérer les accès, voir toute l'équipe ;
- un responsable peut **ajouter un employé dans ses onglets**, mais ni nommer un responsable, ni changer ou retirer un accès, ni toucher à un autre onglet ;
- un employé ne peut **ni changer son rôle, ni s'ajouter à un onglet**, ni se déclarer admin ;
- un employé ne modifie que le statut d'une tâche qu'on lui a assignée, et ne supprime rien ;
- « créée par » et l'origine ne peuvent pas être falsifiées ;
- **deux entreprises ne se mélangent jamais** : ni lecture, ni écriture, ni lien de l'une vers l'autre, même pour un admin ;
- un compte désactivé ou un visiteur non connecté ne voit rien ;
- une tâche sur plusieurs secteurs est créée en entier ou pas du tout (un secteur interdit annule tout), et le lien entre occurrences ne peut pas être modifié.

**Tests de l'application** : 193 tests Vitest.

```bash
npm test
```

Ils vérifient que :

- chaque action de l'espace Équipe est refusée à un non-admin, avant tout appel à la clé secrète (sauf l'ajout d'un employé par un responsable, dans ses onglets) ;
- la clé secrète n'apparaît que dans un seul fichier, réservé au serveur ;
- aucun composant du navigateur n'importe ce fichier.

**Qualité du code** : les trois commandes suivantes doivent passer sans erreur.

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
npm run build
```

---

## 4. Créer le premier admin

Personne ne peut devenir admin depuis l'application. Le premier admin se crée **une seule fois**, depuis votre ordinateur, avec un script qui utilise la clé secrète.

> En local, c'est inutile : `patron@agenda.test` est déjà admin.

1. Dans `.env.local`, mettre les valeurs du projet **en ligne** : `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` (Supabase → *Project Settings* → *API Keys*) et `NEXT_PUBLIC_SITE_URL` (l'adresse publique de l'application).
2. Lancer le script, au choix :

   - **par invitation** : la personne reçoit un email et choisit son mot de passe.

     ```bash
     npm run creer-admin -- patron@entreprise.fr "Prénom Nom"
     ```

   - **directement avec un mot de passe** : pratique si les emails ne partent pas encore.

     ```bash
     npm run creer-admin -- patron@entreprise.fr "Prénom Nom" --mot-de-passe "UnMotDePasseSolide"
     ```

   Si le compte existe déjà, il est simplement promu admin.
3. L'admin se connecte et ouvre **Équipe** pour inviter les autres personnes et choisir leur rôle dans chaque onglet.
4. Remettre ensuite les valeurs locales dans `.env.local`, pour ne pas garder la clé secrète de production sur l'ordinateur.

---

## 5. Ajouter un onglet ou un sous-onglet

Exemple : ajouter une activité « Location », puis un sous-onglet « Frigorifique » dans Transport.

1. Créer une nouvelle migration :

   ```bash
   npx supabase migration new onglet_location
   ```

2. Dans le fichier créé (`supabase/migrations/<date>_onglet_location.sql`), écrire **une seule ligne**.

   Un **onglet** (dans la barre de navigation) :

   ```sql
   insert into public.onglets (slug, nom, ordre) values ('location', 'Location', 5);
   ```

   Un **sous-onglet** de Transport :

   ```sql
   insert into public.onglets (slug, nom, ordre, parent_id)
   values ('frigo', 'Frigorifique', 4, (select id from public.onglets where slug = 'transport'));
   ```

   - `slug` : l'adresse (`/onglet/location`), en minuscules, chiffres et tirets uniquement ;
   - `nom` : le nom affiché ;
   - `ordre` : la position (dans la barre d'onglets, ou parmi les sous-onglets) ;
   - `parent_id` : l'onglet qui contient le sous-onglet. Un seul niveau : pas de sous-onglet dans un sous-onglet.

3. Appliquer la migration en local, sans effacer les données :

   ```bash
   npx supabase migration up
   ```

   Puis en production, une fois le projet lié (voir la section 6) :

   ```bash
   npx supabase db push
   ```

4. Dans **Équipe**, donner un rôle aux personnes concernées. Un nouveau sous-onglet n'est visible que de l'admin tant que personne n'y a de rôle.

Par défaut, un nouvel onglet propose les cases véhicule, client, adresse et observations. Pour lui donner les siennes, ajouter une ligne dans la même migration, par exemple :

   ```sql
   update public.onglets set champs = '{vehicule,client,observations}' where slug = 'location';
   ```

   Cases disponibles : `vehicule` (ou `immatriculation`, même case présentée comme une plaque), `client`, `adresse`, `chauffeur`, `code_tournee`, `chef_equipe`, `adresse_chargement`, `adresse_livraison`, `lieu`, `commercial`, `responsable_site`, `observations`. Garder `observations` partout.

Rien d'autre à faire : l'onglet apparaît avec sa propre couleur, son calendrier, sa colonne dans l'espace Équipe et sa place sur l'accueil. Un sous-onglet apparaît dans le filtre de son onglet et dans le détail de sa colonne Équipe. Les règles d'accès s'appliquent automatiquement.

**Découper un onglet qui contient déjà des tâches** (par exemple donner des sous-onglets à Rack) : son **premier** sous-onglet reprend automatiquement toutes ses tâches et tous ses accès, avec les mêmes rôles. On ajoute ensuite les autres sous-onglets, puis on règle les rôles dans Équipe.

---

## Plusieurs entreprises

Une installation peut servir plusieurs entreprises, chacune avec son admin, ses comptes et ses onglets. Aucune ne voit que les autres existent. Tout se gère sur le serveur, jamais depuis l'application :

```bash
npm run entreprises -- liste
```

```bash
npm run entreprises -- creer "Dupont SARL" --sections-de "HYPHEN"
```

```bash
npm run creer-admin -- patron@dupont.fr "Prénom Nom" --entreprise "Dupont SARL"
```

Couper une entreprise (ses comptes ne voient plus rien, ses données restent), puis la rétablir :

```bash
npm run entreprises -- couper "Dupont SARL"
```

```bash
npm run entreprises -- retablir "Dupont SARL"
```

- Une adresse email appartient à une seule entreprise, et un compte n'en change jamais.
- Dès qu'il y a plusieurs entreprises, ajouter un onglet demande de préciser `entreprise_id`.
- **Trois verrous dans la base** : une règle RLS restrictive « entreprise : cloison » sur chaque table, des liens entre tables qui portent l'entreprise des deux côtés, et rien par défaut pour un compte non rattaché.
- **Nouvelle table** : elle doit avoir sa règle « entreprise : cloison » (`as restrictive`). Le test `09_entreprises` échoue si on l'oublie.
- **Clé secrète** : elle passe au-dessus des cloisons. Avant de l'utiliser sur un compte, vérifier avec la session de l'admin que ce compte est dans son entreprise (`estDansMonEntreprise`).

---

## 6. Mettre en ligne

### a) Créer le projet Supabase

1. Créer un projet sur [supabase.com](https://supabase.com) (offre gratuite), de préférence dans une région européenne (Paris ou Francfort).
2. Envoyer le schéma : tables, règles RLS, onglets. Les données de démonstration ne sont **pas** envoyées. Se connecter :

   ```bash
   npx supabase login
   ```

   Lier le projet (le `project-ref` figure dans l'adresse du tableau de bord Supabase) :

   ```bash
   npx supabase link --project-ref VOTRE_PROJECT_REF
   ```

   Envoyer les migrations :

   ```bash
   npx supabase db push
   ```

### b) Régler l'authentification (tableau de bord Supabase → *Authentication*)

Le fichier `supabase/config.jsonc` règle tout cela en local. **En ligne, il faut le refaire à la main** :

1. **Désactiver les inscriptions libres** (*Sign In / Providers* → *Allow new users to sign up* : **off**). Seules les personnes invitées peuvent entrer. Même si quelqu'un réussissait à créer un compte, la RLS ne lui donnerait accès à rien.
2. **URL Configuration** :
   - *Site URL* = l'adresse de l'application, par exemple `https://hyphen.mon-entreprise.fr` ;
   - *Redirect URLs* = la même adresse suivie de `/**`.
3. **Durée des liens** : dans *Email*, régler *Email OTP Expiration* sur `86400` (24 h), pour que les invitations restent valables une journée.
4. **Modèles d'email** (*Emails* → *Templates*) : recopier les modèles en français de ce dépôt.
   - *Invite user* : sujet « Vous êtes invité·e sur HYPHEN », contenu de `supabase/templates/invitation.html` ;
   - *Reset password* : sujet « HYPHEN : réinitialisation de votre mot de passe », contenu de `supabase/templates/mot-de-passe.html`.
5. **Envoi des emails (SMTP)** : *indispensable avant d'inviter l'équipe*.

   Le service d'envoi fourni par défaut par Supabase sert aux essais :

   - il n'envoie qu'aux adresses des membres du projet Supabase ;
   - il ne permet que quelques emails par heure.

   Configurer un vrai service dans *Emails* → *SMTP Settings*, par exemple :

   | Service    | Hôte                    | Port | Identifiant              | Mot de passe     |
   | ---------- | ----------------------- | ---- | ------------------------ | ---------------- |
   | **Resend** | `smtp.resend.com`       | 465  | `resend`                 | une clé API Resend |
   | **Brevo**  | `smtp-relay.brevo.com`  | 587  | l'identifiant SMTP Brevo | une clé SMTP Brevo |

   Les deux ont une offre gratuite suffisante pour une équipe : à vérifier sur leur site. Il faut y **valider votre nom de domaine**, puis mettre comme expéditeur une adresse de ce domaine, par exemple `teamlink@mon-entreprise.fr`.

### c) Héberger l'application Next.js

N'importe quel hébergeur Node.js convient : Vercel, Netlify, Render, ou un petit serveur avec `npm run build` puis `npm start`.

> L'offre gratuite « Hobby » de Vercel est réservée à un usage non commercial. Pour une entreprise, prévoir l'offre payante ou un autre hébergeur.

Variables d'environnement à déclarer chez l'hébergeur :

| Variable                               | Valeur                                                      |
| -------------------------------------- | ----------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `https://VOTRE_PROJECT_REF.supabase.co`                     |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | la clé « publishable » (`sb_publishable_…`)                 |
| `SUPABASE_SECRET_KEY`                  | la clé « secret » (`sb_secret_…`) — **variable serveur, jamais préfixée `NEXT_PUBLIC_`** |
| `NEXT_PUBLIC_SITE_URL`                 | l'adresse publique, par exemple `https://hyphen.mon-entreprise.fr` |

Ensuite :

1. Créer le premier admin (section 4).
2. Inviter l'équipe depuis **Équipe**.

### d) Points d'attention de l'offre gratuite Supabase

- Un projet **sans aucune activité pendant une semaine est mis en pause**. Il se relance en un clic depuis le tableau de bord. Avec un usage quotidien, cela n'arrive pas.
- Il n'y a **pas de sauvegarde téléchargeable**. Faire de temps en temps une copie des données :

  ```bash
  npx supabase db dump --data-only -f sauvegarde.sql
  ```

### Installer l'application sur un téléphone

- **iPhone** : ouvrir l'adresse dans Safari, toucher « ••• » en bas à droite (ou le bouton *Partager* sur les anciens iPhone), puis *Partager* → *Sur l'écran d'accueil* → *Ajouter*.
- **Android** : ouvrir l'adresse dans Chrome, puis menu ⋮ → *Installer l'application* (ou *Ajouter à l'écran d'accueil*).

HYPHEN s'ouvre alors en plein écran, comme une application.

Dans l'appli, une bannière en haut de page guide les employés (`components/coquille/BanniereInstallation.tsx`, règles dans `lib/domaine/installation.ts`) :

- iPhone et iPad, dans Safari : les étapes ci-dessus ;
- Android, dans Chrome : un bouton « Installer » (quand Chrome propose l'installation) ;
- rien sur ordinateur, ni dans l'appli déjà installée ; « Plus tard » la cache 7 jours sur cet appareil.

---

## 7. Architecture et sécurité

### Où se trouve quoi

```
supabase/
  migrations/                 le schéma, versionné (une migration = un fichier daté)
    …_schema.sql                 tables : onglets, profils, acces_onglets, taches
    …_fonctions_et_declencheurs.sql   fonctions d'aide (prive.*) et déclencheurs de contrôle
    …_regles_rls.sql             TOUTES les règles d'accès
    …_onglets_initiaux.sql       les premiers onglets
    …_sous_onglets.sql           les sous-onglets : Poids lourd et Poids léger dans Transport
    …_secteur_commercial.sql     l'onglet Commercial et ses cases (lieu, nom du commercial)
    …_taches_liees.sql           une tâche sur plusieurs jours / secteurs (groupe_id)
    …_tp_dans_transport.sql      TP, d'abord onglet à part, devient un sous-onglet de Transport
    …_comptes_telephone.sql      (annulée par …_retrait_comptes_telephone.sql : plus d'invitation ni de connexion par SMS)
  tests/                      les 385 tests pgTAP des règles d'accès
  seed.sql                    les données de démonstration (local uniquement)
  templates/                  les emails en français
scripts/creer-admin.mjs       création du premier admin
scripts/entreprises.mjs       créer, couper ou rétablir une entreprise (serveur seulement)
scripts/generer-icones.mjs    icônes de l'appli, à partir du logo (components/marque/marque-hyphen.mjs)
src/
  proxy.ts                    renvoie vers /connexion quand on n'est pas connecté
  app/                        les pages : accueil, onglet/[slug], admin, profil, connexion…
  components/                 l'interface : calendrier, tâches, accueil, admin, décor
  components/marque/          logo de l'appli, crédit « designed by RAYN STUDIO » (RaynStudio) et logo vivant (LogoVivant)
  lib/supabase/
    navigateur.ts, serveur.ts    clients avec la session de la personne (soumis à la RLS)
    admin.ts                     client à clé secrète — serveur uniquement
  lib/admin/                  espace Équipe : garde, actions serveur, validation
  lib/domaine/                règles métier, requêtes, dates (Europe/Paris)
```

### Les principes de sécurité

1. **La base décide, pas l'interface.**
   - Chaque table est protégée par la RLS (*Row Level Security*). Un visiteur non connecté n'a aucun droit.
   - Une personne connectée n'a que ce que les règles de `…_regles_rls.sql` lui donnent, **même si elle appelle l'API Supabase directement**, sans passer par l'application.
   - Les boutons masqués dans l'interface ne sont qu'un confort.
2. **Les déclencheurs verrouillent ce que la RLS ne peut pas exprimer seule** :
   - « créée par » et l'origine sont imposés par la base ;
   - un employé ne peut changer que le statut d'une tâche créée par un autre ;
   - la personne assignée doit être membre de l'onglet ;
   - tâches et accès vont toujours dans un onglet final, jamais directement dans Transport.
3. **Droits colonne par colonne** : sur son profil, chacun ne peut modifier que son nom. `est_admin` et `actif` ne sont modifiables par aucun appel venant du navigateur.
4. **La clé secrète ne quitte jamais le serveur.**
   - Elle n'est utilisée que dans `src/lib/supabase/admin.ts`. Ce fichier commence par `import "server-only"` : la compilation échoue s'il est importé par un composant du navigateur.
   - Un test vérifie aussi que la clé n'est lue nulle part ailleurs.
   - Elle ne sert qu'à deux choses : envoyer une invitation, et bloquer ou débloquer la connexion d'un compte désactivé.
5. **Espace Équipe : double contrôle.**
   - Chaque action serveur commence par `exigerAdmin()`, qui relit le profil de la personne avec **sa propre session**. Deux exceptions, ouvertes aux responsables dans leurs onglets : ajouter un employé et renvoyer une invitation (`exigerGestionEquipe()`).
   - Les changements d'accès sont ensuite écrits avec cette même session : la RLS revérifie donc les droits (admin, ou ajout d'un employé par un responsable chez lui).
6. **Compte désactivé** : la RLS ne lui montre plus rien, et Supabase Auth bloque sa connexion.
