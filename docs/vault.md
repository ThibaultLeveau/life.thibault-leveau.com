# Documents

Votre coffre personnel réunit factures, contrats, justificatifs et souvenirs sur `/vault`. Activez **Documents** dans la [bibliothèque](applications.md). Les documents sont privés au compte ; la désactivation les conserve.

![Le coffre documentaire sur ordinateur, avec dossiers et documents de démonstration.](assets/screenshots/fr/vault-overview.png)

## Ajouter et retrouver

Cliquez sur **Ajouter** (ou **Ajouter des documents** dans une vue vide), vérifiez le dossier courant puis sélectionnez jusqu’à 30 fichiers. Le glisser-déposer fonctionne dans la page et la fenêtre d’import. Chaque fichier indique son propre résultat ; les échecs peuvent être réessayés. Un fichier strictement identique à une version déjà conservée, y compris dans la corbeille, est refusé pour éviter les doublons.

La recherche porte sur le titre, le nom original, les notes, les étiquettes et le texte extrait de la version actuelle. Elle ignore la casse, respecte les accents et recherche une sous-chaîne littérale : `%` et `_` ne sont pas des caractères spéciaux. Les filtres de type, d’étiquette, de dossier et de vue se combinent. Les résultats sont paginés (40 par page dans l’interface). Le raccourci `/` place le focus dans la recherche hors d’un formulaire.

**Ajouts récents** affiche les 30 derniers jours. **À classer** montre les documents sans dossier. **À renouveler** réunit les échéances dépassées et celles des 30 prochains jours (date serveur Europe/Paris) ; ce filtre n’envoie pas de notification. **Favoris** garde les documents utiles à portée de main. Le tri propose modification, ajout, nom, taille et échéance. Le choix liste/grille est conservé par l’API du compte.

## Explorer les dossiers

**Mes fichiers** est l’accueil du coffre : il affiche les dossiers de premier niveau et les documents rangés à la racine. En ouvrant un dossier, vous voyez uniquement ses sous-dossiers et documents directs. **Tous les documents** conserve la vue transversale, quel que soit leur classement. La recherche depuis Mes fichiers à la racine porte sur tout le coffre ; dans un dossier, elle reste limitée à ses documents directs.

Le fil d’Ariane permet de remonter à chaque parent ou à Mes fichiers. La navigation latérale présente un arbre repliable ; sur mobile, il reste accessible par le bouton de navigation commun. Les boutons Précédent/Suivant du navigateur retrouvent l’emplacement visité. Les dossiers restent visibles même lorsqu’ils ne contiennent aucun document direct.

**Nouveau dossier** crée dans l’emplacement courant. Le champ **Dossier parent** affiche le chemin choisi : ouvrez-le pour parcourir les sous-dossiers, remonter par le fil d’Ariane et filtrer les enfants de l’emplacement. Validez avec **Choisir cet emplacement**. Il n’y a plus de liste déroulante de tous les dossiers. Le même navigateur sert aux imports et aux informations d’un document.

![Un dossier avec son sous-dossier et ses documents directs.](assets/screenshots/fr/vault-folder.png)

## Liste compacte et sélection multiple

**Vue liste** affiche les dossiers puis les documents sous forme de lignes compactes : nom, informations utiles et menu **⋯** toujours accessible. Sur ordinateur, les documents présentent aussi favoris et téléchargement directement. **Vue grille** conserve des cartes. Le choix s’applique aux dossiers et documents et reste enregistré dans le compte après rechargement.

Cochez les dossiers ou documents, ou utilisez **Sélectionner cette page** (dossiers visibles et jusqu’à 40 documents). Au clavier, placez le focus sur une case et appuyez sur Espace. À la souris, tracez un rectangle depuis un espace vide entre les lignes ou dans leur marge ; les éléments touchés sont sélectionnés. **Ctrl**, **⌘** ou **Maj** ajoute le rectangle à la sélection actuelle. Le défilement accompagne le pointeur près du bord de l’écran. **Échap** pendant le geste rétablit la sélection précédente ; ensuite, Échap ou la croix efface la sélection. Glisser une ligne déplace toujours l’élément plutôt que de tracer un rectangle.

![Liste compacte et actions sur une sélection de dossiers et documents.](assets/screenshots/fr/vault-selection.png)

La barre d’actions reste accessible en bas de l’écran sans décaler les lignes. Une sélection de dossiers, ou de dossiers et documents, permet **Déplacer** : tous rejoignent la même destination dans une transaction. Une sélection de documents permet aussi l’ajout/retrait des favoris et la corbeille ; depuis la corbeille, restauration ou suppression définitive. Les dossiers ne vont pas à la corbeille : leur suppression individuelle reste réservée aux dossiers vides. Les sélections sont temporaires et effacées à chaque changement de dossier, filtre ou page, ainsi qu’après une opération réussie.

## Organiser et déplacer

Sur ordinateur, glissez un document ou une sélection de documents sur une carte de dossier, un dossier de la navigation latérale ou un parent dans le fil d’Ariane. **Mes fichiers** est une cible pour revenir à la racine. Vous pouvez aussi glisser une carte de dossier dans un autre dossier ; son arborescence et tous ses documents sont conservés. Une cible valide est mise en évidence. Les déplacements vers soi-même, un descendant, le parent actuel ou au-delà de huit niveaux ne sont pas acceptés. Les fichiers venant de votre appareil ouvrent toujours l’import, dans le dossier courant.

Sur tous les formats, le menu **⋯** propose **Déplacer**. Parcourez la destination et confirmez avec **Déplacer ici** ; le chemin choisi reste visible. **Nouveau sous-dossier** permet de créer une destination sans quitter cette fenêtre. Un dossier ainsi créé est enregistré immédiatement, même si vous annulez ensuite le déplacement. Une sélection multiple déplace tous les dossiers et documents cochés lorsque le menu Déplacer est ouvert sur l’un d’eux. Les documents déjà à destination ne sont pas modifiés.

![Parcourir la destination un niveau à la fois.](assets/screenshots/fr/vault-move.png)

Le clic droit, la touche Menu ou **Maj+F10** ouvrent les mêmes actions que **⋯** : aperçu, téléchargement, informations, déplacement, favoris, nouvelle version et corbeille. Les dossiers proposent ouverture, création d’un enfant, modification, déplacement et suppression. Dans la corbeille, les actions deviennent restauration et suppression définitive.

Sur mobile, un appui d’environ une demi-seconde ouvre les actions dans un panneau en bas de l’écran. Un mouvement ou le défilement annule l’appui long ; un toucher bref ouvre le document. Le bouton **⋯** reste disponible sans geste particulier. Le glisser-déposer est prévu pour la souris ; la commande **Déplacer** est l’alternative tactile et clavier. Les menus acceptent les flèches haut/bas, Début/Fin, Échap et rendent le focus à leur déclencheur.

Créez jusqu’à 100 dossiers et huit niveaux de sous-dossiers. Renommez ou déplacez un dossier depuis son en-tête. Les cycles et noms identiques parmi les dossiers frères sont refusés. Un dossier doit être vide, corbeille comprise, pour être supprimé.

Ouvrez un document pour modifier son titre, dossier, notes, date documentaire, date d’expiration, favori et jusqu’à douze étiquettes. Séparez les étiquettes par des virgules ; elles sont normalisées en minuscules sans doublons. Les textes personnels ne sont jamais traduits. Les modifications concurrentes sont refusées avec un conflit, sans écrasement silencieux.

Les cases à cocher sélectionnent les documents de la page pour les déplacer, les mettre en favoris ou à la corbeille. Dans la corbeille, elles permettent restauration et suppression définitive. Une opération groupée est atomique : une version périmée annule tout le lot. Un déplacement refusé conserve les éléments à leur emplacement et affiche l’erreur ; fermez la fenêtre et rechargez pour relire les versions avant de réessayer un conflit. Aucun succès n’est affiché avant confirmation du serveur.

## Consulter, télécharger et versionner

![Informations et aperçu d’un document fictif.](assets/screenshots/fr/vault-document.png)

Les images PNG/JPEG/WebP possèdent un aperçu. Les PDF compatibles utilisent le lecteur PDF du navigateur lorsqu’il est disponible, avec un bouton pour lire le texte extrait. Sans lecteur PDF, ce texte s’affiche automatiquement ; les scans sans texte restent téléchargeables. Le texte extrait s’affiche pour les autres formats compatibles. Le téléchargement restitue toujours **les octets originaux**, avec leur nom de fichier conservé et nettoyé des chemins et caractères de contrôle. L’empreinte SHA-256 est consultable dans les informations.

**Ajouter une version** remplace le contenu courant en conservant titre, classement, dates et versions précédentes. L’onglet Versions permet de télécharger chacune des 25 versions possibles. L’historique présente les 100 dernières opérations documentaires, conservées avec leur instant et leur version ; il ne constitue pas un audit de téléchargement. Les versions antérieures ne sont pas incluses dans la recherche.

## Corbeille et conservation

La corbeille ne purge rien automatiquement. Vous pouvez prévisualiser, télécharger et restaurer ses documents, avec leurs versions et dates d’origine. La suppression définitive demande confirmation et retire document, versions, texte extrait et historique de la base active. Les copies dans des sauvegardes antérieures suivent la rétention de ces sauvegardes. Une désactivation ou déconnexion ne supprime aucun fichier serveur.

## Mobile, clavier et confidentialité

![Le coffre à 320 pixels, en thème sombre.](assets/screenshots/fr/vault-mobile.png)

![Actions de dossier dans le panneau mobile.](assets/screenshots/fr/vault-actions-mobile.png)

La navigation, le thème et la langue reprennent LifeOS. La page s’adapte à 320 px ; les actions restent accessibles au toucher et au clavier. Les dialogues possèdent un confinement du focus, Échap et retour du focus. Les onglets de détail acceptent les flèches, Début et Fin. Un brouillon ou un import en cours protège les changements de langue, la déconnexion et la navigation.

Les fichiers et brouillons ne sont jamais stockés dans localStorage/sessionStorage. Les documents ne possèdent aucun lien public. Les octets et le texte extrait ne sont pas envoyés automatiquement à un fournisseur IA : les capacités Life AI exposent recherche et organisation des métadonnées, avec confirmation des écritures. Il n’y a pas de chiffrement de bout en bout ; les administrateurs autorisés de la base et des sauvegardes disposent techniquement des données.

Le lien **Réglages** de la navigation ouvre la section Documents des réglages communs. Documents ne possède ni réglages métier supplémentaires, ni calendrier de progression ; conserver et consulter des fichiers n’attribue pas de points.

## Formats et limites

| Limite | Valeur |
| --- | --- |
| Fichier | 1 octet à 25 Mio |
| Coffre par compte | 512 Mio, toutes versions et corbeille comprises |
| Documents | 2 000, corbeille comprise |
| Versions par document | 25 |
| Imports simultanés par compte | 2 |
| Texte indexé par version | 200 000 caractères, 200 premières pages PDF |
| Images | PNG, JPEG, WebP non animés, 25 millions de pixels maximum |
| Autres formats | PDF, TXT/Markdown/CSV/JSON UTF-8, DOCX/XLSX/PPTX sans macros |

Un indicateur signale une extraction partielle, un PDF chiffré ou l’absence de texte. Les PDF chiffrés sont conservés sans indexation ni aperçu. Les scans et images ne bénéficient pas d’OCR. L’extraction Office ne reproduit pas fidèlement la disposition, les formules ou les images embarquées ; téléchargez l’original pour les consulter. Les fichiers actifs, malformés ou trop complexes sont refusés. Cette validation ne remplace pas un antivirus. Aucun partage public, synchronisation hors ligne, OCR distant ou purge automatique n’est livré.

[API Documents](vault-api.md) · [Données](donnees.md#coffre-documentaire) · [Sauvegardes](sauvegardes.md#coffre-documentaire)
