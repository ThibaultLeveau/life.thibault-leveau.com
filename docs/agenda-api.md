# API Agenda

Préfixe `/api/v1/agenda`. Session, propriétaire et activation `agenda` obligatoires ; origine autorisée et `X-CSRF-Token` sur toutes les mutations. Les écritures sont transactionnelles sous verrou propriétaire. Champs inconnus refusés ; réponses privées `no-store`. [OpenAPI](https://life.thibault-leveau.com/api/docs) expose tous les schémas. Les anciennes routes `/agenda/view` et `/agenda/tasks` appartiennent toujours à Tâches.

| Méthode et route | Contrat |
| --- | --- |
| `GET /occurrences?since=2026-03-23&until=2026-03-29` | Fenêtre inclusive, `{since,until,items}` |
| `POST /entries` | Entrée complète, UUID client `id`, `task_ids` facultatif ; 201 |
| `GET /entries/{id}` | Série, `id`, `version` |
| `PUT /entries/{id}` | Remplacement complet de série et `expected_version` |
| `DELETE /entries/{id}` | Corps `{expected_version}` ; `{removed:true}` |
| `GET /entries/{id}/occurrences/{key}` | Occurrence actuelle avec sa série et ses liens |
| `PUT /entries/{id}/occurrences/{key}` | Champs de l’occurrence sans `recurrence`, et `expected_version` |
| `DELETE /entries/{id}/occurrences/{key}` | Annuler cette occurrence ; corps `{expected_version}` |
| `PUT /entries/{id}/occurrences/{key}/assignments` | Remplacer les références : `{expected_version,task_ids:[UUID]}` |
| `POST /entries/{id}/occurrences/{key}/assignments/{task_id}/complete` | `{expected_version,task_version}` ; occurrence actualisée |
| `GET /task-options?q=…&offset=0&limit=30` | Tâches existantes non archivées ; `{items,total,offset,limit}` |
| `GET /task-options/{task_id}` | Référence courante, y compris si archivée |

## Création indépendante de l’interface

```bash
# Session et CSRF obtenus par l’API de connexion commune.
curl --fail-with-body --cookie cookies.txt -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/json' --data @bloc.json \
  'https://life.thibault-leveau.com/api/v1/agenda/entries'
```

`bloc.json` :

```json
{
  "id": "ebec30df-07db-4f66-ac98-c53f0131848c",
  "title": "Travail de fond",
  "kind": "work",
  "date": "2026-03-23",
  "start_time": "09:00",
  "end_time": "11:00",
  "timezone": "Europe/Paris",
  "recurrence": {"frequency":"weekly", "weekdays":[0], "until":null},
  "task_ids": []
}
```

`kind` vaut `appointment` ou `work`. Titre 1–200 caractères, dates 1900–9998, heures locales à la minute, fin strictement après début dans la même journée, fuseau IANA valide. `recurrence` vaut `null` ou `{frequency,weekdays,until}` : `daily|weekly|monthly`, lundi 0 à dimanche 6 ; `weekdays` non vide uniquement pour `weekly`, avec le jour de départ inclus. `until` est inclusif et ne précède pas le départ.

Un même UUID et contenu renvoyés après création ne créent pas de doublon ; un contenu différent produit 409. `task_ids` initialise uniquement les liens du premier créneau, atomiquement : une référence invalide annule la création. Utiliser un nouvel UUID pour une nouvelle entrée.

## Occurrences, liens et concurrence

Une occurrence retourne ses champs horaires, `key` (date d’origine), `series` (avec version), `starts_at`/`ends_at` UTC, `exception` et `assignments`. Pour une modification isolée, conserver `key` dans la route et changer `date` dans le corps. Déplacer la série décale les clés matérialisées et leurs dates, en conservant leurs identités internes et liens. Les règles de conservation des exceptions, des fins et des changements d’heure sont décrites dans le [guide](agenda.md#repetitions-et-portee).

Chaque assignation contient `task_id`, `state=available|unavailable|missing`, `resource` ou `null`. Une ressource expose `id,title,context,completed,archived,version,href,completion_advances`. L’état est lu à la source, pas copié dans Agenda. Retirer un lien, annuler une occurrence ou supprimer une série ne touche jamais au cycle de Tâches. Les liens ne sont pas hérités par la prochaine occurrence. Une tâche récurrente terminée peut immédiatement redevenir ouverte à sa prochaine échéance.

Toute mutation après création fournit la version de **la série** ; l’achèvement fournit aussi celle de la tâche. Une version périmée renvoie 409 sans changement partiel ; relire et revalider l’intention. Les suppressions d’occurrence concernent les séries ou leurs exceptions conservées ; supprimer une entrée simple avec `/entries/{id}`.

## Limites, erreurs et sauvegarde

Fenêtre 1–62 jours ; maximum 2 000 occurrences par lecture, 1 000 séries et 10 000 occurrences matérialisées par compte, 100 références par occurrence. Recherche : `q` ≤ 200, `offset` 0–100 000, `limit` 1–100. Les limites dépassées produisent 422. Un créneau horaire invalide ou inexistant produit 422 ; les trous d’heure d’été d’une série sont sautés, l’heure d’automne ambiguë utilise son premier passage. Les mois sans le jour demandé sont sautés.

401 : session absente/expirée ; 403 : CSRF/origine ou Agenda désactivé ; 404 : série/occurrence/référence inconnue ou non possédée ; 409 : version/idempotence, Tâches désactivé ou conversion en rendez-vous avec liens ; 422 : validation, portée invalide, assignation sur rendez-vous ou limite. Tâches désactivé masque les ressources dans les lectures Agenda, conserve les liens et autorise leur retrait ; recherche et achèvement renvoient 409 sans désactiver Agenda.

Les douze capacités Life AI réutilisent ces opérations, avec confirmation explicite pour les mutations et aucun ordonnanceur automatique. Migration `0026_agenda`, sauvegarde et restauration PostgreSQL complète : [procédure](sauvegardes.md#agenda). Un downgrade refuse des entrées existantes.
