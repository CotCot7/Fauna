# Fauna — Mon atlas animalier

Application web mobile-first pour classer tes photographies animalières par espèce. Interface HTML/CSS/JS, hébergement GitHub Pages et stockage des fiches/photos dans ton Google Drive.

## Fonctionnalités présentes

- Création et modification manuelle des fiches espèces
- Nom commun, nom scientifique, catégorie, lieu et notes
- Import multiple de photos directement dans un dossier `Fauna` de Google Drive
- Galerie par espèce, suppression des photos et fiches
- Recherche, filtre par catégorie, tri par date/nom/nombre de photos
- Statistiques de collection
- Installation possible comme application (PWA)
- Métadonnées dans `fauna-index.json` et originaux dans Drive

## 1. Créer l'accès Google Drive (une seule fois)

1. Ouvre https://console.cloud.google.com/
2. Crée un projet Google Cloud.
3. Dans **API et services > Bibliothèque**, active **Google Drive API**.
4. Dans **Google Auth Platform / Écran de consentement**, configure l'application. Pour un usage personnel, choisis *External* si nécessaire et ajoute ton compte Google dans les utilisateurs test.
5. Dans **API et services > Identifiants > Créer des identifiants > ID client OAuth**, choisis **Application Web**.
6. Ajoute l'URL de ton site GitHub Pages dans **Origines JavaScript autorisées**, par exemple `https://TON-PSEUDO.github.io`.
7. Copie l'ID client qui se termine par `.apps.googleusercontent.com`.

Ne crée pas de clé secrète dans le code. L'application utilise Google Identity Services et le scope `drive.file` : elle ne peut gérer que les fichiers qu'elle crée ou que l'utilisateur lui ouvre explicitement.

## 2. Configurer l'application

1. Publie ces fichiers sur un dépôt GitHub.
2. Active **Settings > Pages > Deploy from a branch**, branche `main`, dossier `/ (root)`.
3. Ouvre le site publié sur ton téléphone.
4. Appuie sur ⚙, colle ton Google OAuth Client ID, puis enregistre.
5. Appuie sur **Connecter Drive** et accepte l'autorisation Google.

L'application crée le dossier `Fauna` dans ton Drive. Les photos et `fauna-index.json` y seront conservés.

## 3. Utilisation

- Crée une fiche après avoir identifié l'animal (par exemple avec Google Lens).
- Ajoute plusieurs photos depuis ton téléphone.
- Rouvre la fiche pour retrouver la galerie, modifier les informations ou supprimer une photo.

## Notes importantes

- Hébergement GitHub Pages gratuit ; l'espace des photos est celui de ton Google Drive.
- Une connexion internet est nécessaire pour synchroniser et consulter les images Drive.
- Le navigateur conserve le jeton Google en session ; il faudra parfois reconnecter Drive.
- Les photos ne sont pas envoyées à GitHub.
- Le projet est un premier MVP : pas encore de partage multi-utilisateur, de carte d'observations, d'édition photo ni de reconnaissance automatique.
- Si tu veux réinitialiser l'application, supprime le dossier `Fauna` dans Drive et les données du site dans ton navigateur.

## Arborescence

```text
pokedex-animalier/
├── index.html
├── style.css
├── app.js
├── manifest.webmanifest
├── sw.js
├── README.md
└── icons/
    └── icon.svg
```
