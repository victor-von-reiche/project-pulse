# Demonstration guide

## Guided document request

The default screen is a standalone browser scenario dated 15 January 2027. The electrical planning team receives a simulated task immediately. On day seven, a reminder fires if the sheet is missing. The submission clock signals two days remaining, the due date and the first overdue day. Delivery starts a separate 14-day response timer. Open the agent log to check event dates after each jump. Reset or reload to repeat the case. Each browser tab has independent state.

## Additional portfolio cases

The portfolio simulation starts on 15 December 2026. All ten projects, people, correspondence and decisions are fictional. The local portfolio starts with cases 0–5. The standalone preview also includes cases 6 and 7. Each deliberate scenario launch creates a new event. API retries reuse the original event ID.

| Index | Project | Trigger | Evidence to inspect |
| --- | --- | --- | --- |
| 0 | Hof Lindenau | Grid operator requests a missing site plan | Two-day deadline, blocked completeness check, draft and document references |
| 1 | Speicher Havelblick | Owner has yet to sign the lease | Missing signed copy and dependent contract review |
| 2 | Solarpark Eichenfeld | Permit authority requests a statement | Explicit date five days ahead and a reply for review |
| 3 | Börde West | A grid request has gone unanswered for 14 days | Acknowledgement, waiting task, blocked investment decision and follow-up |
| 4 | Sonnenhof Altmühl | Investor requests an update | Financing phase and relevant quarterly report in the review context |
| 5 | Hof Lindenau | Grid operator requests a €1.2 million commitment in 14 days | €650,000 budget, €550,000 gap, blocked investment and a request for alternatives |
| 6 | Wiesenbach | Farmer offers 19 hectares | Missing parcel, district and ownership details before handover |
| 7 | Speicher Havelblick | Machinery access threatens a lease signature | Request for clearance dimensions and a blocked signature |

## Review and monitoring

- Open the inbox to inspect input and analysis. Use a fabricated sender without a project name to test manual assignment. An unverified address cannot receive an automatic draft.
- Use the review panel to edit, approve, reject or defer. Deferral lasts three simulated days. Rejection stops further reminders for that request. Approving a reply records delivery separately from completing the underlying task.
- Advance by 1, 7, 14 or 30 days. Default rules escalate three days after the due date. A waiting task can receive at most two approved reminders at least 14 days apart. An existing pending draft blocks a second draft.
- Use the project view to record a previously sent request, select a contact and supply its last contact date. The next check evaluates it against the configured interval.
- Open the activity log for decisions and source identifiers. The monitoring indicator reflects the last successful scheduled check. The UI refreshes every 30 seconds when no drawer is open.
- Reset from the simulation drawer to restore the initial portfolio and rules. Reset applies to the whole demo workspace.

Only the simulated date advances. The recording timestamp is the actual server time. Clock jumps do not generate fake work between dates. The example uses calendar days, including weekends.
