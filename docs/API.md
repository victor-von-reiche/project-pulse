# HTTP API and optional orchestration

The default base URL is `http://127.0.0.1:8410`. Use JSON for request bodies. The schema is available at [OpenAPI](http://127.0.0.1:8410/openapi.json). The optional [interactive API explorer](http://127.0.0.1:8410/docs) is enabled in demo mode and loads Swagger UI assets from a CDN. The application itself does not depend on those assets.

Live clients provide an `Authorization: Bearer <token>` header. Project membership is checked on the server. An administrator can use every route.

| Method and path | Purpose | Additional permitted roles |
| --- | --- | --- |
| GET /health | Database readiness | Public |
| GET /api/state | Authorized portfolio, work, rules and activity snapshot | Manager, editor, viewer |
| POST /api/messages | Ingest a trusted gateway event | Intake |
| POST /api/messages/{mid}/assign/{pid} | Resolve a pending project assignment | None |
| POST /api/actions/{aid} | Save, approve, reject or defer a draft | Manager |
| POST /api/projects | Register a project | None |
| PUT /api/projects/{pid} | Confirm phase, progress, owner and type | Manager |
| POST /api/projects/{pid}/contacts | Register a verified recipient | Manager |
| POST /api/projects/{pid}/documents | Index a title and plain-text body | Manager, editor |
| GET /api/projects/{pid}/search?q=... | Rank up to three project excerpts | Manager, editor, viewer |
| POST /api/projects/{pid}/tasks | Add a task and optional waiting condition | Manager, editor |
| POST /api/tasks/{tid}/complete | Complete work and cancel pending drafts | Manager, editor without pending drafts |
| PUT /api/rules | Set reminder limits, intervals and escalation delay | None |
| POST /api/demo/scenario/{index} | Inject one of eight cases, indexed 0 through 7 | Demo only |
| POST /api/demo/analyze | Submit a fictional intake event for optional OpenAI classification | Demo only, opt-in required |
| POST /api/demo/advance/{days} | Advance 1, 7, 14 or 30 days | Demo only |
| POST /api/demo/reset | Replace the demo dataset | Demo only |

Use `GET /api/state?project_id=123` to select one authorized project. The server filters each collection before applying the audit limit. The project snapshot excludes global simulation controls and user administration. Omitting the parameter returns the authorized portfolio. The offline preview filters its bundled synthetic records locally.

Projects accept optional `operator`, `megawatts`, `grid_budget` (whole euros), `latitude` and `longitude` fields. The coordinates use decimal degrees within the map extent. Message analysis stores the original budget in euros. Extracted `price` and `delta` are integer cents. The `percent` field uses percentage points. Changing a project budget leaves historical observations intact.

## Exercise the workflow

Use this request only on a local simulation. The same event ID and message content return the original message ID on retry. A conflicting payload returns HTTP 409.

```sh
curl -fsS http://127.0.0.1:8410/api/demo/scenario/0 \
  -H 'Content-Type: application/json' \
  -d '{"event_id":"example-site-plan-1"}'
```

Open the matching inbox message and inspect its analysis. Follow its ID through `tasks.message_id` and `actions.task_id`. The current draft includes its recipient, text and version. Submit a decision with the version displayed to the reviewer.

```json
{
  "decision": "save",
  "body": "Reviewed message text",
  "version": 1
}
```

A save increments the version. An approval authorizes exactly the supplied body for the fixed recipient. A rejected or superseded draft cannot be approved. Concurrent edits return HTTP 409. Missing credentials return 401, denied access returns 403 and invalid payloads return 422.

For direct intake, POST `event_id`, `sender`, `subject` and plain-text `body` to `/api/messages`. An optional `reply_to_task` must come from verified thread metadata. Only a matching project, address and open waiting task can close that waiting condition. A correlated reply cancels outstanding reminders, including queued ones that have yet to be claimed. The task and its dependent work still need a substantive review. Without reliable correlation, keep it open for manual review. Never copy a task reference from untrusted free text.

## n8n workflow

Import [intake.json](../workflows/intake.json). The inactive workflow receives one verified email event and posts the normalized fields to Project Pulse. The backend owns validation, deduplication, retrieval, task creation, review, monitoring and delivery. The workflow never calls an approval endpoint.

1. Configure a separate inbound header credential on the webhook. Restrict its callers to the trusted gateway.
2. Point the HTTP node at an address reachable from the n8n host. The template uses Docker Desktop host forwarding. A native n8n process can use the loopback URL. Use HTTPS for live traffic.
3. Attach an HTTP Header Auth credential with the name `Authorization` and a dedicated intake bearer token. For an isolated local demo, set the outgoing node authentication to None.
4. Send an authenticated JSON request to the webhook with `message_id`, `from`, `subject` and `text`. Use a bare sender address and a stable, mailbox-scoped message ID. The node omits other fields.
5. Check the returned message ID in the inbox and approve the generated draft in the application. Replay the same payload to verify deduplication. Use the activity log to confirm the final receipt.

The export contains no credentials. Import, credential binding and execution against a real n8n instance remain deployment checks.
