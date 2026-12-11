#!/usr/bin/env bash
# Exercise the packaged application, real PostgreSQL, browser and a restored dump.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
image=${LIFE_TEST_IMAGE:-local/life:$(git rev-parse HEAD)}
LIFE_TEST_IMAGE="$image" bash scripts/test-container-network.sh
prefix="life-check-$$"
network="$prefix-network"
http_network="$prefix-http"
db="$prefix-db"
web="$prefix-web"
temporary=$(mktemp -d)
cleanup() {
  result=$?
  if [[ $result -ne 0 ]]; then docker logs --tail 80 "$web" 2>/dev/null || true; fi
  docker rm -fv "$web" "$db" >/dev/null 2>&1 || true
  docker network rm "$network" "$http_network" >/dev/null 2>&1 || true
  rm -rf "$temporary"
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
assistant_test_key=$(docker run --rm "$image" python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())')

docker network create --internal "$network" >/dev/null
docker network create "$http_network" >/dev/null
docker run -d --name "$db" --network "$network" \
  -e POSTGRES_USER=postgres -e POSTGRES_DB=life -e POSTGRES_PASSWORD=synthetic-admin-password \
  -e LIFE_APP_PASSWORD=synthetic-application-password \
  -v "$PWD/infrastructure/postgres/init.sh:/docker-entrypoint-initdb.d/10-life.sh:ro" \
  postgres:17-alpine >/dev/null
for attempt in $(seq 1 40); do
  if docker exec "$db" pg_isready -h 127.0.0.1 -U life -d life >/dev/null 2>&1; then break; fi
  sleep 1
done
url="postgresql+psycopg://life:synthetic-application-password@$db:5432/life"
run_app() {
  docker run --rm --network "$network" -e LIFE_DATABASE_URL="$url" \
    -e LIFE_ASSISTANT_ENCRYPTION_KEYS="$assistant_test_key" "$image" "$@"
}
run_app life migrate
printf '%s\n' synthetic-browser-password | docker run --rm -i --network "$network" \
  -e LIFE_DATABASE_URL="$url" "$image" life create-user browser-test --password-stdin
# The test origin is HTTP on loopback; production cookie flags are covered by HTTP tests.
docker create --name "$web" --network "$network" --read-only --tmpfs /tmp:rw,size=16m \
  --cap-drop ALL --security-opt no-new-privileges:true \
  -e LIFE_DATABASE_URL="$url" -e LIFE_ENVIRONMENT=test \
  -e LIFE_ASSISTANT_ENCRYPTION_KEYS="$assistant_test_key" \
  -p 127.0.0.1::8000 "$image" >/dev/null
docker network connect "$http_network" "$web"
docker start "$web" >/dev/null
port=$(docker inspect --format '{{(index (index .NetworkSettings.Ports "8000/tcp") 0).HostPort}}' "$web")
export LIFE_E2E_URL="http://127.0.0.1:$port"
for attempt in $(seq 1 40); do
  if curl --fail --silent "$LIFE_E2E_URL/api/v1/health/ready" >/dev/null; then break; fi
  sleep 1
done
./scripts/smoke-test.sh "$LIFE_E2E_URL"
# Each browser suite is an independent acceptance phase. Only this disposable
# database is reset; more scenarios must not weaken the production login limit.
for suite in frontend/tests/*.spec.ts; do
  suite_name=$(basename "$suite" .spec.ts)
  docker exec "$db" psql -U life -d life -c 'DELETE FROM login_limits' >/dev/null
  LIFE_E2E_USERNAME=browser-test LIFE_E2E_PASSWORD=synthetic-browser-password \
    npm --prefix frontend run test:e2e -- "$(basename "$suite")" --output "test-results/$suite_name"
done

# Exercise the explicit import only on this disposable named account; reruns are idempotent.
run_app life backfill-progression browser-test
run_app life backfill-progression browser-test

# Persist a disabled application through the public contract before testing the dump.
# Start a separate acceptance phase after the browser suites.
# This database is disposable; production rate limits stay unchanged.
docker exec "$db" psql -U life -d life -c 'DELETE FROM login_limits' >/dev/null
python3 - "$LIFE_E2E_URL" <<'PY'
import http.cookiejar
import json
import sys
import urllib.request

client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
base = sys.argv[1] + '/api/v1'
def request(path, data, method='POST', headers=None):
    with client.open(urllib.request.Request(base + path, data=json.dumps(data).encode(),
                     method=method, headers={'Content-Type': 'application/json', **(headers or {})})) as response:
        return json.load(response)
session = request('/auth/session', {'username': 'browser-test', 'password': 'synthetic-browser-password'})
headers = {'X-CSRF-Token': session['csrf_token']}
space = request('/workspaces', {'name': 'Sauvegarde filtres Tâches'}, headers=headers)
label = request(f"/workspaces/{space['id']}/labels", {'name': 'Reprise'}, headers=headers)
agenda = request('/agenda/view', {
    'search': 'Reprise après restauration', 'workspace_id': space['id'],
    'priority': 2, 'label_id': label['id'],
}, 'PUT', headers)
assert agenda['search'] == 'Reprise après restauration' and agenda['priority'] == 2
# Calendar references and a moved occurrence survive with both apps disabled.
from uuid import uuid4
request('/applications/agenda', {'enabled': True}, 'PUT', headers)
linked_task = request('/tasks', {'workspace_id': space['id'], 'title': 'Calendar restore task'}, headers=headers)
block = request('/agenda/entries', {
    'id': str(uuid4()), 'title': 'Calendar restore fixture', 'kind': 'work',
    'date': '2026-03-23', 'start_time': '09:00', 'end_time': '11:00',
    'timezone': 'Europe/Paris', 'recurrence': {'frequency': 'weekly', 'weekdays': [0]},
    'task_ids': [linked_task['id']],
}, headers=headers)
request('/agenda/entries/' + block['id'] + '/occurrences/2026-03-23', {
    'expected_version': block['version'], 'title': block['title'], 'kind': 'work',
    'date': '2026-03-24', 'start_time': '14:00', 'end_time': '16:00', 'timezone': 'Europe/Paris',
}, 'PUT', headers)
request('/applications/agenda', {'enabled': False}, 'PUT', headers)
result = request('/applications/tasks', {'enabled': False}, 'PUT', {'X-CSRF-Token': session['csrf_token']})
assert result['enabled'] is False
preferences = request('/preferences', {'locale': 'en'}, 'PUT', {'X-CSRF-Token': session['csrf_token']})
assert preferences['locale'] == 'en'
request('/applications/life_ai', {'enabled': True}, 'PUT', headers)
assistant_settings = request('/assistant/settings', {
    'provider': 'openai', 'model': 'synthetic-model',
    'api_token': 'synthetic-provider-token-for-backup',
}, 'PUT', headers)
assert assistant_settings['configured'] and 'api_token' not in assistant_settings
request('/assistant/conversations', {'title': 'Assistant restore fixture'}, headers=headers)
request('/assistant/memories', {
    'content': 'I work on a synthetic restoration project.', 'category': 'projects',
}, headers=headers)
# Notes fixtures exercise links, history, preferences, images and disabled preservation.
from uuid import uuid4
request('/applications/notes', {'enabled': True}, 'PUT', headers)
image = request('/notes/images', {'id': str(uuid4()), 'data': 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGOMbs9nIAUwkaR6VMOohiGlAQA5pgFx3LAu4wAAAABJRU5ErkJggg=='}, headers=headers)
child = request('/notes/pages', {'id': str(uuid4()), 'title': 'Notes restore child'}, headers=headers)
page = request('/notes/pages', {'id': str(uuid4()), 'title': 'Notes restore fixture',
    'favorite': True, 'tags': ['Restoration'], 'content': {'type': 'doc', 'content': [
        {'type': 'paragraph', 'content': [{'type': 'text', 'text': 'A preserved reference',
            'marks': [{'type': 'link', 'attrs': {'href': '/notes?page=' + child['id']}}]}]},
        {'type': 'image', 'attrs': {'src': image['src'], 'alt': 'Synthetic backup image'}},
        {'type': 'kanban', 'attrs': {'columns': [
            {'id': 'todo', 'title': 'To do', 'cards': []},
            {'id': 'done', 'title': 'Done', 'cards': [{'id': 'card', 'text': 'Preserved card\nOne text'}]}
        ]}}
    ]}}, headers=headers)
request('/notes/pages/' + child['id'] + '/location', {
    'expected_version': child['version'], 'parent_id': page['id']}, 'PUT', headers)
request('/notes/pages/' + page['id'] + '/archive', {
    'expected_version': page['version'], 'archived': True}, 'PUT', headers)
request('/applications/notes', {'enabled': False}, 'PUT', headers)
PY

# Read-only runtime, real parsers and HTTP admission; no paid provider is contacted.
python3 scripts/test-assistant-sources.py "$LIFE_E2E_URL" "$temporary/source-fixtures.json"

# Persist interrupted work and successful receipts without contacting an AI provider.
docker run --rm -i --network "$network" -e LIFE_DATABASE_URL="$url" \
  -e LIFE_ASSISTANT_ENCRYPTION_KEYS="$assistant_test_key" \
  -v "$temporary/source-fixtures.json:/tmp/source-fixtures.json:ro" "$image" python - <<'PY'
import json
from datetime import timedelta
from pathlib import Path
from uuid import UUID, uuid4
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from life_app.core.config import get_settings
from life_app.core.database import utcnow
from life_app.apps.life_ai import models as m, sources, answers
from life_app.apps.life_ai.transcription_models import TranscriptionSettings
from life_app.platform.auth.models import LoginSession, User

engine = create_engine(get_settings().database_url.get_secret_value())
with Session(engine) as db, db.begin():
    user = db.scalar(select(User).where(User.username == 'browser-test'))
    conversation = db.scalar(select(m.Conversation).where(
        m.Conversation.user_id == user.id, m.Conversation.title == 'Assistant restore fixture'))
    source = m.Message(user_id=user.id, conversation_id=conversation.id, role='user',
                       content='I work on a synthetic restoration project.')
    reply = m.Message(user_id=user.id, conversation_id=conversation.id, role='assistant',
                      content='Synthetic partial response.', status='running')
    db.add_all([source, reply])
    db.flush()
    fixtures = json.loads(Path('/tmp/source-fixtures.json').read_text())
    attachment = db.get(m.Source, UUID(fixtures['txt']['id']))
    sources.attach_to_message([attachment], source)
    conversation.external_context = True
    # Ready drafts and erased originals remain, unfinished reservations are discarded on restore.
    sources.reserve(db, user, get_settings(), kind='file', name='restore-pending.txt')
    transcription = db.get(TranscriptionSettings, user.id)
    transcription.lease_id = uuid4()
    transcription.lease_until = utcnow() + timedelta(minutes=5)
    transcription.period_start = utcnow()
    transcription.requests = 3
    login = db.scalar(select(LoginSession).where(LoginSession.user_id == user.id).limit(1))
    run = m.Run(user_id=user.id, conversation_id=conversation.id, message_id=reply.id,
                request_id=uuid4(), request_hash='0' * 64, memory_version=1,
                session_hash=login.token_hash)
    db.add(run)
    db.flush()
    reply.run_id = run.id
    memory = db.scalar(select(m.Memory).where(m.Memory.user_id == user.id).limit(1))
    memory.source_conversation_id = conversation.id
    memory.source_message_id = source.id
    memory.source_excerpt = source.content
    for step, status in ((1, 'preview'), (2, 'complete')):
        db.add(m.Operation(user_id=user.id, run_id=run.id, step=step,
            application_id='tasks', action='synthetic', arguments={'example': True},
            argument_hash=str(step) * 64, status=status, result={'saved': status == 'complete'}))
    card_id = str(uuid4())
    reply.snippets = [{'id': card_id, 'application_id': 'tasks', 'kind': 'list_tasks',
        'schema_version': 1, 'phase': 'result',
        'data': {'title': 'Synthetic restoration card', 'read_only': True,
                 'entity': {'items': [], 'total': 0}}}]
    linked = answers.validate({'blocks': [{'text': reply.content,
        'application_id': 'tasks', 'snippet_ids': [card_id]}]}, reply.snippets)
    reply.answer_blocks = [block.model_dump(mode='json') for block in linked.blocks]
    db.add(m.RunEvent(run_id=run.id, sequence=1, data={'type': 'status', 'text': 'Synthetic'}))
engine.dispose()
PY

# Restore into a separate throwaway database; never destroy the source under test.
echo 'Vérification de la restauration transactionnelle…'
docker exec "$db" pg_dump -U life -d life -Fc --no-owner --no-privileges >"$temporary/life.dump"
docker exec "$db" createdb -U postgres --owner life life_restored
docker exec "$db" psql -U life -d life_restored -c 'CREATE TABLE obsolete_data (id integer)' >/dev/null
cat scripts/restore-prefix.sql >"$temporary/restore.sql"
docker exec -i "$db" pg_restore --file=- --clean --if-exists --no-owner --no-privileges <"$temporary/life.dump" >>"$temporary/restore.sql"
cat scripts/restore-suffix.sql >>"$temporary/restore.sql"
docker exec -i "$db" psql -U life -d life_restored --single-transaction --set ON_ERROR_STOP=1 <"$temporary/restore.sql" >"$temporary/restore.log" 2>&1 || { cat "$temporary/restore.log" >&2; exit 1; }
source_count=$(docker exec "$db" psql -U life -d life -Atc 'SELECT count(*) FROM task_events')
restored_count=$(docker exec "$db" psql -U life -d life_restored -Atc 'SELECT count(*) FROM task_events')
[[ "$source_count" -gt 0 && "$source_count" == "$restored_count" ]]
source_parents=$(docker exec "$db" psql -U life -d life -Atc 'SELECT id, parent_id FROM workspaces WHERE parent_id IS NOT NULL ORDER BY id')
restored_parents=$(docker exec "$db" psql -U life -d life_restored -Atc 'SELECT id, parent_id FROM workspaces WHERE parent_id IS NOT NULL ORDER BY id')
[[ -n "$source_parents" && "$source_parents" == "$restored_parents" ]]

# Vault originals, revisions, trash and metadata are covered by the same restored dump.
[[ $(docker exec "$db" psql -U life -d life -Atc 'SELECT count(*) FROM vault_documents') -gt 0 ]]
for vault_table in vault_folders vault_documents vault_revisions vault_events vault_preferences agenda_entries agenda_occurrences agenda_assignments; do
  vault_query="SELECT md5(string_agg(row_to_json(t)::text, '' ORDER BY row_to_json(t)::text)) FROM $vault_table t"
  vault_source=$(docker exec "$db" psql -U life -d life -Atc "$vault_query")
  vault_restored=$(docker exec "$db" psql -U life -d life_restored -Atc "$vault_query")
  [[ "$vault_source" == "$vault_restored" ]]
done

# Compare actual saved preferences, including the account language.
users_query="SELECT string_agg(id::text || theme || locale, ',' ORDER BY id) FROM users"
source_users=$(docker exec "$db" psql -U life -d life -Atc "$users_query")
restored_users=$(docker exec "$db" psql -U life -d life_restored -Atc "$users_query")
[[ -n "$source_users" && "$source_users" == "$restored_users" ]]
[[ $(docker exec "$db" psql -U life -d life_restored -Atc "SELECT locale FROM users WHERE username='browser-test'") == en ]]
agenda_query="SELECT string_agg(user_id::text || settings::text, ',' ORDER BY user_id) FROM agenda_preferences"
source_agenda=$(docker exec "$db" psql -U life -d life -Atc "$agenda_query")
restored_agenda=$(docker exec "$db" psql -U life -d life_restored -Atc "$agenda_query")
[[ -n "$source_agenda" && "$source_agenda" == "$restored_agenda" ]]
applications_query="SELECT string_agg(user_id::text || application_id || enabled::text || updated_at::text, ',' ORDER BY user_id, application_id) FROM application_preferences"
source_applications=$(docker exec "$db" psql -U life -d life -Atc "$applications_query")
restored_applications=$(docker exec "$db" psql -U life -d life_restored -Atc "$applications_query")
[[ -n "$source_applications" && "$source_applications" == "$restored_applications" ]]
[[ $(docker exec "$db" psql -U life -d life_restored -Atc 'SELECT count(*) FROM application_preferences WHERE NOT enabled') -gt 0 ]]
recurrence_query="SELECT string_agg(id::text || recurrence::text || recurrence_completed::text || due_date::text, ',' ORDER BY id) FROM tasks WHERE recurrence IS NOT NULL"
source_recurrence=$(docker exec "$db" psql -U life -d life -Atc "$recurrence_query")
restored_recurrence=$(docker exec "$db" psql -U life -d life_restored -Atc "$recurrence_query")
[[ -n "$source_recurrence" && "$source_recurrence" == "$restored_recurrence" ]]
# Both kinds of competition date must be present in the dump acceptance fixture.
for sport_table in sport_workouts sport_sessions; do
  [[ $(docker exec "$db" psql -U life -d life_restored -Atc "SELECT count(*) FROM $sport_table WHERE competition_date IS NOT NULL") -gt 0 ]]
done
# Compare every persisted Sport field, including session snapshots, scores and recovery dates.
for sport_table in sport_exercises sport_workouts sport_sessions sport_measurements sport_settings; do
  sport_query="SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) FROM $sport_table t"
  source_sport=$(docker exec "$db" psql -U life -d life -Atc "$sport_query")
  restored_sport=$(docker exec "$db" psql -U life -d life_restored -Atc "$sport_query")
  [[ "$source_sport" != '[]' && "$source_sport" == "$restored_sport" ]]
done
# Compare every Notes byte, page, owner link, preference and immutable revision.
for notes_table in notes_workspaces notes_pages notes_links notes_images notes_revisions; do
  notes_query="SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) FROM $notes_table t"
  source_notes=$(docker exec "$db" psql -U life -d life -Atc "$notes_query")
  restored_notes=$(docker exec "$db" psql -U life -d life_restored -Atc "$notes_query")
  [[ "$source_notes" != '[]' && "$source_notes" == "$restored_notes" ]]
done
if docker exec "$db" psql -U life -d life_restored --set ON_ERROR_STOP=1 -c "UPDATE notes_revisions SET reason = 'rewritten'" >"$temporary/notes-immutable-check" 2>&1; then
  echo 'Notes history must remain immutable after restoration' >&2
  exit 1
fi
# Compare all Tracking definitions, source snapshots, corrections and settings.
for tracking_table in tracking_trackers tracking_definitions tracking_entries tracking_entry_revisions tracking_settings; do
  tracking_query="SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) FROM $tracking_table t"
  source_tracking=$(docker exec "$db" psql -U life -d life -Atc "$tracking_query")
  restored_tracking=$(docker exec "$db" psql -U life -d life_restored -Atc "$tracking_query")
  [[ "$source_tracking" != '[]' && "$source_tracking" == "$restored_tracking" ]]
done
# OKR parent links, targets, dates, immutable quarterly snapshots and timezone survive intact.
for okr_table in okr_objectives okr_events okr_settings; do
  okr_query="SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) FROM $okr_table t"
  source_okr=$(docker exec "$db" psql -U life -d life -Atc "$okr_query")
  restored_okr=$(docker exec "$db" psql -U life -d life_restored -Atc "$okr_query")
  [[ "$source_okr" != '[]' && "$source_okr" == "$restored_okr" ]]
done
# Free shopping items are real persisted data, independent of the ingredient catalogue.
[[ $(docker exec "$db" psql -U life -d life_restored -Atc 'SELECT count(*) FROM recipes_list_items WHERE ingredient_id IS NULL AND name IS NOT NULL AND normalized_name IS NOT NULL') -gt 0 ]]
# All recipe quantities, purchase states, templates, ingredients and history survive intact.
[[ $(docker exec "$db" psql -U life -d life_restored -Atc "SELECT count(*) FROM recipes_recipes WHERE jsonb_array_length(sections) > 0") -gt 0 ]]
for wealth_table in wealth_portfolios wealth_types wealth_items wealth_reports; do
  wealth_query="SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) FROM $wealth_table t"
  source_wealth=$(docker exec "$db" psql -U life -d life -Atc "$wealth_query")
  restored_wealth=$(docker exec "$db" psql -U life -d life_restored -Atc "$wealth_query")
  [[ "$source_wealth" != '[]' && "$source_wealth" == "$restored_wealth" ]]
done
if docker exec "$db" psql -U life -d life_restored --set ON_ERROR_STOP=1 -c "UPDATE wealth_reports SET note = 'rewritten'" >"$temporary/wealth-immutable-check" 2>&1; then
  echo 'Wealth history must remain immutable after restoration' >&2
  exit 1
fi
for recipes_table in recipes_ingredients recipes_recipes recipes_recipe_items recipes_lists recipes_list_items recipes_events recipes_web_import_receipts; do
  recipes_query="SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) FROM $recipes_table t"
  source_recipes=$(docker exec "$db" psql -U life -d life -Atc "$recipes_query")
  restored_recipes=$(docker exec "$db" psql -U life -d life_restored -Atc "$recipes_query")
  [[ "$source_recipes" != '[]' && "$source_recipes" == "$restored_recipes" ]]
done
# Progression preferences, first confirmations, rewards and import markers survive intact.
for progression_table in progression_settings progression_activity progression_rewards progression_imports; do
  progression_query="SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) FROM $progression_table t"
  source_progression=$(docker exec "$db" psql -U life -d life -Atc "$progression_query")
  restored_progression=$(docker exec "$db" psql -U life -d life_restored -Atc "$progression_query")
  [[ "$source_progression" != '[]' && "$source_progression" == "$restored_progression" ]]
done
# Assistant data survives except for intentionally interrupted runs and invalidated previews.
for assistant_table in assistant_settings assistant_conversations assistant_messages assistant_memories assistant_runs assistant_operations assistant_run_events assistant_sources assistant_transcription_settings; do
  expected_expression='to_jsonb(t)'
  assistant_filter=''
  case "$assistant_table" in
    assistant_messages) expected_expression="CASE WHEN status = 'running' THEN to_jsonb(t) || '{\"status\":\"interrupted\"}'::jsonb ELSE to_jsonb(t) END" ;;
    assistant_runs) expected_expression="CASE WHEN status = 'running' THEN to_jsonb(t) || '{\"status\":\"interrupted\",\"cancelled\":true}'::jsonb ELSE to_jsonb(t) END" ;;
    assistant_operations) expected_expression="CASE WHEN status = 'preview' THEN to_jsonb(t) || '{\"status\":\"failed\"}'::jsonb ELSE to_jsonb(t) END" ;;
    assistant_sources) assistant_filter='WHERE message_id IS NOT NULL OR data IS NOT NULL OR removed_at IS NOT NULL' ;;
    assistant_transcription_settings) expected_expression="to_jsonb(t) || '{\"lease_id\":null,\"lease_until\":null}'::jsonb" ;;
  esac
  assistant_order=id
  if [[ "$assistant_table" == assistant_settings || "$assistant_table" == assistant_transcription_settings ]]; then assistant_order=user_id; fi
  source_assistant=$(docker exec "$db" psql -U life -d life -Atc "SELECT coalesce(jsonb_agg($expected_expression ORDER BY $assistant_order), '[]'::jsonb) FROM $assistant_table t $assistant_filter")
  restored_assistant=$(docker exec "$db" psql -U life -d life_restored -Atc "SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY $assistant_order), '[]'::jsonb) FROM $assistant_table t")
  [[ "$source_assistant" != '[]' && "$source_assistant" == "$restored_assistant" ]]
done
[[ $(docker exec "$db" psql -U life -d life_restored -Atc 'SELECT count(*) FROM login_sessions') == 0 ]]
[[ -z $(docker exec "$db" psql -U life -d life_restored -Atc "SELECT to_regclass('public.obsolete_data')") ]]
docker exec "$db" psql -U life -d life_restored -c 'CREATE TABLE rollback_marker (id integer)' >/dev/null
cp "$temporary/restore.sql" "$temporary/broken-restore.sql"
printf '\nSELECT 1 / 0;\n' >>"$temporary/broken-restore.sql"
if docker exec -i "$db" psql -U life -d life_restored --single-transaction --set ON_ERROR_STOP=1 <"$temporary/broken-restore.sql" >"$temporary/rollback-check" 2>&1; then
  echo 'Une restauration erronée doit échouer.' >&2
  exit 1
fi
[[ $(docker exec "$db" psql -U life -d life_restored -Atc "SELECT to_regclass('public.rollback_marker')") == rollback_marker ]]
[[ $(docker exec "$db" psql -U life -d life_restored -Atc 'SELECT count(*) FROM task_events') == "$source_count" ]]
[[ $(docker exec "$db" psql -U postgres -d life -Atc "SELECT rolsuper FROM pg_roles WHERE rolname = 'life'") == f ]]
url="postgresql+psycopg://life:synthetic-application-password@$db:5432/life_restored"
echo 'Vérification des migrations et de l’immuabilité après restauration…'
run_app life migrate
run_app life rotate-assistant-key browser-test --dry-run
run_app python -c '
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from life_app.core.config import get_settings
from life_app.platform.assistant import credentials
from life_app.apps.life_ai.models import AssistantSettings, Conversation, Source
from life_app.apps.life_ai.transcription_models import TranscriptionSettings
from life_app.platform.auth.models import User
from life_app.main import create_app
from fastapi.testclient import TestClient
import hashlib
settings = get_settings()
engine = create_engine(settings.database_url.get_secret_value())
with Session(engine) as db:
    user = db.scalar(select(User).where(User.username == "browser-test"))
    assert credentials.decrypt(settings, db.get(AssistantSettings, user.id)) == "synthetic-provider-token-for-backup"
    transcription = db.get(TranscriptionSettings, user.id)
    assert credentials.decrypt(settings, transcription) == "synthetic-transcription-token-for-backup"
    assert transcription.lease_id is None and transcription.lease_until is None
    assert transcription.requests == 3 and not transcription.use_chat_provider
    conversation = db.scalar(select(Conversation).where(
        Conversation.user_id == user.id, Conversation.title == "Assistant restore fixture"))
    assert conversation.external_context is True
    rows = list(db.scalars(select(Source).where(Source.user_id == user.id)))
    assert not any(row.name == "restore-pending.txt" for row in rows)
    imported = [row for row in rows if row.name in {
        "restore-source.txt", "restore-source.png", "restore-source.pdf"}]
    assert len(imported) == 3
    expected = {}
    for row in imported:
        assert hashlib.sha256(row.data).hexdigest() == row.sha256
        expected[str(row.id)] = row.data
    assert any(row.message_id is None for row in imported)
    assert any(row.message_id is not None for row in imported)
    removed = next(row for row in rows if row.name == "restore-removed.txt")
    assert removed.removed_at is not None and removed.data is None and removed.extracted_text is None
    removed_id = str(removed.id)
engine.dispose()
with TestClient(create_app(settings), base_url=str(settings.public_base_url)) as client:
    login = client.post("/api/v1/auth/session", json={
        "username": "browser-test", "password": "synthetic-browser-password"})
    assert login.status_code == 200, login.text
    assert client.get("/api/v1/notes/state").status_code == 403
    headers = {"X-CSRF-Token": login.json()["csrf_token"]}
    assert client.get('/api/v1/agenda/occurrences?since=2026-03-23&until=2026-03-30').status_code == 403
    assert client.put('/api/v1/applications/agenda', json={'enabled': True}, headers=headers).status_code == 200
    restored_calendar = client.get('/api/v1/agenda/occurrences?since=2026-03-23&until=2026-03-30').json()
    block = next(o for o in restored_calendar['items'] if o['title'] == 'Calendar restore fixture' and o['key'] == '2026-03-23')
    assert block['date'] == '2026-03-24' and block['start_time'] == '14:00:00'
    assert block['exception'] and block['assignments'][0]['state'] == 'unavailable'
    next_block = next(o for o in restored_calendar['items'] if o['series']['id'] == block['series']['id'] and o['key'] == '2026-03-30')
    assert next_block['assignments'] == []
    assert client.put('/api/v1/applications/tasks', json={'enabled': True}, headers=headers).status_code == 200
    live_block = client.get('/api/v1/agenda/entries/' + block['series']['id'] + '/occurrences/2026-03-23').json()
    assert live_block['assignments'][0]['resource']['title'] == 'Calendar restore task'
    assert live_block['assignments'][0]['resource']['completed'] is False
    assert client.put("/api/v1/applications/notes", json={"enabled": True}, headers=headers).status_code == 200
    notes = client.get("/api/v1/notes/state").json()
    root = next(p for p in notes["pages"] if p["title"] == "Notes restore fixture")
    assert root["effective_archived"] and root["favorite"] and root["tags"] == ["Restoration"]
    restored = client.put("/api/v1/notes/pages/" + root["id"] + "/archive", headers=headers,
        json={"expected_version": root["version"], "archived": False})
    assert restored.status_code == 200
    note = restored.json()
    assert note["content"]["content"][2]["attrs"]["columns"] == [
        {"id": "todo", "title": "To do", "cards": []},
        {"id": "done", "title": "Done", "cards": [{"id": "card", "text": "Preserved card\nOne text"}]},
    ]
    image = client.get(note["content"]["content"][1]["attrs"]["src"])
    assert image.status_code == 200 and image.headers["content-type"] == "image/webp"
    revisions = client.get("/api/v1/notes/pages/" + root["id"] + "/revisions").json()
    assert len(revisions) >= 3
    child = next(p for p in notes["pages"] if p["title"] == "Notes restore child")
    assert child["parent_id"] == root["id"]
    assert client.get("/api/v1/notes/pages/" + child["id"]).json()["backlinks"][0]["id"] == root["id"]
    for id, data in expected.items():
        response = client.get(f"/api/v1/assistant/sources/{id}/content")
        assert response.status_code == 200 and response.content == data
        assert response.headers["Content-Disposition"].startswith("attachment;")
    assert client.get(f"/api/v1/assistant/sources/{removed_id}/content").status_code == 410
'
if docker exec "$db" psql -U life -d life_restored --set ON_ERROR_STOP=1 -c "UPDATE task_events SET kind = 'updated'" >"$temporary/immutable-check" 2>&1; then
  echo 'Le journal restauré doit rester immuable.' >&2
  exit 1
fi
if docker exec "$db" psql -U life -d life_restored --set ON_ERROR_STOP=1 -c "UPDATE progression_rewards SET xp = xp + 1" >"$temporary/progression-immutable-check" 2>&1; then
  echo 'Le journal de progression restauré doit rester immuable.' >&2
  exit 1
fi
if docker exec "$db" psql -U life -d life_restored --set ON_ERROR_STOP=1 -c "UPDATE okr_events SET kind = 'updated'" >"$temporary/okr-immutable-check" 2>&1; then
  echo 'Le journal OKR restauré doit rester immuable.' >&2
  exit 1
fi
if docker exec "$db" psql -U life -d life_restored --set ON_ERROR_STOP=1 -c "UPDATE recipes_events SET kind = 'list_updated'" >"$temporary/recipes-immutable-check" 2>&1; then
  echo 'Le journal Recettes restauré doit rester immuable.' >&2
  exit 1
fi
printf 'Image, navigateur, rôle PostgreSQL et restauration vérifiés (%s événements conservés).\n' "$source_count"
