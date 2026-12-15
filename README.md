# Project Pulse

**Eight agents handle routine project work. The team sees what needs a decision.**

A grid operator requests €1.2 million against a €650,000 budget. Project Pulse links the email to the right site, flags the €550,000 gap, blocks the investment step and prepares a request for alternatives. The project lead reviews the reply. The team shares the same record of what happened.

![Agent monitoring with completed work and an amber approval queue](docs/overview.png)

[**Try the offline demo**](docs/Project-Pulse.html) · [Run locally](#quick-start) · [Security](docs/SECURITY.md)

On GitHub, choose **Download raw file** and open the HTML file in a browser. Explore eight recorded cases with fictional data, in German. The preview is read-only and requires no account or API key.

- **Monitoring** shows work totals, each agent’s latest recorded action and pending approvals. Expand a row to inspect open work and its history.
- **Portfolio** lists the sites. Select one to focus the entire workspace on that project. Return to Portfolio to switch sites.
- **Communication Agent** highlights replies waiting for review. Approval authorizes one message. It leaves the underlying technical decision open.

## Follow one email through eight agents

Expand **Agentennetzwerk anzeigen** and select **Ablauf abspielen** to replay the recorded checks. Select a participating agent to inspect its evidence. Each case activates the checks it needs. A landowner's question about tractor access takes a different path from a cost overrun.

![Eight agents processing a fictional connection quote](docs/workflow.gif)

The agents are specialized steps in a shared workflow. The default simulation runs deterministic analysis, retrieval and drafting locally. Optional model inference uses the same validation and approval boundaries.

<details>
<summary><strong>See the four working views</strong> · Activity, grid map, human approval and time comparison</summary>

### What happened to each request?

Expand the Communication Agent to see replies awaiting approval and the messages behind them.

![Agent activity and evidence](docs/agents.png)

### Which sites need attention?

Filter the German portfolio by connection status and operator. Open the message behind an overrun.

![Grid conditions across fictional sites](docs/grid.png)

### What exactly will be sent?

Check the fixed recipient, edit the draft and decide. The local demo records a simulated receipt.

![Review a reply with the original email and project evidence](docs/approval.png)

### How much work could this remove?

The quote example models 35 minutes of manual work and five minutes of review. Change the task times and monthly volume to test the estimate. These assumptions still require validation against measured handling times.

![Adjustable model for one case](docs/impact.png)

</details>

## Quick start

Install Docker with Compose v2 or later. On macOS, double-click [start.command](start.command). On Linux or macOS, run the launcher from this directory.

```sh
./start.command
```

The launcher creates two separate local database passwords in an ignored file on first use, builds the application and waits for both services. Open [Project Pulse](http://127.0.0.1:8410) and select **Simulation starten**. The first build downloads images and dependencies. The running demo uses local assets and requires no API key, n8n instance or mailbox.

For a manual start, copy [.env.example](.env.example) to `.env` once, replace both example passwords with distinct random values of at least 24 characters and run `docker compose up --build --wait -d`. Keep those passwords for subsequent starts. The named PostgreSQL volume persists across `docker compose down` and restarts. Avoid deleting the volume if you need the data.

**Local simulation only.** The default workspace has one administrator and no sign-in screen. It is bound to the loopback interface. Use fictional information. The demo cannot send email. Resetting it replaces all demo records, including manual edits.

## Try a decision

1. Open **Entwurf prüfen** on the first case. Compare the quote with the project budget and check that the reply requests alternatives without accepting costs.
2. Edit the reply and choose **Freigeben & simulieren**. Open the project timeline to verify that the investment still depends on a completed review.
3. Start a land offer or an access objection under **Simulation starten**. Follow the questions and blocked work back to the original message.
4. Advance the clock by 14 days to inspect overdue items and follow-ups. Reset the demo from the simulation panel when finished.

[All eight scenarios](docs/DEMO.md) · [API and n8n](docs/API.md) · [Security and operations](docs/SECURITY.md) · [Design decisions and roadmap](docs/PLAN.md)

## Architecture

```mermaid
flowchart LR
    UI[React + TypeScript + Tailwind] --> API[FastAPI]
    Gateway[Verified mail gateway] --> N[Optional n8n]
    N --> API
    API --> Roles[Identity and project access]
    Roles --> Intake
    Intake --> Grid
    Grid --> Financial
    Financial --> Risk
    Intake --> Document
    Document --> Task
    Task --> Risk
    Task --> Communication
    Clock[APScheduler] --> Monitoring
    Monitoring --> Risk
    Monitoring --> Communication
    Intake --> Models[Demo or OpenAI provider]
    Communication --> Models
    Models --> Memory[(PostgreSQL + pgvector)]
    Task --> Memory
    Risk --> Memory
    Communication --> Draft[Pending review]
    Draft --> Review[Human decision]
    Roles --> Review
    Review --> Outbox[Approved outbox]
    Outbox --> Simulation[Local receipt in demo]
    Outbox --> SMTP[SMTP over TLS in live mode]
    Review --> Memory
```

| Agent | Responsibility | Boundaries |
| --- | --- | --- |
| Intake | Validates structured observations and checks sender and project references | Ambiguous events wait for an administrator |
| Grid | Classifies grid replies and records the relevant message | A positive reply still needs verification |
| Financial | Compares a single quoted amount with the stored budget | Missing or ambiguous amounts require manual review |
| Document | Retrieves related excerpts and checks titles against the request | A matching title cannot establish completeness or currency |
| Task | Persists requests, missing items, deadlines and dependent checks | A repeated event ID cannot create a second task |
| Monitoring | Checks dates, pending replies, deferrals and reminder limits | Uses the workspace date and persisted state |
| Communication | Retrieves project excerpts and recent correspondence, then prepares a reviewable reply | Recipients come from project contacts. A draft grants no delivery permission |
| Risk | Identifies overdue work and reports downstream impact | Escalation creates a visible internal record |

Compose runs a one-shot migration service with the database owner credentials. The API connects with a separate runtime login and uses psycopg transactions. Each write locks the workspace settings row. Reads use a consistent snapshot. SQL migrations run in order under an advisory lock, with checksums recorded in the database. The scheduler evaluates open work at startup, every minute and on clock or rule changes. Advancing time evaluates the target date once. It never simulates unapproved intermediate sends.

Project metadata, responsibilities, dates, decisions, activity and task links use relational queries. Project documents are text excerpts with 384-dimensional vectors. Retrieval uses cosine distance within the current project and embedding model. The offline provider uses German keyword rules and hashed terms with six domain-specific synonym groups. OpenAI mode uses structured output and learned embeddings. A failed draft call falls back to a template. A failed intake analysis returns an error so the gateway can retry with the same event ID.

## Capacity model

The per-case comparison sums the editable durations of work associated with logged agents and subtracts the assumed review time. The annual calculator is a separate staffing model. The analytics screen separately measures counts, completion time in calendar days, overdue items and the share of tasks created automatically.

Annual hours equal headcount × monthly cases per person × minutes per case × 12 × automation share ÷ 60. The calculator uses eight-hour days and 1,840 hours per full-time equivalent. First-year net value deducts recurring costs and one-time implementation costs. Payback divides setup cost by positive monthly capacity value after recurring costs.

The default example gives 20 people × 3 hours × 46 weeks = **2,760 hours**, **345 days** or **1.5 FTE**. At €50 per hour the potential capacity value is **€138,000**. With €300 monthly operating costs and €6,000 implementation costs, the estimated first-year net value is **€128,400**. These figures describe time that could be redeployed. Cash savings depend on actual changes to expenditure.

## Development and verification

Use Python 3.12, Node.js 24 and a local Chrome installation. Create the local `.env` as described above. The development overlay exposes PostgreSQL on loopback port 55431. Create the disposable database once.

```sh
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db
docker compose exec -T db createdb -U pulse pulse_test
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-dev.txt
(cd frontend && npm ci && npm run build)
ruff check pulse tests
ruff format --check pulse tests
PGDATABASE=pulse_test python -m pytest -q
PGDATABASE=pulse_test python -m pulse.preview
PGDATABASE=pulse_test python tests/run_browser.py
```

The test suite resets the designated test database. Use an isolated database whose name ends in `_test`. The browser harness launches a separate API on port 18410, exercises all eight scenarios, captures screenshots and checks four viewport sizes. The preview generator seeds an isolated transaction, exports the synthetic workspace and rolls back. The browser test refreshes the screenshots in `docs`. FastAPI serves the production bundle. For local editing with the containerized app stopped, run `uvicorn pulse.api:app --port 8410 --reload` and `npm run dev` in the frontend directory in another terminal.

## Operating limits

This MVP is ready for local evaluation. It handles plain-text messages via REST and manually entered text documents. One incoming message creates at most one primary task and a dependent check. Project names and approved sender addresses are the matching signals. Each task has at most one direct prerequisite. The activity panel shows the most recent 500 accessible events. The audit table retains the full history until a demo reset.

Before a live rollout, validate provider access and SMTP with a test tenant, configure an authenticated mail gateway, review database grants and rehearse delivery reconciliation and backup recovery. The supplied Compose configuration is for local evaluation. See [operating limits](docs/SECURITY.md).

## Credits

The offline map uses simplified German state boundaries from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/). The site locations, projects and correspondence are fictional. See [third-party notices](docs/NOTICES.txt) for the font, icons and browser libraries.
