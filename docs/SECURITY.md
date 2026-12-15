# Security and operations

## Deployment boundary

The bundled Compose stack is a local evaluation environment. The database uses an internal Docker network. The application binds to loopback port 8410. The optional development overlay also publishes PostgreSQL on loopback. Demo mode exposes a simulated administrator to local clients. Anyone with access to that port can change or reset the demo. Keep it private and use only fictitious data.

The database records its mode at initialization. Startup refuses to switch an existing database between demo and live. Use a separate deployment, database, volume and secret set for live traffic. Set `PULSE_MODE=live` explicitly. Live startup requires configured users. Demo delivery is always simulated. The standard demo provider runs locally.

## Access control

Provision users through the server environment. Generate a different high-entropy secret for each person or service. The following command generates a token and its SHA-256 digest locally. Store the token in a secret manager and place only the digest in the user list.

```sh
python3 -c 'import hashlib, secrets; token = secrets.token_urlsafe(32); print(token, hashlib.sha256(token.encode()).hexdigest(), sep="\n")'
```

Set `PULSE_USERS` to a JSON array shaped like this example. Replace the placeholder before startup.

```json
[
  {
    "name": "Workspace owner",
    "role": "admin",
    "projects": [],
    "digest": "<64 lowercase hexadecimal characters>"
  }
]
```

| Role | Scope |
| --- | --- |
| admin | All projects, unassigned events, contacts, settings and human decisions |
| manager | Assigned projects, contacts, edits, decisions and operational work |
| editor | Assigned projects, documents and tasks. Cannot approve or implicitly dismiss a pending review |
| viewer | Read-only access to assigned projects |
| intake | Trusted workspace-wide message submission. No dashboard or approval access |

Live users enter their token in the browser. The client keeps it in memory until reload. Rotate tokens through server configuration and restart the deployment. Set `PULSE_HOSTS` to the allowed hostnames and include `127.0.0.1` for the container health check. Use TLS and a trusted proxy that preserves the original scheme and host. Configure request limits and rate limits at the gateway.

## Inference and documents

The guided case tracks local state in memory. Its checkbox controls a simulation only and cannot authorize backend activity. The standalone HTML file contains a synthetic snapshot. It has no mailbox connection, credentials or delivery capability. Generate it only from the isolated test database. Do not distribute exports of real workspaces.

The local simulation defaults to offline processing. Setting both `PULSE_DEMO_AI=yes` and `OPENAI_API_KEY` enables the optional `POST /api/demo/analyze` route. The UI offers an explicit choice for each custom message. That route sends the subject and body to OpenAI for classification. Retrieval, drafts and receipts remain local. Anyone who can reach the demo endpoint can invoke it when enabled, so keep it on loopback and use only synthetic inputs. Leave the option disabled to avoid external requests and provider costs.

The local provider uses deterministic German rules. Its date parser supports numeric German and ISO dates plus simple relative expressions. Confirm ambiguous dates manually. With `PULSE_PROVIDER=openai` and `OPENAI_API_KEY` in a live deployment, message subjects and bodies, draft templates, relevant correspondence, document text and search queries may be processed by the external provider. Review data handling before enabling it. Set `OPENAI_MODEL` to an available model supporting structured output. Re-index documents when changing the embedding provider.

Messages and documents are untrusted data. The provider has no tools or access to permission settings. The server validates structured observations and draft text, looks up approved destinations and enforces workflow transitions. Retrieval filters by project and embedding model. React renders plain text. A malicious input can still influence draft wording. Reviewers must check facts, recipients, commitments and confidential content before approval. There is no attachment forwarding or autonomous contract signature.

## Delivery and recovery

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `SMTP_FROM` on the live server. The adapter uses implicit TLS, normally on port 465. An approval first records a queued action in the same transaction as the decision. A worker checks every five seconds and commits a claim before SMTP submission. Successful submission records the receipt and updates a waiting task. Delivery to the final inbox is outside the application.

If the SMTP result is ambiguous, the action is marked `uncertain`. A process crash after claiming may leave it in `sending`. Neither state is retried automatically. Compare the recipient, subject, timestamp and server logs with the provider before any manual reconciliation. The MVP has no automated recovery screen for those states. Observe the queue and scheduler timestamp during operation.

## Production checklist

- Keep migration credentials separate from the application login. The Compose migration service provisions the restricted pulse_app role. Only demo deployments grant that role permission to truncate simulation data and advance the clock. The native development server runs migrations itself and uses the database owner by default.
- Put deployment secrets in an appropriate secret store. Keep local environment files and raw tokens out of source control and build contexts.
- Configure trusted sender verification and mailbox permissions at the inbound gateway. Never rely on a display name as proof of identity.
- Define retention, encryption, backup restoration and incident response procedures for messages, documents, embeddings and logs. The audit table is application-managed and has no independent tamper-proof archive.
- Validate the selected provider, SMTP test tenant, optional workflow, authentication, failure recovery and expected load. The workspace lock serializes writes, including provider calls. The current snapshot API is sized for a pilot.
