# Déploiement

Proteus est un site statique hébergé sur Cloudflare Pages, projet `proteus`, configuré dans `wrangler.jsonc` (`pages_build_output_dir: "./dist"`).

Les en-têtes de sécurité viennent de `public/_headers`, copié dans `dist` au build. Il n'y a pas de `404.html` : Pages traite donc le site comme une application d'une seule page et renvoie `index.html` pour toute adresse inconnue. Les tests de bout en bout (`npm run e2e`) servent le build avec `wrangler pages dev dist` et vérifient ces deux points.

## Création du projet

Une seule fois :

```sh
npx wrangler login
npx wrangler pages project create proteus --production-branch main
```

## Déploiement manuel

```sh
npm run deploy     # build, puis wrangler pages deploy dist
```

## Déploiement automatique

Pour un déploiement à chaque push sur `main` et une URL de prévisualisation par pull request, relier le dépôt GitHub au projet dans le tableau de bord Cloudflare (Workers et Pages, projet `proteus`, Paramètres, Builds) :

- commande de build : `npm run build` ;
- dossier de sortie : `dist` ;
- variable d'environnement : `NODE_VERSION=24`.

## Domaine proteus.gaetan-moreau.fr

Le DNS de `gaetan-moreau.fr` est chez Vercel. Un domaine personnalisé sur un Worker exigerait une zone Cloudflare ; Pages accepte un sous-domaine externe par simple CNAME :

1. Dans le projet Pages `proteus`, Domaines personnalisés : ajouter `proteus.gaetan-moreau.fr`. À faire avant l'étape suivante, sinon Cloudflare ne reconnaît pas le domaine et répond en erreur.
2. Chez Vercel, dans le DNS de `gaetan-moreau.fr` : enregistrement `CNAME`, nom `proteus`, valeur `proteus.pages.dev`.
3. Attendre que Cloudflare valide le domaine et émette le certificat, puis vérifier :

```sh
curl -I https://proteus.gaetan-moreau.fr
```

La réponse doit contenir `content-security-policy`, `cross-origin-opener-policy: same-origin` et `cross-origin-embedder-policy: require-corp`. Dans la console du navigateur, `crossOriginIsolated` doit valoir `true`.
