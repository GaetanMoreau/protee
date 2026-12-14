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
- comparaison avant/après, au curseur ou côte à côte, avec zoom, et réglages propres à une image ;
- application installable, qui fonctionne hors ligne une fois chargée ;
- affichage adapté au téléphone : ajout par bouton, réglages repliés en une ligne, zip à portée du pouce.

## Vie privée vérifiable

Les images sont décodées, redimensionnées et encodées sur votre appareil, dans le navigateur. Le site est statique : aucun serveur ne reçoit de fichier.

La politique de sécurité du contenu (CSP) le garantit aussi côté navigateur : avec `connect-src 'self'`, la page ne peut envoyer de requête qu'à son propre domaine, et `form-action 'none'` interdit tout envoi de formulaire. Une erreur dans le code ne pourrait pas expédier une image vers un autre site.

Pour le vérifier :

1. Ouvrez les outils de développement du navigateur (F12), onglet Réseau.
2. Convertissez une image.
3. Seules apparaissent des requêtes vers le domaine du site, pour ses propres fichiers : le module de traitement et l'encodeur du format choisi, téléchargés à leur première utilisation. Aucune ne contient l'image.

Les en-têtes de la page, CSP comprise, sont visibles dans le même onglet, sur la première requête.

Un test de bout en bout fait le même contrôle à chaque modification : il traite des images dans les quatre formats, avec comparaison et zip, et échoue à la moindre requête vers un autre domaine, ou à la moindre tentative bloquée par la CSP.

### Hors ligne

Une fois la page chargée, un service worker garde l'application sur l'appareil : elle s'ouvre et fonctionne sans connexion, et peut s'installer comme une application. Chaque encodeur est gardé la première fois que son format sert ; un format jamais choisi doit être téléchargé une fois, en ligne. Hors ligne, la page indique les formats disponibles.

Une nouvelle version prend la main quand tous les onglets de Proteus ont été fermés, jamais au milieu d'un traitement.

### Métadonnées et position GPS

Par défaut, le fichier produit ne contient aucune métadonnée : le réencodage repart des pixels, donc la position GPS, la date et l'appareil disparaissent. Décocher « Retirer la position GPS et les autres métadonnées » recopie le bloc EXIF d'origine dans le fichier produit (JPEG, WebP et PNG ; l'encodeur AVIF ne l'écrit pas).

Avant le traitement, Proteus lit l'EXIF des JPEG, PNG et WebP reçus pour signaler les photos qui contiennent une position GPS. Celui des AVIF reçus n'est pas lu : leur position n'est pas signalée, mais elle est toujours retirée, puisque le réencodage repart des pixels et que leur EXIF n'est jamais recopié.

## Comment ça marche

- Interface en React et TypeScript, construite avec Vite.
- Décodage par le navigateur, puis redimensionnement et encodage avec [jSquash](https://github.com/jamsinclair/jSquash), des encodeurs compilés en WebAssembly.
- Tout le traitement se fait dans des Web Workers, jusqu'à quatre images à la fois : l'interface ne gèle pas pendant l'encodage.
- Chaque encodeur n'est téléchargé que la première fois que son format est choisi, puis gardé pour le hors ligne ([vite-plugin-pwa](https://vite-pwa-org.netlify.app/) et Workbox).
- Les en-têtes COOP et COEP isolent la page, ce qui permet à AVIF et Oxipng d'utiliser plusieurs cœurs. Sans eux, ils fonctionnent sur un seul, et la page prévient que l'encodage sera plus lent.
- Un navigateur sans WebAssembly, Web Workers ou OffscreenCanvas affiche une explication, sans proposer d'envoyer les images à un serveur à la place.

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
