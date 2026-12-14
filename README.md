# Proteus

Proteus convertit et compresse des images directement dans le navigateur, sans les envoyer nulle part.

Démo : https://proteus.gaetan-moreau.fr

![Six photos converties en WebP, réduites à 1920 px de large : de 72,2 Mo à 2,3 Mo. Un bandeau signale qu'une photo contient une position GPS, retirée par les réglages.](docs/captures/lot.jpg)

![Comparaison avant/après d'une photo au curseur : à gauche le JPEG d'origine de 3,5 Mo, à droite le WebP de 953 ko.](docs/captures/comparaison.jpg)

<img src="docs/captures/telephone.jpg" width="390" alt="Le même lot sur téléphone : réglages repliés en une ligne, liste des images, bouton de téléchargement du zip en bas de l'écran.">

## État

En développement.

Ce qui marche aujourd'hui :

- plusieurs images à la fois, en JPEG, PNG, WebP, AVIF, GIF (première image seulement) ou HEIC (photos d'iPhone), avec file d'attente, progression et annulation ;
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

Une fois la page chargée, un service worker garde l'application sur l'appareil : elle s'ouvre et fonctionne sans connexion, et peut s'installer comme une application. Chaque encodeur est gardé la première fois que son format sert, et le lecteur HEIC après une première photo HEIC ; un format jamais choisi doit être téléchargé une fois, en ligne. Hors ligne, la page indique les formats disponibles.

Une nouvelle version prend la main quand tous les onglets de Proteus ont été fermés, jamais au milieu d'un traitement.

### Métadonnées et position GPS

Par défaut, le fichier produit ne contient aucune métadonnée : le réencodage repart des pixels, donc la position GPS, la date et l'appareil disparaissent. Décocher « Retirer la position GPS et les autres métadonnées » recopie le bloc EXIF d'origine dans le fichier produit (JPEG, WebP et PNG ; l'encodeur AVIF ne l'écrit pas).

Avant le traitement, Proteus lit l'EXIF des JPEG, PNG, WebP et HEIC reçus pour signaler les photos qui contiennent une position GPS. Celui des AVIF reçus n'est pas lu : leur position n'est pas signalée, mais elle est toujours retirée, puisque le réencodage repart des pixels et que leur EXIF n'est jamais recopié.

## Modèle de menace

Ce qui est protégé : les images traitées et ce qu'elles révèlent par leurs métadonnées, à commencer par le lieu de prise de vue.

Contre quoi :

- **Envoi des images.** Aucun serveur ne reçoit de fichier, et la CSP (`connect-src 'self'`, `form-action 'none'`) empêche la page de joindre un autre domaine. Le test de bout en bout le vérifie à chaque modification.
- **Connexion interceptée.** L'en-tête HSTS (`Strict-Transport-Security`, deux ans, sous-domaines compris) force le HTTPS après la première visite : le navigateur refuse ensuite toute version non chiffrée de la page, qu'un réseau hostile pourrait modifier. La toute première visite n'en profite pas, faute de préchargement dans les navigateurs.
- **Code injecté.** La CSP n'autorise que les scripts, styles et polices du site : ni script en ligne, ni domaine extérieur, ni affichage dans le cadre d'un autre site (`frame-ancestors 'none'`). Les noms de fichiers et les métadonnées sont affichés comme du texte, jamais interprétés comme du HTML.
- **Dépendances piégées.** Peu de dépendances à l'exécution (React, jSquash, fflate, libheif-js, les polices), versions figées par `package-lock.json`. npm refuse toute version publiée depuis moins de 7 jours (`min-release-age` dans `.npmrc`), et Dependabot attend le même délai avant de proposer une mise à jour. Les actions GitHub sont épinglées par empreinte, et chaque modification passe par Semgrep et Gitleaks.
- **Scripts d'installation.** `ignore-scripts=true` dans `.npmrc` : un paquet ne peut rien exécuter pendant `npm ci`.
- **Métadonnées.** Retirées par défaut du fichier produit, avec un signalement des photos qui contiennent une position GPS.

Limites :

- Il faut faire confiance au code servi. Si le domaine, l'hébergeur ou une dépendance étaient compromis, la page pourrait changer, CSP comprise, puisqu'elle vient du même serveur. Le service worker garde une version, mais la remplace à la mise à jour suivante. Aucune signature ne permet de vérifier soi-même que la page servie correspond au dépôt.
- La CSP ne bloque pas une navigation vers un autre site : un code piégé pourrait glisser des données dans l'adresse d'une page qu'il ouvre.
- L'appareil lui-même n'est pas couvert : une extension du navigateur ayant accès aux pages, ou un logiciel malveillant, voit les images.
- Seules les métadonnées sont retirées : le nom du fichier est gardé, et ce que montre l'image (visage, plaque, adresse) reste visible. Le fichier d'origine n'est pas modifié.

Pour signaler une faille : [SECURITY.md](SECURITY.md).

## Comment ça marche

- Interface en React et TypeScript, construite avec Vite.
- Décodage par le navigateur, puis redimensionnement et encodage avec [jSquash](https://github.com/jamsinclair/jSquash), des encodeurs compilés en WebAssembly.
- HEIC : Safari le décode lui-même. Les autres navigateurs ne savent pas le lire ; Proteus passe alors par [libheif](https://github.com/strukturag/libheif), compilé en WebAssembly par [libheif-js](https://github.com/catdad-experiments/libheif-js). Ce module pèse 1,5 Mo (500 ko compressé) et n'est téléchargé qu'au premier HEIC, puis gardé pour le hors ligne. La rotation enregistrée dans le fichier est appliquée, et seule l'image principale est lue.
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

Le lecteur HEIC, libheif et son décodeur HEVC libde265, est sous licence [LGPL-3.0](https://github.com/strukturag/libheif/blob/master/COPYING). Il reste un fichier à part (`libheif-*.wasm`), chargé à la demande et remplaçable ; ses sources sont celles de [libheif-js](https://github.com/catdad-experiments/libheif-js).

Photos des captures, toutes dans le domaine public ([CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.fr)), sur Wikimedia Commons :

- [Street and cafe in Trogir](https://commons.wikimedia.org/wiki/File:Street_and_cafe_in_Trogir.jpg), Dudva ;
- [Sunset, Lone Ranch Beach, Oregon](https://commons.wikimedia.org/wiki/File:Sunset,_Lone_Ranch_Beach,_Oregon.jpg), Bonnie Moreland ;
- [Breakfast table with pancakes](https://commons.wikimedia.org/wiki/File:Breakfast_table_with_pancakes_%28Unsplash%29.jpg), Anthony Delanoix ;
- [Herzog-Friedrich-Straße in Innsbruck's Historic Old Town](https://commons.wikimedia.org/wiki/File:Herzog-Friedrich-Stra%C3%9Fe_in_Innsbruck%27s_Historic_Old_Town,_Austria.jpg), Wilfredo Rodríguez ;
- [Old Town Hall, Chertsey](https://commons.wikimedia.org/wiki/File:Old_Town_Hall,_Chertsey.jpg), Mertbiol ;
- [Juan Griego Sunset](https://commons.wikimedia.org/wiki/File:Juan_Griego_Sunset.jpg), Wilfredo Rodríguez.
