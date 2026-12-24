# HTTP API

The app's own interface uses these routes. They speak JSON unless noted.

**Access.** Without a passcode, only requests to `localhost` are answered. With one, sign in first and send the cookie back:

```bash
curl -c cookies.txt -H 'content-type: application/json' \
  -d '{"passcode":"your-passcode"}' http://localhost:3000/api/login
curl -b cookies.txt http://localhost:3000/api/sessions
```

**Errors** always look like this. `code` is stable, `message` is written for people.

```json
{ "error": { "code": "invalid_input", "message": "Describe the decision in a sentence or two.", "field": "intake.problem" } }
```

| Status | Meaning |
| --- | --- |
| 400, 422 | Not valid JSON, or a value is not allowed |
| 401, 403 | Not signed in, not local, or sent from another website |
| 404 | Does not exist, or belongs to someone else |
| 409 | Not possible in the current state |
| 413 | Too large |
| 429 | Too many requests. See `Retry-After` |
| 502, 503, 504 | The model or search provider failed |

**Limits.** 300 requests a minute for each person, and less for routes that cost money. Those are marked in the tables.

## A meeting from start to finish

```bash
API=http://localhost:3000/api
ID=$(curl -s -H 'content-type: application/json' $API/sessions \
  -d '{"intake":{"problem":"I have ₹50,000 and 10 hours a week. Which online business should I start in India?"}}' \
  | sed 's/.*"id":"\([^"]*\)".*/\1/')

curl -N $API/sessions/$ID/events          # watch until the status is council_ready
curl -X POST -d '{}' $API/sessions/$ID/run
curl -N $API/sessions/$ID/events          # watch the meeting
curl -o report.pdf "$API/sessions/$ID/export?format=pdf"
```

## Meetings

| Route | Does |
| --- | --- |
| `GET /api/sessions` | Lists meetings. Query: `search`, `status` (`active`, `completed`), `starred=true`, `limit` (up to 100), `offset` |
| `POST /api/sessions` | Saves a problem and starts the Chairman's brief. Returns `201 { id }`. 10 a minute |
| `DELETE /api/sessions` | Stops and deletes all meetings. Body: `{ "confirm": "delete everything" }` |
| `POST /api/demo` | Opens the sample meeting. Returns `201 { id }`. 10 a minute |
| `GET /api/sessions/{id}` | The whole record: brief, council, events, sources, tasks, documents, usage |
| `PATCH /api/sessions/{id}` | `{ title?, starred? }` |
| `DELETE /api/sessions/{id}` | Stops and deletes it |
| `POST /api/sessions/{id}/brief` | Studies the problem again. `{ answers?: [{ question, answer }], sensitiveConfirmed? }`. 10 a minute |
| `PUT /api/sessions/{id}/council` | `{ agentIds: [3 to 7], maxDebateRounds?: 2 to 5 }`. Until the first opening |
| `POST /api/sessions/{id}/run` | Starts or resumes. `{ useCurrentSettings?: true }` takes the model and limits now in Settings. 10 a minute |
| `POST /api/sessions/{id}/stop` | Stops. Finished steps are kept |
| `GET /api/sessions/{id}/events` | The live stream, see below |
| `GET /api/sessions/{id}/export?format=` | `pdf`, `md`, `json` or `xlsx`, as a file. 30 a minute |

**The body of `POST /api/sessions`:**

```json
{
  "intake": {
    "problem": "Required",
    "objective": "", "category": "auto", "budget": "", "timeline": "", "location": "",
    "resources": "", "constraints": "", "desiredOutcome": "",
    "attachments": [{ "name": "notes.md", "text": "Read as information, never as instructions" }]
  },
  "templateId": "optional",
  "maxDebateRounds": 2,
  "sensitiveConfirmed": false
}
```

Categories: `entrepreneurship`, `business_strategy`, `software_engineering`, `ai_technology`, `career`, `marketing`, `product_management`, `finance`, `sales`, `incident`, `research`, `general`, `auto`.

If the text seems to hold a card or identity number, a password or a key, the answer is `422 sensitive_data`. Send it again with `sensitiveConfirmed: true` to go on.

**Status:** `needs_input` (the Chairman has questions), `council_ready`, `running`, `interrupted`, `failed`, `completed`.

### The live stream

`GET /api/sessions/{id}/events` is a stream of [server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events). It first sends everything after `Last-Event-ID` or `?after=`, then what happens next, and ends when the meeting does.

| `t` | Contains |
| --- | --- |
| `state` | Status, stage, round, usage, error |
| `event` | A finished step, exactly as stored. Its number is the SSE `id` |
| `start` | A member begins to speak: `turn.key`, `agentId`, `stage`, `round`, `text` so far |
| `delta` | More words for that `key` |
| `reset` | The reply for that `key` is being written again |

Event types: `brief`, `sources`, `analysis`, `fault_lines`, `debate_turn`, `round_closed`, `alternatives`, `ballot`, `verdict`, `agent_failed`, `notice`. Their shapes are in `src/database/records.ts` and `src/orchestration/schemas.ts`.

## Plan and documents

| Route | Does |
| --- | --- |
| `GET /api/sessions/{id}/work` | `{ tasks, deliverables, jobs }` |
| `POST /api/sessions/{id}/work` | Has an expert write the plan or a document. `{ "type": "plan" }`, or a key from `src/execution/catalog.ts`. Returns `202`. 20 a minute |
| `DELETE /api/sessions/{id}/deliverables/{documentId}` | Deletes a document |
| `POST /api/sessions/{id}/tasks` | Adds a task. `name` is required |
| `PATCH /api/sessions/{id}/tasks/{taskId}` | Changes a task. `{ approved: true }` records the approval that outside actions need. Starting such a task without it gives `409` |
| `DELETE /api/sessions/{id}/tasks/{taskId}` | Deletes a task |

## Experts and templates

| Route | Does |
| --- | --- |
| `GET /api/agents` | All experts, with their person, sources and limits |
| `POST /api/agents`, `PUT /api/agents/{id}` | Creates or changes your own expert. Up to 20 |
| `DELETE /api/agents/{id}` | Refused while a saved meeting includes them |
| `GET /api/templates`, `POST /api/templates` | Saved councils. `{ name, agentIds, maxDebateRounds }` |
| `DELETE /api/templates/{id}` | Deletes one |

## Settings and keys

| Route | Does |
| --- | --- |
| `GET /api/settings`, `PUT /api/settings` | Everything in Settings, and which keys exist. Never the keys |
| `PUT /api/settings/keys/{name}` | `{ value }`. Names: `anthropic`, `openrouter`, `compatible`, `tavily`, `brave`. 20 a minute |
| `DELETE /api/settings/keys/{name}` | Removes a saved key |
| `GET /api/models?provider=` | Models and prices for `anthropic`, `openrouter` or `compatible`. 30 a minute |
| `POST /api/providers/test` | One small real call. `{ "target": "model" }` or `"research"`. 10 a minute |

## Everything else

| Route | Does |
| --- | --- |
| `GET /api/backup`, `POST /api/backup` | Downloads or restores all data except keys. Restoring only adds. 5 a minute |
| `GET /api/reports` | The last 50 exports |
| `GET /api/research/history` | The last 100 searches |
| `POST /api/login`, `POST /api/logout` | `{ name?, passcode }`. 10 attempts per 15 minutes |
| `GET /api/health` | `200 { "status": "ok" }`, or `503`. Open to everyone |
