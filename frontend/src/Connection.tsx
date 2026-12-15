import { type Dispatch, useState } from "react";
import {
  Mail,
  FileText,
  Clock,
  Check,
  Lock,
  Send,
  Layers,
  UserRound,
  Activity,
  Folder,
  House,
  RotateCcw,
  CalendarDays,
  Play,
  Menu,
  ClipboardCheck,
  Eye,
  Leaf,
  ArrowRight,
} from "lucide-react";
import {
  type Case,
  type Command,
  stamp,
  agents,
  site,
  recipient,
} from "./gridWorkflow";
import "./connection.css";

const icons = [Mail, FileText, ClipboardCheck, Activity, Send];
const steps = [
  "Zugeordnet",
  "Bestand geprüft",
  "Intern angefragt",
  "Antwort erstellt",
  "Freigegeben",
];
const times = [
  ["Zuordnung", 4],
  ["Dokumentensuche", 8],
  ["Rückfragen", 6],
  ["Antwort", 7],
  ["Fachprüfung", 5],
] as const;
export function Connection({
  portfolio,
  workflow,
}: {
  portfolio: () => void;
  workflow: [Case, Dispatch<Command>];
}) {
  const [s, dispatch] = workflow;
  const [panel, set] = useState(""),
    [jump, change] = useState<1 | 7 | 14>(7),
    [mobile, menu] = useState(false);
  const ready = !!s.draft,
    sent = s.sent !== null,
    review = ready && !sent,
    remaining = (s.sent ?? 0) + 14 - s.day;
  const due =
    remaining === 0
      ? "Heute fällig"
      : remaining < 0
        ? Math.abs(remaining) + " T. überfällig"
        : "in " + remaining + " Tagen";
  const title = s.reply
    ? "Eingang bestätigt"
    : sent
      ? "Antwort versendet"
      : review
        ? "Technische Prüfung erforderlich"
        : s.day >= 7
          ? "Elektroplanung erinnert"
          : "Datenblatt angefordert";
  const waiting = !ready
    ? s.task.owner
    : review
      ? "Fachprüfung"
      : sent && !s.reply
        ? "Netzbetreiber"
        : "–";
  const notes = [
    s.reply ? "Eingang bestätigt" : "Anfrage SR-17 zugeordnet",
    ready
      ? "Beide Unterlagen vorhanden"
      : "Lageplan vorhanden, Datenblatt fehlt",
    ready
      ? "Interne Anfrage abgeschlossen"
      : s.day >= 7
        ? "Erinnerung an die Elektroplanung gesendet"
        : "Datenblatt bei Elektroplanung angefordert",
    s.reply
      ? "Überwachung beendet"
      : sent
        ? "Rückmeldung des Netzbetreibers"
        : "Einreichungsfrist · " + due,
    sent
      ? "Beide Anlagen versendet"
      : ready
        ? "Antwort mit zwei Anlagen vorbereitet"
        : "Wartet auf vollständige Unterlagen",
  ];
  const statuses = [
    "Erledigt",
    ready ? "Vollständig" : "1 fehlt",
    ready ? "Erledigt" : "Angefragt",
    s.reply
      ? "Erledigt"
      : remaining < 0 || (sent && remaining === 0)
        ? "Eskaliert"
        : "Aktiv",
    sent ? "Versendet" : review ? "Freigabe" : "Wartet",
  ];
  const manual = times.reduce((a, b) => a + b[1], 0);
  const log = (key?: string) => (
    <div className="journal">
      {s.events
        .slice()
        .reverse()
        .sort((a, b) => b.day - a.day)
        .filter((e) => !key || e.agent === key)
        .map((e, i) => (
          <div key={i}>
            <small>
              {stamp(e.day)} ·{" "}
              {e.agent === "Expert" ? "Fachprüfung" : e.agent + " Agent"}
            </small>
            {e.text}
          </div>
        ))}
    </div>
  );
  function show(name: string) {
    menu(false);
    set(name);
  }
  function reset() {
    dispatch("restart");
    show("");
    change(7);
  }
  const docs = (
    <>
      {s.documents.map((d) => (
        <div className="spec" key={d.name}>
          <strong>
            {d.name} · {d.ref}
          </strong>
          {d.text}
        </div>
      ))}
      {!ready && <p>Das Wechselrichter-Datenblatt fehlt noch.</p>}
    </>
  );
  const action = !ready
    ? "Eingang des Datenblatts simulieren"
    : review
      ? "Antwort prüfen & freigeben"
      : !s.reply
        ? "Rückmeldung simulieren"
        : "Erneut starten";
  return (
    <div className={"field " + (mobile ? "opened" : "")}>
      <div className="rail">
        <div className="identity">
          <Leaf size={34} />
          <div>
            Project Pulse<small>Agri-PV & Speicher</small>
          </div>
        </div>
        {(
          [
            ["Übersicht", House],
            ["Portfolio", Folder],
            ["Posteingang", Mail],
            ["Aufgaben", ClipboardCheck],
            ["Agentenprotokoll", Activity],
            ["Zeitvergleich", Clock],
          ] as const
        ).map(([name, Icon], i) => (
          <button
            key={name}
            className={i === 0 ? "chosen" : ""}
            onClick={() => (i === 1 ? portfolio() : show(i === 0 ? "" : name))}
          >
            <Icon />
            {name}
          </button>
        ))}
        <button onClick={reset}>
          <RotateCcw />
          Fall zurücksetzen
        </button>
        <div className="fieldFoot">
          <Leaf />
          <div>
            {site}
            <small>Fiktives Projekt · SR-17</small>
          </div>
        </div>
      </div>
      {mobile && (
        <button
          className="veil"
          aria-label="Schließen"
          onClick={() => menu(false)}
        />
      )}
      <div className="land">
        <div className="mast">
          <button className="hamb" aria-label="Menü" onClick={() => menu(true)}>
            <Menu />
          </button>
          <div className="grow">
            <h1>Projektübersicht</h1>
            <p>
              {s.reply
                ? "Unterlagen eingegangen. Die Netzprüfung steht noch aus."
                : review
                  ? "Die Unterlagen sind vollständig. Jetzt ist deine Fachprüfung gefragt."
                  : sent
                    ? "Der Monitoring Agent verfolgt die Rückmeldung."
                    : "Die Agenten beschaffen die Unterlagen. Du prüfst vor dem Versand."}
            </p>
          </div>
          <span className="sample">Demo-Modus</span>
          <div className="jump">
            <label>
              Zeitsimulation
              <select
                aria-label="Zeitsimulation"
                value={jump}
                onChange={(e) => change(Number(e.target.value) as 1 | 7 | 14)}
              >
                {[1, 7, 14].map((n) => (
                  <option key={n} value={n}>
                    +{n} {n === 1 ? "Tag" : "Tage"}
                  </option>
                ))}
              </select>
            </label>
            <button aria-label="Zeit vorspulen" onClick={() => dispatch(jump)}>
              <Play size={16} fill="currentColor" />
            </button>
          </div>
        </div>
        <div className="facts">
          {(
            [
              ["Unterlagen", s.documents.length + " / 2", Layers],
              ["Warten auf", waiting, Clock],
              ["Freigaben offen", review ? 1 : 0, UserRound],
              ["Simuliertes Datum", stamp(s.day), CalendarDays],
            ] as const
          ).map(([key, v, Icon]) => (
            <div key={key}>
              <Icon />
              <div>
                {key}
                <strong>{v}</strong>
              </div>
            </div>
          ))}
        </div>
        <div className="stage">
          <section className="focus">
            <b className="over">Aktueller Vorgang</b>
            <div className="line">
              <h2>{site}</h2>
              {!s.reply && (
                <span className={"deadline " + (remaining < 0 ? "late" : "")}>
                  <CalendarDays />
                  {sent
                    ? remaining <= 0
                      ? "Eskaliert am"
                      : "Nachfassen"
                    : "Abgabe"}{" "}
                  · {stamp((s.sent ?? 0) + 14)}
                </span>
              )}
            </div>
            <p>Netzanschluss · Dokumentenanfrage</p>
            <button className="letter" onClick={() => show("Posteingang")}>
              <Mail />
              <div>
                <h3>
                  {s.reply
                    ? "Netzbetreiber bestätigt den Eingang"
                    : sent
                      ? "Anfrage des Netzbetreibers"
                      : "Netzbetreiber fordert Unterlagen an"}
                </h3>
                <p>
                  {s.reply
                    ? "Lageplan und Datenblatt liegen vor. Die technische Netzprüfung folgt."
                    : "Für die Netzprüfung benötigen wir den Lageplan (1:5.000) und das Datenblatt des Wechselrichters."}
                </p>
              </div>
            </button>
            <div className="progression">
              {steps.map((label, i) => {
                const done = s.events.some(
                  (e) =>
                    e.agent ===
                    ["Intake", "Document", "Task", "Communication", "Expert"][
                      i
                    ],
                );
                return (
                  <div key={label} className={done ? "passed" : ""}>
                    <span>
                      {done ? <Check /> : i === 4 ? <UserRound /> : <Clock />}
                    </span>
                    {label}
                    <small>
                      {
                        [
                          "Intake Agent",
                          "Document Agent",
                          "Task Agent",
                          "Communication Agent",
                          "Fachprüfung",
                        ][i]
                      }
                    </small>
                  </div>
                );
              })}
            </div>
            <div className="nextStep" aria-live="polite">
              <h3>{title}</h3>
              <p>
                {s.reply
                  ? "Der Netzbetreiber hat beide Anlagen erhalten."
                  : sent
                    ? remaining <= 0
                      ? "Rückmeldung offen · Projektleitung informiert."
                      : "Der Netzbetreiber hat noch nicht geantwortet."
                    : review
                      ? "Bitte beide Anlagen und den Antworttext prüfen."
                      : "Die Elektroplanung hat die Anfrage erhalten. Der Agent überwacht die Frist."}
              </p>
              {!sent && remaining <= 2 && <strong>Abgabe · {due}</strong>}
            </div>
            <div className="controls">
              <button
                className="primary"
                onClick={() =>
                  !ready
                    ? dispatch("receive")
                    : review
                      ? show("Fachprüfung")
                      : s.reply
                        ? reset()
                        : dispatch("reply")
                }
              >
                <ArrowRight />
                {action}
              </button>
              <button className="btn" onClick={() => show("Unterlagen")}>
                <Eye />
                Unterlagen
              </button>
            </div>
          </section>
          <div className="sideStack">
            <section>
              <div className="line">
                <h2>Agentenaktivität</h2>
                <button
                  className="link"
                  onClick={() => show("Agentenprotokoll")}
                >
                  Protokoll
                </button>
              </div>
              {agents.map((key, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={key}
                    className="worker"
                    onClick={() => show(key + " Agent")}
                  >
                    <Icon />
                    <div>
                      <strong>{key} Agent</strong>
                      <small>{notes[i]}</small>
                    </div>
                    <b
                      className={
                        ["Freigabe", "Eskaliert"].includes(statuses[i])
                          ? "amber"
                          : ![
                                "Erledigt",
                                "Aktiv",
                                "Vollständig",
                                "Versendet",
                              ].includes(statuses[i])
                            ? "blue"
                            : ""
                      }
                    >
                      {statuses[i]}
                    </b>
                  </button>
                );
              })}
            </section>
            <section>
              <div className="line">
                <h2>Aufwand pro Vorgang</h2>
                <button className="link" onClick={() => show("Zeitvergleich")}>
                  Modellrechnung
                </button>
              </div>
              <div className="savingRow">
                <div>
                  {manual} Min.<small>Manuell</small>
                </div>
                <div>
                  5 Min.<small>Fachprüfung</small>
                </div>
                <div>
                  {manual - 5} Min.<small>Zeitgewinn</small>
                </div>
              </div>
            </section>
          </div>
        </div>
        <div className="footnote">
          <Lock size={14} />
          Fiktive Daten · Versand nur simuliert · Neustart beim Neuladen
        </div>
      </div>
      {panel && (
        <dialog
          className="caseDialog"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => show("")}
        >
          <div className="line">
            <h2>{panel}</h2>
            <button className="btn" onClick={() => show("")}>
              Schließen
            </button>
          </div>
          {panel === "Agentenprotokoll" ? (
            log()
          ) : panel.endsWith(" Agent") ? (
            <>
              <p>{notes[agents.findIndex((a) => a + " Agent" === panel)]}</p>
              {log(panel.split(" ")[0])}
            </>
          ) : panel === "Zeitvergleich" ? (
            <>
              <p>
                Modellrechnung · Annahmen für einen vollständigen Standardfall,
                ohne externe Wartezeiten oder Nacharbeit.
              </p>
              {times.map(([name, time]) => (
                <div className="line" key={name}>
                  {name}
                  <b>{time} Min.</b>
                </div>
              ))}
              <p>
                Mit Agenten verbleiben 5 Minuten Fachprüfung. Der angenommene
                Zeitgewinn beträgt 25 Minuten. Keine gemessenen Einsparungen.
              </p>
            </>
          ) : panel === "Posteingang" ? (
            <>
              <strong>
                {recipient} · SR-17 · {stamp(0)}
              </strong>
              <p>
                Bitte reichen Sie Lageplan und Wechselrichter-Datenblatt bis{" "}
                {stamp(14)} nach.
              </p>
              {ready && <p>Elektroplanung · Datenblatt eingereicht</p>}
              {s.reply && (
                <p>Netzbetreiber · Eingang beider Anlagen bestätigt</p>
              )}
            </>
          ) : panel === "Aufgaben" ? (
            <>
              <h3>{title}</h3>
              <div className="spec">
                <strong>
                  {s.task.owner} · {s.task.document}
                </strong>
                Angefordert am {stamp(s.task.requested)} ·{" "}
                {s.task.completed === null
                  ? "Offen"
                  : "Erledigt am " + stamp(s.task.completed)}
              </div>
              {log("Task")}
              {log("Monitoring")}
            </>
          ) : (
            <>
              {docs}
              {ready && (
                <>
                  <strong>
                    {sent ? "Simulierter Versand" : "Antwortentwurf"} ·{" "}
                    {recipient}
                  </strong>
                  <p>{s.draft}</p>
                </>
              )}
              {panel === "Fachprüfung" && review && (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={s.confirmed}
                      onChange={() => dispatch("confirm")}
                    />{" "}
                    Ich habe beide Anlagen und den Empfänger fachlich geprüft.
                  </label>
                  <button
                    className="primary"
                    disabled={!s.confirmed}
                    onClick={() => {
                      dispatch("send");
                      show("");
                    }}
                  >
                    <Send />
                    Freigeben & Versand simulieren
                  </button>
                </>
              )}
            </>
          )}
        </dialog>
      )}
    </div>
  );
}
