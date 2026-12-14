# Hesias Helpdesk

Outil de support : des tickets d'incident, des techniciens, et des réponses en direct.
Projet individuel (Node.js, Express 5, EJS, Prisma 7, SQLite, Zod, Socket.IO), en TypeScript.

## Prérequis

- Node.js 24 ou plus

## Installation

```bash
git clone <adresse-du-depot>
cd hesias-helpdesk

# 1. Créer le fichier de configuration AVANT l'installation (le postinstall de Prisma en a besoin)
cp .env.example .env
# puis éditer .env et remplacer JWT_SECRET par une valeur aléatoire d'au moins 32 caractères :
# node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 2. Installer les dépendances
npm install

# 3. Créer la base et appliquer les migrations
npx prisma migrate deploy

# 4. Remplir la base avec les données de démonstration
npm run db:seed

# 5. Lancer le serveur
npm run dev
```

L'application est disponible sur http://localhost:3000.

Gardez `NODE_ENV=development` pour la démo : en `production`, le cookie de connexion n'est envoyé qu'en HTTPS.

## Comptes de démonstration

Mot de passe commun : `Demo1234!`

| Email → Rôle
|--------------------------
| admin@hesias.fr → ADMIN
| tech@hesias.fr → TECH
| tech2@hesias.fr → TECH
| alice@hesias.fr → USER
| bob@hesias.fr → USER

Attention : `npm run db:seed` **efface toutes les données** (comptes, tickets, commentaires) avant de recréer celles de démonstration.

## Commandes utiles

| Commande             | Rôle                                                  |
| -------------------- | ----------------------------------------------------- |
| `npm run dev`        | lance le serveur (redémarre à chaque modification)    |
| `npm run typecheck`  | vérifie les types TypeScript (`tsc --noEmit`)         |
| `npm test`           | lance les tests automatiques (base `test.db` séparée) |
| `npm run db:migrate` | crée une migration après modification du schéma       |
| `npm run db:seed`    | réinitialise la base avec les données de démo         |

## Fonctionnement

- **Pages** (EJS) : `/login`, `/register`, `/tickets`, `/tickets/new`, `/tickets/:id`, `/admin/users` (admin).
- **API JSON** : `POST /api/auth/login`, puis `GET/POST /api/tickets`, `GET/PATCH /api/tickets/:id`, `POST /api/tickets/:id/comments`. Le JWT est accepté dans le cookie ou dans l'en-tête `Authorization: Bearer <token>`.
- **Temps réel** (Socket.IO) : statut, commentaires et nouveaux tickets apparaissent sans recharger la page.

## Architecture

```
src/
  routes/        pages et API (valident l'entrée, appellent un service)
  services/      toute la logique métier (droits, cycle de vie)
  middlewares/   authentification, rôles, rate-limit, erreurs
  schemas/       validation Zod
  lib/           JWT, erreurs HTTP, règles du cycle de vie, temps réel
  sockets/       authentification et salles Socket.IO
  views/         templates EJS
prisma/          schéma, migrations, seed
tests/           tests automatiques
```

Les règles métier sont écrites une seule fois dans `services/` et `lib/`, et partagées par les pages, l'API et le temps réel.

## Sécurité

- Mots de passe hachés (bcrypt), jamais renvoyés ni journalisés.
- JWT dans un cookie `httpOnly` et `sameSite=lax`, vérifié à chaque requête et à chaque connexion de socket. Le compte est relu en base : suppression ou changement de rôle immédiats.
- Validation Zod de toutes les entrées.
- Rate-limit sur la connexion et l'inscription.
- Secrets dans `.env` (non versionné).

## Choix et limites

- Un utilisateur ne voit que ses tickets : le ticket d'un autre renvoie 404 (et non 403) pour ne pas révéler son existence.
- Le rate-limit est stocké en mémoire (suffisant pour un seul serveur).
- Le JWT n'est pas révocable avant son expiration, mais le compte est relu à chaque requête.
