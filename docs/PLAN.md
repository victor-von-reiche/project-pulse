# Design decisions

## Start with a pending decision

The guided case opens on a document request. Its browser state machine records handoffs and deadlines, requires technical confirmation and has no access to outbound transport. The separate portfolio monitoring view starts with a shared list of agent results and a highlighted queue for human decisions. The optional graph prioritizes an open connection offer. The selected case links an email to its evidence, draft and blocked task. The graph shows the first recorded contribution of each participating agent. The activity log preserves repeated checks and later decisions. Playback presents recorded events and makes no additional provider calls.

## Separate facts from judgments

The grid check extracts a signal from correspondence. The budget check compares cents against a snapshot of the approved budget. Neither step can authorize a payment or sign a contract. The document check can locate an excerpt, while a reviewer confirms whether the document is current. A reply can stop reminders without completing the underlying task.

## Keep the preview portable

The HTML preview bundles the German interface, fonts, map and eight synthetic cases. The full local stack adds persistent edits, simulated approvals and a controllable clock. Both surfaces use the same React components. The preview excludes live provider access and writes.

## Product roadmap

- Support verified mailbox threads with multiple requests and separate owners.
- Add a second reviewer for high-value cases and a recovery screen for uncertain delivery.
- Measure handling time and correction rates across comparable cases before estimating portfolio-wide capacity.
