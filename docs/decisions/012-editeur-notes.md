# ADR 012 — Éditeur de Notes

**Statut :** accepté par Thibault le 2 décembre 2026, [issue #144](https://github.com/ThibaultLeveau/life.thibault-leveau.com/issues/144).

**Accord :** « if it doesn't fit with commercial use in the future, please re-code it, else ok use it ». La condition a été vérifiée avant intégration : les packages Tiptap open source retenus sont sous licence MIT, compatible avec une distribution commerciale en conservant les avis. Aucun service Cloud ni extension propriétaire n'est requis.

## Décision

Ajouter le moteur Tiptap/ProseMirror, verrouillé dans npm, exclusivement à `apps/notes`. React, le shell et la navigation LifeOS restent inchangés. L'application personnelle `notes`, route `/notes`, est désactivée par défaut et suit l'ADR 003. Les fonctions de rédaction et d'organisation sont prioritaires ; bases de données, collaboration et publication publique ne font pas partie de cette livraison.

Le document est un arbre JSON typé et borné, validé côté serveur. Les pages, relations parent/enfant, révisions et images privées sont conservées dans PostgreSQL ; aucune persistance métier dans le navigateur. Les images sont décodées puis réencodées par Pillow, déjà présent. Markdown est analysé par markdown-it-py, sans HTML brut ni téléchargement réseau. Les services de Notes possèdent validation, propriétaires, versions et transitions ; API et capacités Life AI les réutilisent.

L'éditeur utilise les tokens LifeOS et les composants communs. Les dépendances MIT et leurs notices sont incluses dans l'image distribuée. L'historique du document est distinct de l'annulation locale de l'éditeur. Une sauvegarde concurrente refuse l'écrasement et conserve le brouillon en mémoire.

## Alternatives et conséquences

Un éditeur contenteditable personnalisé imposerait de maintenir sélection, collage, IME, historique et tableaux. Un éditeur hébergé ajouterait un service, un coût et un transfert des notes. Tiptap permet une interface propre tout en conservant le moteur mature localement.

Maintenir le schéma documentaire, les extensions et leurs versions, les tests de collage/formatage/conflit, ainsi que l'import/export et les notices de licence. Ajouter une migration additive et des sauvegardes testées ; aucune modification d'authentification, de frontière commune ni de déploiement. Notes ne récompense pas la quantité de texte par des points.
