# Protée

Conversion et compression d'images (JPEG, WebP, AVIF, PNG) entièrement dans le navigateur : aucune image n'est envoyée nulle part.

## Développement local

```sh
npm ci
npx playwright install chromium
npm run dev        # serveur de développement
npm run typecheck
npm run lint
npm test           # tests unitaires et tests du traitement dans Chromium
npm run e2e        # build servi par wrangler pages dev, en-têtes de production compris
npm run preview    # même chose, pour essayer à la main
```

## Déploiement sur Cloudflare Pages

Le site est un projet Cloudflare Pages nommé `protee`, configuré dans `wrangler.jsonc` (`pages_build_output_dir: "./dist"`). Les en-têtes de sécurité viennent de `public/_headers`, copié dans `dist` au build. Il n'y a pas de `404.html` : Pages traite donc le site comme une application d'une seule page et renvoie `index.html` pour toute adresse inconnue.

Création du projet, une seule fois :

```sh
npx wrangler login
npx wrangler pages project create protee --production-branch main
```

Déploiement manuel :

```sh
npm run deploy     # build, puis wrangler pages deploy dist
```

Pour un déploiement à chaque push sur `main` et une URL de prévisualisation par pull request, relier le dépôt GitHub au projet dans le tableau de bord Cloudflare (Workers et Pages, projet `protee`, Paramètres, Builds) : commande de build `npm run build`, dossier de sortie `dist`, variable d'environnement `NODE_VERSION=24`.

### Domaine protee.gaetan-moreau.fr

Le DNS de `gaetan-moreau.fr` est chez Vercel. Pages accepte un sous-domaine externe par simple CNAME, sans zone Cloudflare :

1. Dans le projet Pages `protee`, Domaines personnalisés : ajouter `protee.gaetan-moreau.fr`. À faire avant l'étape suivante, sinon Cloudflare ne reconnaît pas le domaine et répond en erreur.
2. Chez Vercel, dans le DNS de `gaetan-moreau.fr` : enregistrement `CNAME`, nom `protee`, valeur `protee.pages.dev`.
3. Attendre que Cloudflare valide le domaine et émette le certificat, puis vérifier :

```sh
curl -I https://protee.gaetan-moreau.fr
```

La réponse doit contenir `content-security-policy`, `cross-origin-opener-policy: same-origin` et `cross-origin-embedder-policy: require-corp`. Dans la console du navigateur, `crossOriginIsolated` doit valoir `true`.
