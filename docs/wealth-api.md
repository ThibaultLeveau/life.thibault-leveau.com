# API Patrimoine

Préfixe `/api/v1/wealth`. Session authentifiée, application `wealth` activée et propriétaire imposé côté serveur. Les mutations exigent origine autorisée et `X-CSRF-Token`. Tous les schémas refusent les champs inconnus. [OpenAPI interactif](https://life.thibault-leveau.com/api/docs).

| Méthode et chemin | Contrat |
| --- | --- |
| `GET /state` | Version globale, devise EUR, jour Europe/Paris, types, comptes/dettes actifs et retirés, résumé de la dernière version de chaque date. Aucun effet de bord. |
| `PUT /types` | `{expected_version, types:[{id,name,kind,category}]}` remplace les types actifs. Un type omis est supprimé du catalogue, sous contrôle des références actives. |
| `GET /projection?as_of=YYYY-MM-DD` | Estime les soldes depuis les derniers montants confirmés, sans écriture. Renvoie version, date, montants en centimes, nombre d’échéances et indicateur `estimated`. |
| `GET /items/{id}/schedule` | Jusqu’à 600 échéances futures, avec date, paiement, intérêts, capital remboursé et restant ; `truncated` indique une suite. |
| `POST /reports` | Enregistre atomiquement le relevé complet, les ajouts, corrections, réintégrations et retraits explicites ; retourne le relevé figé (201). |
| `GET /reports/{id}` | Toutes les lignes d’une version historique appartenant au compte. |
| `GET /revisions?as_of=YYYY-MM-DD` | Résumés de toutes les versions d’une date, ordre décroissant. |

Les types sont personnels. `kind` vaut `account` ou `debt`. Catégories compte : `cash`, `savings`, `investment`, `property`, `other`. Catégories dette : `one_off`, `monthly`. Les types par défaut ont un `builtin_key` traduit à la lecture ; un renommage les rend personnels. Ne pas envoyer `builtin_key` dans `PUT /types`. Les UUID des nouveaux types et comptes sont générés par le client. La famille compte/dette d’un identifiant reste fixe.

## Relevé complet et idempotence

Tous les montants sont des **entiers en centimes**, jamais des flottants. La version commence à 0 et augmente après chaque mutation. Chaque relevé contient tous les éléments actifs, sauf ceux cités dans `removed_ids`. Un identifiant retiré peut revenir dans `entries` pour une réintégration. Un compte ou une dette se modifie dans cette même opération, sans endpoint individuel ni stockage parallèle.

```json
{
  "expected_version": 0,
  "request_id": "c35721e9-2935-421c-bebe-ecdbd0bb2e77",
  "as_of": "2026-11-30",
  "entries": [{
    "id": "6e3de50a-e569-42c5-b73a-634c2b7ee35a",
    "name": "Mon livret",
    "type_id": "UUID du type obtenu dans GET /state",
    "balance_cents": 150025,
    "schedule": null
  }],
  "removed_ids": [],
  "note": "Relevé de fin de mois"
}
```

Pour une dette mensuelle, `schedule` contient `payment_cents` (>0), `annual_rate_bps` (0–5000 ; 100 = 1 %) et `first_payment_on`. Il est obligatoire pour `monthly`, interdit sinon. Voir les [hypothèses d’échéancier](wealth.md#dettes-mensualisees). Les projections acceptent les dates jusqu’à 2199 ; les relevés confirmés n’acceptent pas de date future ni antérieure au dernier relevé. Les mêmes dates ajoutent des corrections immuables.

Réutiliser **exactement le même corps et le même `request_id`** après une réponse réseau incertaine retourne le reçu initial sans double écriture, même si la version a ensuite changé. Changer le contenu exige un nouveau `request_id` ; un identifiant réutilisé avec un autre contenu retourne 409. Les écritures sont sérialisées par propriétaire et un lot invalide est entièrement annulé.

Exemple indépendant de l’interface, après avoir créé une session et son cookie :

```python
import uuid
import requests

base = "https://life.thibault-leveau.com/api/v1"
client = requests.Session()
# session = client.post(base + "/auth/session", json=credentials).json()
# client.headers["X-CSRF-Token"] = session["csrf_token"]
client.put(base + "/applications/wealth", json={"enabled": True}).raise_for_status()
state = client.get(base + "/wealth/state").json()
savings = next(t for t in state["types"] if t["category"] == "savings")
entries = [{k: item[k] for k in ("id", "name", "type_id", "balance_cents", "schedule")}
           for item in state["items"] if not item["archived"]]
entries.append({"id": str(uuid.uuid4()), "name": "Livret personnel",
                "type_id": savings["id"], "balance_cents": 150025, "schedule": None})
payload = {"expected_version": state["version"], "request_id": str(uuid.uuid4()),
           "as_of": state["today"], "entries": entries, "removed_ids": [], "note": ""}
response = client.post(base + "/wealth/reports", json=payload)
response.raise_for_status()
print(response.json()["net_cents"])
```

## Erreurs, historique et exploitation

401 : session absente/expirée. 403 : CSRF/origine ou application désactivée (`X-Life-Application-Disabled: wealth`). 404 : identifiant introuvable ou appartenant à un autre propriétaire. 409 : version périmée, UUID indisponible, type utilisé ou conflit d’idempotence. 422 : date, catégorie, montant, calendrier, limites ou relevé incomplet.

Les totaux `assets_cents`, `debts_cents`, `net_cents`, `savings_cents` suivent les définitions du guide. Les snapshots conservent type, catégorie, nom et échéancier, indépendamment des modifications suivantes. Les défauts traduits gardent leur clé ; les noms personnels restent exacts. `GET /state` retourne tous les résumés, bornés à 5 000 versions au total ; l’interface affiche progressivement la liste. Pas de purge ni de suppression définitive par API.

[Modèle de données](donnees.md#patrimoine) · [Sauvegarde/restauration](sauvegardes.md#patrimoine). Les sept capacités Life AI réutilisent ces schémas/services ; `save_types` et `save_report` exigent aperçu et confirmation, avec précondition de version.

## Intégrations communes

`GET /api/v1/integrations` découvre les huit métriques Patrimoine. `POST /api/v1/integrations/evaluate` accepte `application_id: "wealth"`, métrique, agrégation et dates inclusives ; voir le [catalogue](integrations.md#patrimoine). Les compteurs utilisent les instants réels de confirmation dans le fuseau demandé ; les soldes utilisent les dates des relevés (calendrier Europe/Paris). Les corrections remplacent les échantillons de soldes sans ajouter d’activité. Une période sans solde retourne `missing`, sans activité elle retourne zéro.

`GET /api/v1/progression/wealth`, `/wealth/quests` et `/wealth/history` sous `/progression` donnent résumé, quêtes et journal. `GET/PUT /api/v1/progression/settings` gère fuseau, vacances et `usage_days.wealth` (version exigée). Les lectures n’attribuent aucun XP. Patrimoine désactivé retourne 409 pour l’évaluation de métriques et 403 pour ses lectures de progression ; réglages et instantanés Habitudes sont conservés. Chaque écriture de relevé, y compris la confirmation Life AI, enregistre son activité éligible dans la même transaction. Aucune migration SQL supplémentaire.

```json
{"application_id":"wealth","metric_id":"net","aggregation":"latest","filters":{},"since":"2026-11-01","until":"2026-11-30","timezone":"Europe/Paris"}
```
