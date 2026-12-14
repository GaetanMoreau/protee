# Sécurité

## Signaler une vulnérabilité

Merci de ne pas ouvrir d'issue publique. Passez par le signalement privé de GitHub : onglet **Security** du dépôt, puis **Report a vulnerability**. Seuls vous et le mainteneur voyez le signalement.

Décrivez si possible :

- ce qu'un attaquant peut obtenir ;
- les étapes pour le reproduire (navigateur, version, fichier d'exemple s'il en faut un) ;
- la version concernée : commit, ou date si vous l'avez constaté sur la démo.

## Périmètre

Seule la dernière version de la branche `main`, et la démo qui en est construite, est suivie.

Sont concernés en priorité :

- tout moyen pour une image, ou ses métadonnées, de quitter l'appareil ;
- une position GPS ou d'autres métadonnées présentes dans le fichier produit alors que l'option « Retirer » est cochée ;
- un contournement de la politique de sécurité du contenu (CSP) ou des autres en-têtes de `public/_headers` ;
- l'exécution de code par un fichier piégé, son nom ou ses métadonnées ;
- un moyen de faire servir par le service worker une version altérée de l'application ;
- la chaîne de construction du dépôt : dépendances, configuration npm, workflows GitHub Actions.

Ne sont pas concernés :

- une faille dans une dépendance (jSquash, fflate, React…) sans effet sur Proteus : signalez-la au projet concerné ;
- une faille du navigateur, de l'hébergeur ou d'une extension installée par l'utilisateur ;
- un onglet qui gèle ou plante sur une image démesurée : il ne touche que la personne qui l'a ouverte ;
- un rapport d'outil automatique sans démonstration d'un effet réel.

## Délais

Proteus est maintenu par une seule personne, sur son temps libre. Délais indicatifs :

- accusé de réception sous 7 jours ;
- première évaluation sous 14 jours ;
- correctif selon la gravité, prioritaire si des images ou leurs métadonnées peuvent fuiter.

La publication se fait d'un commun accord, une fois le correctif en ligne. Votre nom figure dans l'avis de sécurité si vous le souhaitez.
