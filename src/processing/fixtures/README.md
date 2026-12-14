# Images de test

Une même image de 32 × 16 pixels dans chaque format d'entrée : moitié gauche rouge, moitié droite bleue.
Les couleurs franches survivent à la compression avec pertes, ce qui permet de vérifier l'orientation.

```sh
ffmpeg -f lavfi -i "color=red:s=16x16[a];color=blue:s=16x16[b];[a][b]hstack" -frames:v 1 -pix_fmt rgb24 source.png
ffmpeg -i source.png -q:v 2 source.jpg
ffmpeg -i source.png source.gif
cwebp -lossless source.png -o source.webp
avifenc -q 100 source.png source.avif
```

`rotated.jpg` est `source.jpg` avec un segment EXIF dont l'orientation vaut 6 (rotation de 90° dans le sens horaire) :
affichée correctement, elle mesure 16 × 32, rouge en haut, bleu en bas.

`gps.jpg` est `source.jpg` avec un segment EXIF écrit à la main, juste après l'en-tête JFIF : orientation 6 et
position GPS (N 48° 51′ 30″, E 2° 17′ 40″), soit des données TIFF de 140 octets en petit-boutiste (IFD0 avec
Orientation et GPSInfo, bloc GPS avec GPSLatitudeRef, GPSLatitude, GPSLongitudeRef, GPSLongitude).

`gps.heic` est `gps.jpg` converti par ImageIO, la bibliothèque d'images de macOS :

```sh
sips -s format heic gps.jpg --out gps.heic
```

ImageIO range l'orientation dans une boîte `irot` (rotation de 270° dans le sens antihoraire, soit 90° dans le sens
horaire) et réécrit l'EXIF d'origine, en gros-boutiste, orientation 6 et position GPS comprises, dans un item `Exif`. L'image est
stockée en 32 × 16 ; lue correctement, elle mesure 16 × 32, rouge en haut, bleu en bas.
