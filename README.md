# SecureBzh Mobile (iOS)

Application mobile de surveillance de sites pour **SecureBzh**, construite avec
**Expo (React Native + TypeScript)**. Démarre directement sur l'écran de
connexion ; testable sur Windows via **Expo Go**, compilable sur macOS via
**Xcode / EAS**.

## Fonctionnalités

- Connexion et inscription par **email / mot de passe** (mêmes comptes que le site).
- Connexion **Google** et **Apple** (réutilise le flux OAuth web via navigateur in-app).
- **Tableau de bord** : liste des sites avec statut (en ligne / hors ligne),
  disponibilité, temps de réponse ; rafraîchissement auto (30 s) + pull-to-refresh.
- **Ajout / suppression** de sites (appui long pour supprimer).
- **Notifications push mobiles** (en complément des emails) : site hors ligne,
  retour en ligne, SSL ou domaine bientôt expiré.
- Bouton **« Tester une notification »** (notification locale) pour valider
  l'affichage dans Expo Go.

## Architecture technique

| Élément        | Choix |
|----------------|-------|
| Framework      | Expo SDK 54 (React Native 0.81) |
| Langage        | TypeScript |
| Navigation     | React Navigation (native-stack) |
| État global    | React Context (`context/AuthContext.tsx`) |
| Réseau         | `fetch` natif (`services/api.ts`) |
| Notifications  | `expo-notifications` (`services/notifications.ts`) |
| Stockage sûr   | `expo-secure-store` (session + CSRF) |

### Authentification (important)

Le backend PHP authentifie par **session cookie** (`sbz_session`) et protège les
écritures par **token CSRF**. L'app ne fait donc PAS d'auth par token Bearer :

1. `POST /api/auth-email.php` (`action=login`) renvoie `session`, `csrf` et `user`.
2. L'app stocke `session` et `csrf` dans SecureStore.
3. Chaque requête renvoie l'en-tête `Cookie: sbz_session=…` (+ `_csrf` pour les
   écritures, + `Origin` pour passer `validate_api_origin()`).
4. Au démarrage, `GET /api/me.php` valide la session et rafraîchit le CSRF.

### Connexion Google / Apple

L'app n'embarque pas de SDK natif : elle ouvre le **flux OAuth web existant**
(`/auth/google.php`, `/auth/apple.php`) dans un navigateur in-app
(`expo-web-browser`), en passant son URL de retour (`securebzh://auth`, ou
`exp://…` dans Expo Go) via le paramètre `?return=`. À la fin, le serveur
(`callback.php`) redirige vers cette URL avec `session` + `csrf`, que l'app
récupère et stocke. L'URL de retour est encodée dans le `state` OAuth (déjà
protégé anti-CSRF) et validée par une allowlist de schémas côté serveur.

Côté serveur, les variables `GOOGLE_CLIENT_ID/SECRET` et `APPLE_CLIENT_ID`
(déjà utilisées par le site) doivent être configurées dans `.env`. Aucune
configuration OAuth supplémentaire n'est requise dans l'app : le `redirect_uri`
envoyé aux fournisseurs reste celui du site web.

## Lancer en développement (Windows + Expo Go)

```powershell
cd "C:\Users\tonyt\Documents\projet bzh\ProtectBzhiOS"
npm install
npm start            # puis scanner le QR code avec l'app Expo Go (iPhone)
```

Par défaut l'app pointe vers `https://securebzh.fr/api` (voir `config.ts`).
Pour cibler un serveur local, modifiez `API_BASE` / `API_ORIGIN` dans
[`config.ts`](config.ts) avec l'IP de votre machine (pas `localhost`).

> ⚠️ **Notifications dans Expo Go** : depuis Expo SDK 53, Expo Go ne reçoit plus
> les **push distantes**. Dans Expo Go vous pouvez tester l'affichage avec le
> bouton « Tester une notification » (notification locale). Les **push réelles**
> fonctionnent sur un **build** de l'app (voir ci-dessous).

## Compiler sur macOS (Xcode)

```bash
npm install
npx expo prebuild --platform ios     # génère le projet natif ios/
open ios/SecureBzh.xcworkspace        # ouvrir dans Xcode, signer, Run/Archive
```

Ou via EAS Build (cloud, recommandé) : `npx eas build -p ios`.

## Activer les notifications push réelles

1. Créer/associer un projet EAS :
   ```bash
   npx eas init        # renseigne automatiquement extra.eas.projectId dans app.json
   ```
2. Configurer les credentials push iOS (clé APNs) :
   ```bash
   npx eas credentials
   ```
3. Builder l'app (`eas build -p ios`) et l'installer sur un appareil physique.
4. À la connexion, l'app récupère un **Expo push token** et l'envoie à
   `POST /api/register-push-token.php`. Le cron serveur
   (`cron/check-sites.php`) envoie alors les alertes via l'API Expo Push.

Tant que `extra.eas.projectId` est vide, l'app fonctionne normalement mais
n'enregistre pas de token distant (log : « projectId EAS manquant »).

## Côté serveur (déjà inclus dans le dépôt ProtectBzh)

Modifications backend nécessaires au fonctionnement de l'app :

- `app/push.php` — envoi via l'API Expo Push (`send_push_to_user()`).
- `public/api/me.php` — session courante + token CSRF.
- `public/api/logout.php` — déconnexion API.
- `public/api/auth-email.php` — renvoie `session` + `csrf` + `user` au login.
- `cron/check-sites.php` — envoie les push en plus des emails.
- `app/auth.php` — helpers `oauth_state_with_return()` / `oauth_extract_return()`.
- `public/auth/{google,microsoft,apple}.php` + `callback.php` — retour OAuth vers l'app mobile.
- `database/migrations/003_create_push_tokens_table.sql` — table `push_tokens`.

Pensez à **déployer ces fichiers** sur securebzh.fr et à exécuter la migration.

## Structure

```
ProtectBzhiOS/
├── App.tsx                     # Providers + navigation (gate login/dashboard)
├── config.ts                   # API_BASE, couleurs
├── app.json                    # Config Expo (SDK 56)
├── context/AuthContext.tsx     # État d'auth (user, signIn, signOut, refresh)
├── screens/
│   ├── LoginScreen.tsx         # Connexion + inscription
│   └── DashboardScreen.tsx     # Liste des sites + ajout/suppression
└── services/
    ├── api.ts                  # Client API (cookie + CSRF)
    └── notifications.ts        # Push distantes + notification locale de test
```

© 2026 SecureBzh.
