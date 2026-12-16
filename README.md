# Project Pulse · Grid Application Agent

**[Open the interactive demo](https://victor-von-reiche.github.io/project-pulse/)**　·　[Download a generated application package](docs/SR-017.zip)　·　[Offline HTML](docs/Project-Pulse.html)

Nine files describe one solar project. Two spreadsheets disagree about the inverter count. Project Pulse locates the conflicting cells, checks the lease against the parcels and prepares the original Netze BW inquiry form. An engineer resolves the conflict and separately approves the package.

![Compare the actual spreadsheet revisions before accepting AC power values](docs/overview.png)

## Follow the four agents

1. Select **Netzanschlussantrag automatisch erstellen**. The active agent expands. Green ticks mark completed steps and a gray spinner follows the current task. Each list collapses when the next agent takes over. The demo deliberately pauses between processing steps.
2. Compare V1 (12 inverters, 2,400 kW and 2,640 kVA) with V2 (10 inverters, 2,000 kW and 2,200 kVA). V2 is newer. Only an engineer can confirm which revision applies. Choose **V2 übernehmen** to resume validation. The application uses summed inverter ratings as simplified inputs, without a grid study.
3. Trace a populated PDF field to its source. Choose **Fachfreigabe prüfen**, confirm review and download the ZIP. Reset and try **Fehlerfall ohne Pachtvertrag** to test a blocked approval.

![From nine source files to a reviewed package](docs/workflow.gif)

The ZIP separates operator documents (`Netzbetreiber/`, including only the confirmed plan) from internal evidence (`Intern/`, including both revisions, the validation report, field sources and approval record).

The German demo runs locally in the browser with synthetic records. No login, API key, external inference or submission. The internal approval has no legal effect. The economic calculator uses editable assumptions.

## Run locally

Run `docker compose up -d --build --wait` and open [Project Pulse](http://127.0.0.1:8410). The Docker app and standalone HTML execute the same deterministic workflow. A reload clears the session. The standalone file includes all dependencies and inputs.

[Requirements, official sources and tests](docs/DEMO.md) · [Security boundaries](docs/SECURITY.md) · [Agent activity](docs/activity.png) · [Filled PDF preview](docs/form.png) · [Attribution](docs/NOTICES.txt)
