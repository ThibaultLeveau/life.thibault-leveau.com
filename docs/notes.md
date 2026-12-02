# Notes

Notes est votre espace personnel de rédaction : des pages reliées entre elles, une arborescence et un éditeur par blocs, dans l'interface LifeOS. Activez **Notes** dans la bibliothèque puis ouvrez `/notes`. L'application est désactivée par défaut. Les textes personnels ne sont jamais traduits automatiquement.

![Bibliothèque de pages Notes sur un compte fictif.](assets/screenshots/fr/notes-library.png)

## Écrire sans perdre le fil

Créez une page depuis **Nouvelle page**, le `+` de la sidebar ou `Ctrl/⌘ + Shift + N`. Donnez-lui un titre puis écrivez. La sauvegarde automatique commence après environ une seconde sans modification. **Enregistré** confirme une réponse du serveur ; **Enregistrement…** et **Modifications en attente** indiquent un travail en cours. `Ctrl/⌘ + S` enregistre immédiatement.

Si la connexion échoue, le brouillon reste en mémoire dans cet onglet. Réessayez, rechargez explicitement la version serveur ou **enregistrez comme nouvelle page**. Une modification depuis un autre onglet produit un conflit explicite : elle n'est pas écrasée. Un changement de page attend l'enregistrement ; la navigation extérieure, la langue, la déconnexion et la fermeture de l'onglet protègent les modifications en attente. Il n'existe pas de copie hors ligne : fermer l'onglet après avoir abandonné le brouillon le perd.

![Éditeur Notes, couverture et rédaction par blocs.](assets/screenshots/fr/notes-editor.png)

## Composer une page

La barre de mise en forme propose gras, italique, souligné, barré, code en ligne, surlignage et liens. Les raccourcis `Ctrl/⌘ + B`, `I`, `U`, `Z` et l'annulation/rétablissement de la barre fonctionnent pendant la rédaction.

Tapez `/` au début d'un paragraphe pour choisir un bloc. Filtrez par son nom, utilisez les flèches puis Entrée ; Échap ferme le menu. Le bouton **Insérer un bloc** propose les mêmes choix : texte, trois niveaux de titres, listes à puces/numérotées/à cocher, citation, encadré, bloc dépliable, code, tableau, séparateur et image. Les raccourcis Markdown (`#`, `##`, `-`, `1.`, `>`, trois accents graves, `[ ]`) sont aussi reconnus.

Déplacez un bloc par sa poignée. Les commandes sous l'éditeur permettent également de monter, descendre, dupliquer ou supprimer le bloc contenant le curseur, au clavier ou au toucher. Pour un tableau, les commandes contextuelles ajoutent/suppriment lignes et colonnes, fusionnent/séparent les cellules et basculent l'en-tête. **Dans cette page** présente un sommaire cliquable des titres.

**Personnaliser la page** choisit une icône, une couverture, une typographie classique/éditoriale/monospace, la pleine largeur et jusqu'à douze étiquettes. **Verrouiller la rédaction** évite les changements accidentels ; le favori reste accessible. Le verrou est un confort d'édition personnel, pas un partage ou un rôle supplémentaire.

## Organiser un tableau Kanban

Dans une page, choisissez **Tableau Kanban** dans **Insérer un bloc** ou tapez `/kanban`. Le tableau démarre avec **À faire**, **En cours** et **Terminé**. Chaque carte contient un seul texte, sans titre séparé, description, date ou étiquette. Cliquez sur **Ajouter une carte**, saisissez le texte puis validez. Cliquez sur une carte pour la modifier ; les textes longs sont affichés sur cinq lignes dans le tableau et intégralement dans leur fiche.

Glissez une carte avec la souris depuis son texte ou sa poignée pour changer de colonne ou de position. Sur téléphone, maintenez la poignée un instant avant de glisser ; le bord du tableau fait défiler les colonnes pendant le déplacement. Glissez horizontalement sur les autres zones pour parcourir le tableau, sans élargir toute la page. Échap annule un déplacement en cours.

Au clavier ou au toucher, ouvrez la carte (Entrée sur sa poignée fonctionne aussi), choisissez **Colonne** et **Position**, puis **Enregistrer**. Le menu `…` d'une colonne permet de la renommer, réordonner ou supprimer ; **Ajouter une colonne** se trouve à droite du tableau. La dernière colonne ne peut pas être supprimée. Les suppressions demandent confirmation et restent récupérables par l'annulation de l'éditeur ou l'historique enregistré.

Le tableau est enregistré avec sa page : mêmes brouillons protégés, conflits explicites, historique, modèles, duplication, archives et désactivation sans perte. Les noms de colonnes et textes de cartes participent à la recherche. Limites : vingt colonnes, cinq cents cartes par tableau, cent caractères par nom de colonne et deux mille par carte, dans le budget total du document. Le JSON préserve la structure et l'ordre ; le Markdown exporte des titres de colonnes et listes de cartes, sans réimport Kanban automatique. L'édition simultanée reste celle de la page entière.

![Tableau Kanban compact dans Notes.](assets/screenshots/fr/notes-kanban.png)
![Défilement horizontal du Kanban à 320 px.](assets/screenshots/fr/notes-kanban-mobile.png)

## Organiser et retrouver

La sidebar présente les pages et sous-pages. Le `+` d'une page crée un enfant ; les chevrons ouvrent/replient l'arbre. **Déplacer** choisit un parent et une position parmi ses enfants. Un cycle et une profondeur supérieure à douze pages sont refusés. **Dupliquer** copie le sous-arbre actif, ses images et ses liens internes en réorientant les liens entre copies ; la copie est déverrouillée et ne devient pas automatiquement un modèle ou favori.

La bibliothèque réunit les pages récentes, toutes les pages et un filtre par étiquette. L'étoile rend une page accessible dans **Favoris**. `Ctrl/⌘ + K` recherche dans les titres, le texte et les étiquettes ; les archives sont exclues par défaut. Les résultats se parcourent au clavier. Un lien peut cibler une autre page personnelle ; celle-ci présente ses **Liens vers cette page**. `Ctrl/⌘ + clic` ouvre un lien pendant l'édition.

## Modèles et historique

Six modèles de départ sont disponibles en français et anglais : réunion, projet, journal, lecture, bilan hebdomadaire et connaissance. Le contenu choisi est une nouvelle page personnelle. **Enregistrer comme modèle** rend une page réutilisable depuis **Vos modèles**. Utiliser un modèle personnel crée une copie indépendante.

Chaque écriture significative conserve une version serveur, datée et immuable. **Historique des versions** affiche cinquante versions par page de résultats et permet leur consultation. **Restaurer cette version** crée une nouvelle version ; aucun ancien contenu n'est supprimé. La restauration concerne contenu et présentation, sans déplacer la page ni changer son archivage. Les versions serveur sont distinctes de l'annulation locale de l'éditeur.

![Consultation d'une version antérieure.](assets/screenshots/fr/notes-history.png)

## Images et échanges de fichiers

Ajoutez une image PNG, JPEG ou WebP de 5 Mo et 16 millions de pixels maximum. Le serveur vérifie et réencode l'image en WebP, limite sa dimension à 2 400 pixels et retire les métadonnées. Elle reste dans PostgreSQL, privée au compte et inaccessible lorsque Notes est désactivé. Les images collées ouvrent le choix de fichier ; les images web collées/importées ne sont jamais téléchargées automatiquement. La limite globale est de 100 Mo d'images par compte ; les images restent conservées pour les versions et copies.

**Importer** accepte les fichiers Markdown UTF-8 (`.md`, `.markdown`, `.txt`) ou un document JSON exporté de Notes. Le premier titre Markdown devient le titre de la page. Le HTML brut reste du texte ; les images externes deviennent des liens. Les titres de niveau 4 à 6 sont ramenés au niveau 3. L'import d'un JSON conserve les blocs et la présentation ; ses références privées doivent appartenir au même compte.

**Exporter en Markdown** fournit un fichier lisible hors de LifeOS. Markdown simplifie le soulignement, le surlignage, les encadrés, les blocs dépliables et les cellules fusionnées. **Exporter le document JSON** conserve le document et sa présentation. Les deux exports d'une page ne comprennent ni ses sous-pages ni ses anciennes versions ; les liens d'image restent privés et nécessitent la session du compte. Pour une sauvegarde intégrale avec images et historique, utilisez la [sauvegarde PostgreSQL](sauvegardes.md#notes).

## Archives, réglages et limites

Archiver masque une page et ses descendants sans effacer leur contenu, dates ou versions. Depuis **Archives**, restaurez d'abord le parent ; un enfant archivé séparément le reste. Désactiver Notes conserve aussi toutes les données et préférences. Aucune suppression définitive n'est proposée.

Les [réglages](settings.md) de Notes définissent la typographie et la largeur des nouvelles pages et l'ordre de la sidebar. Chaque page garde ses propres valeurs. Le footer commun conserve bibliothèque, documentation dans la langue du compte, thème, langue et déconnexion.

![Notes sur un écran de 320 pixels.](assets/screenshots/fr/notes-mobile.png)

Cette livraison privilégie rédaction et organisation : pas de bases de données, collaboration simultanée, publication publique, synchronisation hors ligne ni génération IA intégrée à l'éditeur. Life AI peut lire et modifier les notes par les capacités documentées, avec aperçu et confirmation des écritures. Écrire ne rapporte pas de points.

Limites : 2 000 pages par compte, archives comprises ; douze niveaux de pages ; 200 000 caractères, 10 000 nœuds, seize niveaux de blocs et 1 Mo de JSON par document ; tableaux de 100 lignes et 50 colonnes au maximum ; douze étiquettes de trente caractères. L'historique n'est pas purgé automatiquement et doit être surveillé dans les sauvegardes. La recherche est bornée au volume du compte, sans index externe.

Toutes les opérations sont accessibles par l'[API Notes](notes-api.md). Les composants Tiptap sélectionnés sont sous licence MIT, compatible avec l'usage commercial en conservant les notices, embarquées dans l'application ; voir l'[ADR 012](decisions/012-editeur-notes.md).
