# Objectifs OKR

Activez **Objectifs OKR** dans la [bibliothèque](applications.md), puis ouvrez `/okr`. L’application relie votre vision à vos actions personnelles et professionnelles. Vos textes restent dans leur langue d’origine ; l’interface et les aides existent en français et en anglais.

L’interface reprend la **cible bleue** de la bibliothèque LifeOS. L’en-tête et les trois indicateurs sont compacts : objectifs en cours, accomplis dans le trimestre indiqué et résultats clés atteints. Les objectifs restent au premier plan sur ordinateur et mobile, en thème clair, sombre ou système.

## Choisir un cap, puis le préciser

**Votre cap** présente quatre horizons. Le formulaire demande progressivement plus de précision :

| Horizon | Informations nécessaires |
| --- | --- |
| 10 ans | Un titre ; vous pouvez garder une direction encore vague |
| 3 ans | Un titre et la raison pour laquelle cet objectif compte |
| Annuel | Les éléments précédents et le résultat concret attendu |
| Trimestriel | Les éléments précédents, une première action, deux dates et au moins un résultat clé |

Le domaine est **Personnel** ou **Professionnel**. Le rattachement est facultatif, au même domaine et à l’horizon immédiatement supérieur : 10 ans → 3 ans → annuel → trimestriel. Un parent archivé reste visible dans les liens existants ; restaurez-le avant de créer un nouveau lien. Un objectif ayant des enfants ne peut changer de domaine ou d’horizon avant leur déplacement.

Exemple : « Vivre de mon activité » → « Construire une activité indépendante durable » → « Valider mon offre » → « Tester mon offre auprès de 5 clients ».

L’objectif trimestriel représente une avancée **réalisable en un mois maximum**, pas un chantier de trois mois. Du 16 novembre, la date limite est le 15 décembre inclus. Pour un départ le 31 janvier, le mois suivant est ajusté à son dernier jour, puis diminué d’un jour : le 27 février, ou le 28 février d’une année bissextile. Des actions plus courtes sont possibles. Le trimestre prévu est celui de la date de début ; un plan peut franchir une frontière trimestrielle. Les autres horizons acceptent des dates facultatives, fournies par paire.

![Horizons : relier son cap à long terme aux objectifs plus proches.](assets/screenshots/fr/okr-horizons.png){ loading=lazy }

*Horizons : relier son cap à long terme aux objectifs plus proches.*

## Un accueil compact, en liste ou en kanban

**Votre cap** s’ouvre en **Liste** : chaque ligne présente le titre, le domaine, le statut et la progression lorsqu’elle est mesurée. Touchez une ligne pour ouvrir les détails et retrouver toutes les actions. Les longs titres sont limités à deux lignes dans la liste ; leur texte complet reste dans les détails.

Choisissez **Kanban** pour répartir le même horizon entre **À préparer**, **En cours** et **Terminé**. Les filtres d’horizon et de domaine sont conservés lorsque vous changez de vue. Les déplacements, le réordonnancement et la clôture utilisent les mêmes commandes et règles que **Ce trimestre**, pour chacun des quatre horizons.

Sur mobile, les boutons **Liste** et **Kanban** deviennent des icônes nommées pour les lecteurs d’écran, à côté du filtre **Tous domaines**. Le bouton **+** de l’en-tête crée un objectif. Les commandes gardent des cibles tactiles de 44 px et les champs une taille de texte adaptée à la saisie. Les colonnes restent côte à côte : faites glisser le tableau horizontalement pour atteindre les suivantes. Au clavier, placez le focus sur le tableau puis utilisez les flèches ; la tabulation vers les cartes révèle aussi la colonne concernée. Seul le tableau défile, pas la page. Liste/Kanban est un choix temporaire : un rechargement retrouve la liste, sans modifier vos données.

![Liste compacte de l’accueil OKR sur mobile.](assets/screenshots/fr/okr-list-mobile.png){ loading=lazy }

![Kanban de l’accueil : les colonnes se parcourent horizontalement sur mobile.](assets/screenshots/fr/okr-kanban-mobile.png){ loading=lazy }

## Voir les liens dans l’arbre des objectifs

Ouvrez **Arbre des objectifs** dans le menu, ou directement `/okr?tab=tree`. Les quatre horizons se lisent de la vision à long terme vers les actions trimestrielles. Chaque branche représente le rattachement **Au service de quel objectif ?**, modifiable dans l’éditeur. Il s’agit d’une contribution au parent : aucun blocage de démarrage ni calcul automatique de progression entre objectifs n’est ajouté.

Sur ordinateur comme sur mobile à **320 px**, l’arbre conserve quatre colonnes reliées dans une zone à défilement horizontal. Les rectangles compacts (188 × 58 px) affichent uniquement le titre, limité à deux lignes ; ouvrez-le pour lire le texte complet, le statut, la progression et les dates. La progression ne cumule pas celle des enfants. Faites glisser la carte horizontalement, ou placez-y le focus et utilisez les flèches du clavier. La page ne déborde pas horizontalement. Si le premier objectif est autonome à un horizon plus proche, la carte se positionne sur lui dès l’ouverture ou le filtrage.

![Arbre des objectifs : les actions trimestrielles sont reliées à leur vision à long terme.](assets/screenshots/fr/okr-tree.png){ loading=lazy }

- Ouvrez le titre d’une carte pour consulter ses détails, mettre à jour ses résultats ou modifier son rattachement. Après enregistrement depuis l’arbre, vous revenez à cette vue.
- Repliez une branche avec son **chevron**, ou utilisez **Tout replier / Tout déplier**. Sur écran étroit, les commandes globales se réduisent à deux boutons avec chevrons, à côté du domaine. Les boutons fonctionnent au clavier et au toucher ; leur nom accessible indique leur action ou la branche concernée.
- Recherchez dans les titres, sans distinction de casse ou d’accent, et filtrez par domaine. Les parents restent affichés pour situer les résultats. Une recherche déplie les branches correspondantes ; **Effacer les filtres** retrouve la vue complète.
- Un objectif sans parent apparaît comme une racine à son horizon. Un parent archivé reste visible avec une bordure en pointillés si un descendant actif en dépend ; son état est annoncé aux lecteurs d’écran et indiqué dans les détails. Les archives sans descendant actif restent dans **Archives**.
- Chaque liste de racines ou d’enfants affiche d’abord 20 cartes ; **Afficher la suite** donne accès aux suivantes. La recherche porte sur tous les objectifs actifs chargés, y compris ceux encore repliés ou au-delà de ces 20 cartes.

Le compteur exclut les archives et les parents affichés seulement pour le contexte de recherche ; replier une branche ne le modifie pas. Recherche, filtre et dépliage restent temporaires. Les liens, données et contrôles de propriétaire utilisent la même [API OKR](okr-api.md#reconstituer-larbre-des-objectifs) que les autres vues, sans nouveau stockage ni migration.

![Sur mobile à 320 px, les petits blocs restent reliés horizontalement ; faites glisser la carte pour voir la suite.](assets/screenshots/fr/okr-tree-mobile.png){ loading=lazy }

Dans l’éditeur, **Conseil pour cet horizon** déplie l’aide à la formulation. Sur mobile, horizon et domaine partagent une ligne ; les champs de saisie restent lisibles et le titre est accessible sans traverser un long bloc d’introduction.

## Mesurer avec les résultats clés

Ajoutez jusqu’à 12 résultats clés par objectif : titre, départ, cible, valeur actuelle et unité facultative. Une cible doit être différente du départ. Une cible plus basse suit une réduction, par exemple de 10 à 2 heures. Un résultat binaire s’exprime avec départ 0 et cible 1.

La progression d’un résultat est `(actuel − départ) / (cible − départ)`, bornée entre 0 et 100 %. La progression d’un objectif est la moyenne à poids égaux de ses résultats. Un objectif sans résultat clé reste à 0 % jusqu’à sa clôture explicite ; cela convient à une vision de long terme.

Ouvrez une carte, choisissez **Mettre à jour**, saisissez la valeur et, si utile, ce que vous avez appris. Les valeurs précédentes, cibles et notes restent consultables dans **Historique**. Les résultats clés peuvent aussi être ajoutés, modifiés ou retirés dans le formulaire tant que l’objectif est ouvert ; les instantanés antérieurs restent intacts. L’atteinte de 100 % ne clôture jamais l’objectif automatiquement.

![Éditeur : préciser la réussite attendue et les résultats clés.](assets/screenshots/fr/okr-editor.png){ loading=lazy }

*Éditeur : préciser la réussite attendue et les résultats clés.*

![Éditeur mobile : sélecteurs regroupés et conseil dépliable.](assets/screenshots/fr/okr-editor-mobile.png){ loading=lazy }

## Avancer dans le kanban

**Ce trimestre** affiche les objectifs trimestriels : **À préparer**, **En cours**, **Terminé**. Filtrez par domaine et trimestre. Les objectifs encore ouverts des trimestres précédents sont reportés avec leur trimestre d’origine ; les objectifs futurs attendent le trimestre choisi. Les cartes terminées apparaissent dans leur trimestre réel de réalisation.

Déplacez la poignée d’une carte vers une colonne ou avant une autre carte. Les commandes de statut et les flèches monter/descendre offrent le même fonctionnement au clavier et sur mobile. L’ordre est enregistré par horizon et statut, commun aux domaines et trimestres ; les filtres ne créent pas un ordre indépendant. Sur un écran étroit, les colonnes restent côte à côte et le tableau défile horizontalement au toucher ou au clavier.

**Terminer l’objectif** exige que chaque résultat clé soit atteint. La clôture de tout horizon, personnel ou professionnel, rejoint le trimestre en cours calculé par le serveur dans le fuseau des réglages OKR. La date prévue ne décide pas du trimestre de réalisation.

![Plan trimestriel : déplacer les objectifs selon leur avancement.](assets/screenshots/fr/okr-board.png){ loading=lazy }

*Plan trimestriel : déplacer les objectifs selon leur avancement.*

![Trimestre sur mobile : commandes compactes et tableau à défilement horizontal.](assets/screenshots/fr/okr-quarter-mobile.png){ loading=lazy }

## Célébrer les trimestres accomplis

**Réalisations** permet de choisir le trimestre courant ou un trimestre ayant des réalisations. Chaque clôture conserve son titre, son domaine, son horizon, son résultat attendu et ses résultats clés tels qu’ils étaient à cet instant. Une modification ultérieure ne réécrit pas ces souvenirs.

Rouvrez un objectif terminé pour le retravailler. Sa réalisation précédente reste visible avec **Rouvert depuis**. Une nouvelle clôture produit un nouvel instantané dans son trimestre réel ; elle ne rapporte pas une seconde récompense pour le même objectif. Les compteurs historiques d’Habitudes comptent uniquement la première réussite par identifiant.

**Archiver** met un objectif de côté sans le terminer. Les dates, liens, valeurs, historique et gains sont conservés. **Archives** permet de le restaurer. Désactiver OKR dans la bibliothèque conserve également toutes les données ; la réactivation les restitue. Il n’y a pas de suppression définitive.

<a id="suivi-quetes-et-motivation"></a>

## Habitudes, quêtes et motivation

OKR fournit à [Habitudes](tracking.md) trois métriques : objectifs accomplis, résultats clés atteints et points de suivi. Dans un champ numérique d’Habitudes, choisissez la source **Objectifs OKR**, puis la métrique et éventuellement le domaine, l’horizon ou un objectif. Les filtres de domaine/horizon utilisent l’instantané au moment de l’événement. Les archives ne suppriment pas les faits historiques. Les sources désactivées refusent les nouvelles évaluations ; les valeurs déjà confirmées dans Habitudes restent conservées.

La [progression commune](progression.md) ajoute **60 quêtes** OKR, dix titres et les niveaux jusqu’à 100. Une première clôture rapporte **100 XP** ; la première atteinte d’un résultat clé rapporte **15 XP**, même si elle intervient dans le formulaire. Les familles de quêtes portent sur les objectifs accomplis, résultats clés, objectifs personnels, objectifs professionnels, jours actifs et séries. Les jours actifs sont les jours de premières réussites, pas ceux de simples modifications. Les corrections et réouvertures ne multiplient pas les XP et n’annulent pas les gains acquis.

Le badge de progression fonctionne même sans Habitudes. Si Habitudes est activée, le lien **Mes quêtes dans Habitudes** ouvre directement les quêtes OKR. Les jours d’utilisation, vacances et fuseau des séries relèvent des réglages de progression communs ; le fuseau OKR ne règle que les jours et trimestres métier. Aucun service automatique ni IA externe ne traite vos objectifs : les aides sont guidées et les quêtes sont calculées à partir de vos actions confirmées.

## Réglages, limites et erreurs

Le fuseau par défaut est `Europe/Paris`, modifiable dans **Réglages**. Les réalisations déjà enregistrées gardent leur trimestre. Les sélections de domaine, d’horizon et de trimestre sont des vues temporaires, sans stockage métier dans le navigateur. Le menu de compte conserve langue et thème par API. Les brouillons sont protégés lors de la navigation, d’un changement de langue ou d’une déconnexion.

Limites : 5 000 objectifs par compte, archives comprises ; 12 résultats clés par objectif ; titres de 200 caractères ; nombres finis de −10¹² à 10¹² ; dates entre 2000 et 2100. Historique et réalisations sont paginés par 30. Une écriture concurrente produit un conflit : rechargez l’objectif avant de réappliquer vos modifications. Les erreurs réseau affichent une reprise dans le contenu concerné.

Toutes ces opérations disposent d’une [API versionnée](okr-api.md), avec les mêmes règles et contrôles de propriétaire.

Les préférences sont réunies dans les [réglages généraux](settings.md). Le lien Réglages de l’application ouvre sa section ; fuseau de progression et vacances se trouvent dans Général, jours d’utilisation dans chaque application.

![Ouvrir Réglages pour adapter les préférences et les jours d’utilisation de cette application.](assets/screenshots/fr/okr-settings.png){ loading=lazy }

*Ouvrir Réglages pour adapter les préférences et les jours d’utilisation de cette application.*
