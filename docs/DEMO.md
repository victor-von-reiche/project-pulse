# Grid application scope

## Operator reference

Checked against the [Netze BW publication index](https://www.netze-bw.de/unternehmen/veroeffentlichungen) on 15 December 2026. Its PV inquiry link matched the [June 2025 original, all three pages](https://assets.cdn.netze-bw.de/xytfb1vrn7of/7fLUmwxob6TZsKg5tTjvT9/0d7eb1e0b1e71933a7477d8cde04b4f1/anfrageformular-photovoltaikanlage-ab-135-kw.pdf). Check the current operator edition before any real use. The operator owns the form. Project Pulse is an independent demonstration.

The [versioned profile](../frontend/src/grid/profile.json) and [widget rectangles](../frontend/src/grid/widgets.json) use page number and zero-based widget index. The three logo controls are excluded. The profile covers 34 input controls on page one and seven on page two. Page three contains instructions. The renderer copies the page content, drops interactive annotations and draws static values at the original coordinates. The document is marked as a demo.

- **Page 1.** Operator identity and contact details, site and coordinates, ground-mounted classification, electrical planner, installed module capacity, AC ratings, storage, existing generation, metering and marketing. Direct marketing and [metering concept 1](https://assets.cdn.netze-bw.de/xytfb1vrn7of/6iRkpf3dU40GEoWGqKuugy/e4db5c47b568a681a29e8c366321d7af/messkonzepte-1-6.pdf) are scenario inputs. The operator's technical agreement remains open.
- **Conditional fields.** This new site has no prior connection, reference meter, storage or existing generator. Building questions and installer registration do not apply to this planner-only case. A different configuration requires a profile review. The profile lists internal validation gates separately from the form's conditional controls. The nine source files are an internal evidence set.
- **Attachments.** Ground-mounted PV requires adequate land rights. The example uses a fictional lease for both parcels. The form requests a current site plan at 1:500 or larger showing the location and coordinates, or the specified state geoportal extract. The synthetic plan uses A1 at 100% and labels the fictional site. No cadastral verification occurs.
- **Page 2.** Remarks and printed operator name are supplied. Financial declarations, bonus election, third-party confirmation, signature, place and execution date remain for authorized review. The mandate only covers preparation. No installer order, portal filing, legal declaration or signature is made.
- **Page 3.** Module count × rated Wp ÷ 1,000 gives 2,200 kWp. The planning sheets transcribe the module rating. Unit ratings are cross-checked against the fictional certificate. V1 gives 2,400 kW and 2,640 kVA. V2 gives 2,000 kW and 2,200 kVA. The example assumes no additional connection-point adjustments. These sums do not replace engineering assessment of network components or limits.
- **Later stages.** Reservation extensions may require evidence of commitment. Certification, commissioning and operating permission are separate from this inquiry. See [Netze BW medium-voltage conditions, section 4.4](https://api.netze-bw.de/ctfservice/v1/assets/6GDkuDxty3GBA9EwLM6YFC%3Fdownload%3D1).

## Processing and limits

The extraction component reads text PDFs, a semicolon-delimited CSV and the first spreadsheet worksheet with fixed columns. The requirements component derives applicable checks. Validation compares references, revisions, equipment, leaseholder, parcels and ratings. The validation component pauses for a revision decision. The application component fills the original form only after the decision and successful checks. Internal approval triggers another validation and packages the reviewed PDF bytes. The operator folder contains the form, lease, site plan and confirmed spreadsheet. The internal folder contains all nine sources, validation summary, field provenance and release record. The selected spreadsheet is included as supporting material in this demo.

The rotating indicator follows the active operation. Deliberate display intervals make each stage visible, including the separate draft and packaging stages. These intervals are presentation timings, not measured processing times.

Processing is deterministic. No LLM is used. This bounded example has structured labels. Scanned documents, arbitrary uploads, semantic contract analysis, signature verification, registry lookups and live submissions are outside scope. Restoring the lease reads the bundled PDF again. The calculator multiplies the difference in minutes by volume and divides by 60. Workdays use eight hours. Hourly cost estimates capacity value and system cost is deducted separately.

## Verification

Use Python 3.12, Node.js 24 and Chrome. Install requirements-dev.txt in a virtual environment. The isolated regression database must end in `_test`. Set POSTGRES_PASSWORD for the test service only.

```sh
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db
docker compose -f compose.yaml -f compose.dev.yaml exec -T db createdb -U pulse pulse_test
export PGDATABASE=pulse_test
ruff check pulse tests
ruff format --check pulse tests
python -m pytest -q
(cd frontend && npm ci && npm run build)
python -m pulse.preview
python tests/run_browser.py
```

Create the disposable database only once. The historical Python regression tests use it. The application image runs only pulse.grid. The browser test checks both bundles, V1 and V2, missing evidence, altered parcel and address data, blocked approval, source links, zoom, page navigation, reset and the downloaded PDF and ZIP.
