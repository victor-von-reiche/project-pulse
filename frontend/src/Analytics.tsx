import { Impact } from "./Impact";
import { roles } from "./de";
import { useState } from "react";
import { Box } from "./Dashboard";
import { useData, days } from "./model";

const defaults = [20, 15, 46, 100, 50, 200, 6000, 100];
const labels = [
  "Mitarbeitende",
  "Minuten pro Vorgang",
  "Vorgänge je Person / Monat",
  "Automatisierung (%)",
  "Arbeitgeberkosten (€ / h)",
  "KI & Infrastruktur (€ / Monat)",
  "Einführung einmalig (€)",
  "Wartung (€ / Monat)",
];
const fmt = (n: number) =>
  n.toLocaleString("de-DE", { maximumFractionDigits: 2 });
export function roi(values: number[]) {
  const [people, minutes, events, rate, cost, ai, setup, maintenance] = values;
  const hours = (((people * minutes) / 60) * events * 12 * rate) / 100;
  const value = hours * cost,
    recurring = (ai + maintenance) * 12;
  return [
    hours,
    hours / 8,
    value,
    hours / (40 * 46),
    value - recurring - setup,
    value > recurring ? (12 * setup) / (value - recurring) : null,
  ];
}
export function Analytics() {
  const { s, active, today, demo } = useData(),
    [v, set] = useState(defaults);
  const done = s.tasks.filter((t) => t.completed),
    automatic = s.tasks.filter((t) => t.automatic).length;
  const measures = [
    ["Offene Aufgaben", active.length],
    ["Abgeschlossen", done.length],
    ["Überfällig", active.filter((t) => t.due < today).length],
    ["Automatisch angelegt", automatic],
    [
      "Automatisierungsgrad",
      fmt((100 * automatic) / (s.tasks.length || 1)) + " %",
    ],
    [
      "Ø Bearbeitungszeit",
      done.length
        ? fmt(
            done.reduce((a, t) => a + days(t.completed!, t.started), 0) /
              done.length,
          ) + " Tage"
        : "–",
    ],
  ];
  return (
    <div className="stack">
      <Impact />
      <Box
        title={demo ? "Gemessen im Demo-Bestand" : "Gemessen im Projektbestand"}
      >
        <div className="stats">
          {measures.map(([title, n]) => (
            <div key={title}>
              <small>{title}</small>
              <b>{n}</b>
            </div>
          ))}
        </div>
        <p className="hint">
          Der Automatisierungsgrad zählt automatisch angelegte Aufgaben. Die
          Zeitersparnis der Übersicht schätzt fünf Minuten je Analyse,
          automatischer Aufgabe und Entwurf.
        </p>
      </Box>
      <div className="split">
        <Box
          title="ROI-Rechner · Annahmen"
          extra={
            <button className="link" onClick={() => set(defaults)}>
              Beispiel laden
            </button>
          }
        >
          <div className="fields">
            {labels.map((label, i) => (
              <label key={label}>
                {label}
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={v[i]}
                  onChange={(e) =>
                    set(
                      v.map((x, j) =>
                        i === j
                          ? Math.max(
                              0,
                              Math.min(
                                i === 3 ? 100 : 10000000,
                                +e.target.value,
                              ),
                            )
                          : x,
                      ),
                    )
                  }
                />
              </label>
            ))}
          </div>
          <p className="hint">
            Beispiel mit 20 Personen × 3 Stunden × 46 Wochen. Das entspricht 46
            Vorgängen à 15 Minuten pro Person und Monat. Bei 50 €/h ergeben sich
            138.000 € Kapazitätswert.
          </p>
        </Box>
        <Box title="Prognose · Jahr 1">
          {roi(v).map((n, i) => (
            <div className="listrow" key={i}>
              <span className="grow">
                {
                  [
                    "Freigesetzte Stunden",
                    "Arbeitstage (8 h)",
                    "Kapazitätswert",
                    "Vollzeitäquivalente",
                    "Nettonutzen",
                    "Amortisation",
                  ][i]
                }
              </span>
              <strong>
                {n === null
                  ? "Nicht erreicht"
                  : fmt(n) + [" h", "", " €", "", " €", " Monate"][i]}
              </strong>
            </div>
          ))}
          <p className="hint">
            Rechnerische Kapazität ist keine realisierte Kosteneinsparung. Die
            Prognose bewertet freie Zeit zu Arbeitgeberkosten. Eine
            Vollzeitstelle entspricht 1.840 h pro Jahr.
          </p>
        </Box>
      </div>
    </div>
  );
}
export function Settings() {
  const { s, admin, run, busy, demo } = useData(),
    r = s.rules;
  return (
    <div className="split">
      <Box title="Überwachungsregeln">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(
              "rules",
              {
                interval_days: Number(f.get("interval")),
                alert_days: Number(f.get("alert")),
                max_reminders: Number(f.get("max")),
                auto_follow: f.has("auto"),
              },
              "PUT",
            );
          }}
        >
          <fieldset disabled={busy || !admin} className="stack pad">
            <label>
              Follow-up nach Tagen
              <input
                required
                type="number"
                min={1}
                max={90}
                name="interval"
                defaultValue={r.interval_days}
              />
            </label>
            <label>
              Eskalation ab Tagen nach Fälligkeit
              <input
                required
                type="number"
                min={0}
                max={30}
                name="alert"
                defaultValue={r.alert_days}
              />
            </label>
            <label>
              Maximale Erinnerungen je Aufgabe
              <input
                required
                type="number"
                min={1}
                max={5}
                name="max"
                defaultValue={r.max_reminders}
              />
            </label>
            <label className="row">
              <input
                type="checkbox"
                name="auto"
                defaultChecked={r.auto_follow}
              />{" "}
              Follow-ups vorbereiten
            </label>
            <button className="primary">Regeln übernehmen</button>
          </fieldset>
        </form>
      </Box>
      <div className="stack">
        <Box title="Integrationen">
          <div className="pad stack">
            <p>
              KI ·{" "}
              {s.provider === "concepts-v1"
                ? "Lokaler Demo-Provider"
                : "OpenAI"}
              <br />
              Vektorsuche · PostgreSQL / pgvector
              <br />
              Versand ·{" "}
              {demo
                ? "Nur Simulation"
                : s.smtp
                  ? "SMTP konfiguriert"
                  : "Nicht konfiguriert"}
            </p>
            <small>
              Provider, SMTP und Zugriffsschlüssel werden serverseitig
              konfiguriert.
            </small>
          </div>
        </Box>
        <Box title="Berechtigungen">
          {(admin ? s.users : [s.user]).map((u) => (
            <div key={u.name} className="listrow">
              <strong className="grow">{u.name}</strong>
              {roles[u.role]} ·{" "}
              {u.role === "admin" ? "Alle Projekte" : u.projects.join(", ")}
            </div>
          ))}
        </Box>
      </div>
    </div>
  );
}
