# Patrimoine

**Patrimoine** réunit vos comptes, votre épargne, vos actifs et vos dettes sur `/wealth`. Activez l’application dans la bibliothèque. Elle est désactivée par défaut. La saisie est manuelle, en euros, sans connexion bancaire ni cours de marché.

![Accueil Patrimoine : patrimoine net, actifs, dettes, évolution et répartition sur des données fictives.](assets/screenshots/fr/wealth-overview.png)

## Votre premier relevé

Ouvrez **Saisir un relevé**, choisissez la date, puis **Ajouter un compte** ou **Ajouter une dette**. Donnez un nom, sélectionnez le type et saisissez le montant. Les virgules et les points décimaux sont acceptés, avec deux décimales au maximum. Les comptes courants peuvent avoir un solde négatif ; les dettes affichent un capital restant dû positif ou nul.

Vous pouvez ajouter, modifier et retirer plusieurs lignes avant **Enregistrer le relevé**. Tous les changements sont confirmés ensemble. Une erreur laisse le brouillon disponible. **Annuler le retrait** remet une ligne dans la saisie ; les éléments déjà retirés se retrouvent sous **Comptes et dettes retirés**, avec **Réintégrer**. Les retraits ne modifient jamais les anciens relevés.

![Saisie groupée de comptes et de dettes avec configuration mensuelle.](assets/screenshots/fr/wealth-entry.png)

## Types personnalisables

**Gérer les types** est accessible pendant la saisie et depuis les réglages Patrimoine. Les types initiaux comprennent compte courant, livret, PEA, PER, PEL, compte titres, crypto, immobilier, autre actif, dette ponctuelle et mensualisée. Ajoutez un type, changez son nom et sa catégorie ou supprimez-le. Un type utilisé par un compte ou une dette actif doit d’abord être réaffecté ou libéré par un retrait ; sa suppression est alors possible. Les libellés personnels ne sont pas traduits.

Les catégories de comptes sont **Liquidités**, **Épargne financière** (livrets), **Placements**, **Immobilier** et **Autres actifs**. L’indicateur d’épargne additionne les catégories livrets et placements. Pour éviter de compter deux fois une même somme, saisissez le total d’un compte ou ses composantes dans des comptes séparés, mais pas les deux.

## Dettes mensualisées

Une dette mensualisée conserve sa mensualité, son taux annuel nominal facultatif (0 % par défaut) et sa première échéance. À chaque nouveau relevé, le capital estimé est prérempli depuis le dernier solde confirmé. Corrigez-le si nécessaire : la valeur enregistrée devient le nouveau point de départ. Une dette ponctuelle reste inchangée jusqu’à votre prochaine saisie ; elle ne disparaît pas automatiquement.

L’**Échéancier** de l’accueil présente les échéances futures, intérêts, capital remboursé et solde restant. Le calcul applique chaque mois le taux annuel divisé par douze, arrondi au centime, sans assurance, frais, différé ou variation de taux. Les dates gardent le jour de la première échéance : un 31 devient le dernier jour d’un mois plus court, puis redevient le 31 lorsque possible. Une mensualité doit dépasser les intérêts estimés ; la dernière est plafonnée au solde dû.

Le relevé représente la fin de la journée : les échéances de cette date sont déjà incluses dans le solde saisi. Les calculs suivants incluent uniquement les échéances postérieures. Une modification d’échéancier s’applique après le solde confirmé du nouveau relevé ; elle ne recalcule pas l’historique. Les estimations ne constituent pas des paiements exécutés et n’écrivent rien avant confirmation.

## Lire les graphiques

- **Actifs** : somme des soldes positifs des comptes.
- **Dettes** : capital des dettes déclarées, plus la valeur absolue des découverts.
- **Patrimoine net** : actifs moins dettes.
- **Épargne financière** : somme signée des comptes classés en livrets ou placements.

La courbe présente les soldes confirmés, avec période de trois mois, douze mois ou tout l’historique, par rapport au dernier relevé disponible. Le tableau **Voir les valeurs du graphique** permet de consulter et sélectionner les points au clavier. La répartition montre les actifs positifs par catégorie ; une dette ou un découvert n’entre pas dans le graphique circulaire. Le sélecteur de relevé actualise les indicateurs, les comptes et la répartition.

Une différence entre deux relevés peut venir d’apports, retraits, valorisations ou ajouts/retraits de comptes. Ce n’est ni un rendement ni un taux d’épargne. Les absences de données restent explicites : aucun graphique de démonstration n’apparaît dans votre compte vide.

## Historique et corrections

Les nouvelles dates suivent l’ordre chronologique, du dernier relevé jusqu’à aujourd’hui (jour Europe/Paris). Pour corriger le dernier relevé, sélectionnez la même date dans la saisie. La nouvelle version remplace ce point sur la courbe tout en conservant la précédente dans **Historique → Corrections conservées**. Les anciennes versions restent consultables ; les montants, noms, catégories et échéanciers sont figés. Les dates antérieures au dernier relevé ne sont pas modifiables dans cette version.

![Saisie Patrimoine sur un écran étroit.](assets/screenshots/fr/wealth-entry-mobile.png)

## Données, accès et limites

Les montants sont enregistrés exactement en centimes dans PostgreSQL. Les brouillons restent uniquement en mémoire et sont perdus après fermeture confirmée ou rechargement. Les sorties, changements de langue et déconnexions protègent les modifications non enregistrées. Un conflit de version conserve le brouillon ; **Recharger les données** repart de la version serveur après confirmation.

Une désactivation conserve types, comptes, dettes, relevés et corrections. Les données appartiennent au compte connecté, avec contrôle de session et CSRF. L’API fournit toutes les opérations de l’interface ; Life AI peut consulter et proposer les mêmes opérations, avec aperçu et confirmation pour les écritures. Le patrimoine n’attribue pas de points en fonction de l’argent détenu et n’expose pas de métrique à Suivi.

Limites : 100 types actifs, 200 lignes par relevé, 1 000 comptes/dettes conservés, 5 000 versions de relevés, 600 échéances affichées par dette. Montants par ligne de −100 milliards à +100 milliards d’euros ; taux de 0 à 50 %. Pas de devises multiples, import, synchronisation bancaire, cotations, fiscalité, calcul de performance ou suppression définitive des historiques.

[API Patrimoine](wealth-api.md) · [Sauvegardes](sauvegardes.md#patrimoine)
