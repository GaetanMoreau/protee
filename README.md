# Proteus

Proteus convertit et compresse des images directement dans le navigateur, sans les envoyer nulle part.

Démo : https://proteus.gaetan-moreau.fr (bientôt en ligne)

## État

En développement.

Ce qui marche aujourd'hui :

- plusieurs images à la fois, en JPEG, PNG, WebP, AVIF ou GIF (première image seulement), avec file d'attente, progression et annulation ;
- quatre formats de sortie : AVIF, WebP, JPEG (MozJPEG) et PNG optimisé (Oxipng), avec qualité réglable pour les trois premiers ;
- redimensionnement par largeur ou hauteur maximale, proportions gardées ;
- orientation des photos de téléphone respectée ;
- position GPS et autres métadonnées retirées par défaut, ou gardées sur demande (sauf en AVIF) ;
- téléchargement image par image ou de tout en zip ;
- une erreur sur une image n'arrête pas les autres ;
- comparaison avant/après, au curseur ou côte à côte, avec zoom, et réglages propres à une image.

Ce qui arrive :

- fonctionnement hors ligne ;
- affichage adapté au téléphone.

## Vie privée vérifiable

Les images sont décodées, redimensionnées et encodées sur votre ordinateur, dans le navigateur. Le site est statique : aucun serveur ne reçoit de fichier.

La politique de sécurité du contenu (CSP) le garantit aussi côté navigateur : avec `connect-src 'self'`, la page ne peut envoyer de requête qu'à son propre domaine, et `form-action 'none'` interdit tout envoi de formulaire. Une erreur dans le code ne pourrait pas expédier une image vers un autre site.

Pour le vérifier :

1. Ouvrez les outils de développement du navigateur (F12), onglet Réseau.
2. Convertissez une image.
3. Seules apparaissent des requêtes vers le domaine du site, pour ses propres fichiers : le module de traitement et l'encodeur du format choisi, téléchargés à leur première utilisation. Aucune ne contient l'image.

Les en-têtes de la page, CSP comprise, sont visibles dans le même onglet, sur la première requête.

### Métadonnées et position GPS

Par défaut, le fichier produit ne contient aucune métadonnée : le réencodage repart des pixels, donc la position GPS, la date et l'appareil disparaissent. Décocher « Retirer la position GPS et les autres métadonnées » recopie le bloc EXIF d'origine dans le fichier produit (JPEG, WebP et PNG ; l'encodeur AVIF ne l'écrit pas).

Avant le traitement, Proteus lit l'EXIF des JPEG, PNG et WebP reçus pour signaler les photos qui contiennent une position GPS. Celui des AVIF reçus n'est pas lu : leur position n'est pas signalée, mais elle est toujours retirée, puisque le réencodage repart des pixels et que leur EXIF n'est jamais recopié.

## Comment ça marche

- Interface en React et TypeScript, construite avec Vite.
- Décodage par le navigateur, puis redimensionnement et encodage avec [jSquash](https://github.com/jamsinclair/jSquash), des encodeurs compilés en WebAssembly.
- Tout le traitement se fait dans des Web Workers, jusqu'à quatre images à la fois : l'interface ne gèle pas pendant l'encodage.
- Chaque encodeur n'est téléchargé que la première fois que son format est choisi.
- Les en-têtes COOP et COEP isolent la page, ce qui permet à AVIF et Oxipng d'utiliser plusieurs cœurs. Sans eux, ils fonctionnent sur un seul.

## Développement local

Node.js 24 ou plus récent.

```sh
npm ci
npx playwright install chromium
npm run dev        # serveur de développement
npm run typecheck
npm run lint
npm test           # tests unitaires et tests du traitement dans Chromium
npm run e2e        # tests de bout en bout sur le build, avec les en-têtes de production
npm run preview    # le build avec les en-têtes de production, pour essayer à la main
```

## Licence

[MIT](LICENSE)
