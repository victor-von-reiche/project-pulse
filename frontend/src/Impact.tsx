import { useState } from "react";
import { Box } from "./Dashboard";
import { useData, type State, type Mail } from "./model";
import { agents } from "./de";

const steps = [
  ["Intake", "Nachricht zuordnen", 3],
  ["Document", "Projektkontext suchen", 5],
  ["Document", "Unterlagen prüfen", 8],
  ["Financial", "Kosten vergleichen", 4],
  ["Task", "Aufgaben aktualisieren", 3],
  ["Communication", "Antwort formulieren", 6],
  ["Risk", "Risiko einordnen", 1],
  ["Review", "Fachliche Prüfung", 5],
] as const;
export function trace(s: State, m: Mail) {
  const t = s.tasks.find((t) => t.message_id === m.id);
  return s.audit
    .filter(
      (e) =>
        agents[e.agent] &&
        (e.evidence.message === m.id || (t && e.evidence.task === t.id)),
    )
    .reverse();
}
export function workSteps(events: ReturnType<typeof trace>) {
  return steps
    .map(([key, label, minutes], i) => ({ key, label, i, minutes }))
    .filter(
      (row) => row.key === "Review" || events.some((e) => e.agent === row.key),
    );
}
export function Impact({ mid }: { mid?: number }) {
  const { s } = useData();
  const cases = s.messages.filter(
    (m) => m.analysis.task || s.tasks.some((t) => t.message_id === m.id),
  );
  const [id, setId] = useState(mid ?? cases[0]?.id),
    [times, set] = useState<number[]>(steps.map((t) => t[2])),
    [review, change] = useState(5),
    [volume, count] = useState(500);
  const m = cases.find((x) => x.id === id) ?? cases[0];
  if (!m) return null;
  const events = trace(s, m);
  const rows = workSteps(events);
  const manual = rows.reduce((n, r) => n + times[r.i], 0),
    saved = manual - review;
  const numeric = (n: number) => Math.min(99999, Math.max(0, Math.round(n)));
  return (
    <Box
      title="Zeitvergleich"
      extra={<small>Modellrechnung</small>}
      cls="impact"
    >
      {!mid && (
        <div className="pad">
          <select
            aria-label="Vorgang"
            value={m.id}
            onChange={(e) => setId(+e.target.value)}
          >
            {cases.map((x) => (
              <option value={x.id} key={x.id}>
                {x.subject}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="impact-grid">
        <div>
          {rows.map((r) => (
            <div className="listrow" key={r.i}>
              <span className="grow">{r.label}</span>
              <input
                aria-label={r.label}
                type="number"
                min={0}
                value={times[r.i]}
                onChange={(e) =>
                  set(
                    times.map((n, j) =>
                      j === r.i ? numeric(+e.target.value) : n,
                    ),
                  )
                }
              />{" "}
              Min.
            </div>
          ))}
        </div>
        <div className="impact-summary">
          <small>Manuell → mit Agenten</small>
          <h2>
            {manual} → {review} Min.
          </h2>
          <div className="track">
            <div
              style={{
                width: Math.min(100, (100 * review) / (manual || 1)) + "%",
              }}
            />
          </div>
          <label>
            Prüfzeit mit Agenten in Minuten
            <input
              type="number"
              min={0}
              value={review}
              onChange={(e) => change(numeric(+e.target.value))}
            />
          </label>
          <label>
            Vergleichbare Vorgänge pro Monat
            <input
              type="number"
              min={0}
              value={volume}
              onChange={(e) => count(numeric(+e.target.value))}
            />
          </label>
          <b>
            {((saved * volume) / 60).toLocaleString("de-DE", {
              maximumFractionDigits: 1,
            })}{" "}
            h
          </b>
          <small>
            Rechnerischer Zeitgewinn pro Monat · {saved} Min. je Fall
          </small>
        </div>
      </div>
      <p className="pad">
        Die Schritte stammen aus dem Protokoll. Zeiten und Fallzahl sind
        veränderbare Annahmen, die erst im Betrieb gemessen werden müssen.
      </p>
    </Box>
  );
}
