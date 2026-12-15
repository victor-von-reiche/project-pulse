import { Pipeline } from "./Operations";
import { Impact } from "./Impact";
import { agents } from "./de";
import { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  RotateCcw,
  Play,
  Plus,
  ChevronLeft,
  X,
  FastForward,
} from "lucide-react";
import { useData, date, type Overlay, type Panel } from "./model";
import { DraftView, MailRow, MailView, ProjectView, TaskRow } from "./Work";
import { DraftRow, Empty } from "./Dashboard";

function Simulation() {
  const { s, open, run, today, busy } = useData();
  return (
    <>
      <span className="badge blue">Simulation · {date(today, true)}</span>
      {s.preview ? (
        <p>
          Interaktive Vorschau mit fiktiven Daten. Wähle einen aufgezeichneten
          Ablauf aus. Änderungen und Versand sind deaktiviert.
        </p>
      ) : (
        <p>
          Jeder Start erzeugt einen neuen Testfall. Alle Nachrichten und
          Aktionen bleiben in der Demo.
        </p>
      )}
      {[5, 6, 7, 0, 3, 4, 1, 2].map((i) => (
        <button
          className="scenario"
          key={i}
          disabled={busy}
          onClick={() =>
            s.preview
              ? open(
                  "flow",
                  s.messages.find((m) => m.event_id === "initial-" + i)?.id,
                )
              : run(
                  "demo/scenario/" + i,
                  { event_id: crypto.randomUUID() },
                  "POST",
                  (r) => ({ view: "flow", id: r.id }),
                )
          }
        >
          <Play size={16} />
          <div className="grow">
            <strong>{s.scenarios[i]}</strong>
            <small>{s.projects[s.targets[i]]?.name}</small>
          </div>
          <ArrowRight />
        </button>
      ))}
      {!s.preview && (
        <>
          <h3>Zeit vorspulen</h3>
          <div className="row wrap">
            {[1, 7, 14, 30].map((n) => (
              <button
                className="btn"
                disabled={busy}
                key={n}
                onClick={() =>
                  run("demo/advance/" + n, undefined, "POST", () => ({
                    view: "due",
                  }))
                }
              >
                <FastForward />+{n} {n === 1 ? "Tag" : "Tage"}
              </button>
            ))}
          </div>
          <button className="link" onClick={() => open("input")}>
            <Plus />
            Eigene Nachricht testen
          </button>
          <button className="link danger" onClick={() => open("reset")}>
            <RotateCcw />
            Demo zurücksetzen
          </button>
        </>
      )}
    </>
  );
}
function SearchPanel() {
  const { s, open } = useData(),
    [q, set] = useState("");
  const items: [string, Panel, number][] = [
    ...s.projects.map(
      (p) => [p.name, "project", p.id] as [string, Panel, number],
    ),
    ...s.contacts.map(
      (c) =>
        [c.name + " · " + c.company, "contact", c.id] as [
          string,
          Panel,
          number,
        ],
    ),
    ...s.messages.map(
      (m) => [m.subject, "mail", m.id] as [string, Panel, number],
    ),
  ];
  const found = items.filter(([t]) =>
    t.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <input
        autoFocus
        placeholder="Projekt, Nachricht oder Kontakt …"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {found.map(([t, v, i]) => (
        <button key={v + i} className="scenario" onClick={() => open(v, i)}>
          {t}
          <ArrowRight />
        </button>
      ))}
      {!found.length && <Empty />}
    </>
  );
}
function EntryForm({ view, id }: { view: Panel; id: number }) {
  const { run, busy, project, demo, s } = useData();
  const [ai, useAI] = useState(false);
  const fields: Record<string, string[]> = {
    input: ["sender", "subject", "body"],
    person: ["name", "email", "company", "role"],
    doc: ["title", "body"],
    new: [
      "name",
      "kind",
      "phase",
      "owner",
      "progress",
      "grid_budget",
      "operator",
      "megawatts",
      "latitude",
      "longitude",
    ],
    edit: [
      "name",
      "kind",
      "phase",
      "owner",
      "progress",
      "grid_budget",
      "operator",
      "megawatts",
      "latitude",
      "longitude",
    ],
  };
  const names: Record<string, string> = {
    sender: "Absender (E-Mail)",
    subject: "Betreff",
    body: "Inhalt",
    name: "Name",
    email: "E-Mail",
    company: "Organisation",
    role: "Rolle",
    title: "Titel",
    kind: "Projekttyp",
    phase: "Projektphase",
    owner: "Verantwortlich",
    operator: "Netzbetreiber (optional)",
    megawatts: "Leistung in MW (optional)",
    latitude: "Breitengrad (Deutschland)",
    longitude: "Längengrad (Deutschland)",
    progress: "Fortschritt in %",
    grid_budget: "Anschlussbudget in € (optional)",
  };
  const current = view === "edit" ? project(id) : undefined;
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        const paths: Record<string, string> = {
          input: ai ? "demo/analyze" : "messages",
          doc: "projects/" + id + "/documents",
          person: "projects/" + id + "/contacts",
          edit: "projects/" + id,
          new: "projects",
        };
        const path = paths[view];
        const payload =
          view === "input"
            ? { ...data, event_id: crypto.randomUUID() }
            : data.progress
              ? {
                  ...data,
                  progress: +data.progress,
                  grid_budget: Number(data.grid_budget) || null,
                  operator: data.operator || null,
                  megawatts: Number(data.megawatts) || null,
                  latitude: Number(data.latitude) || null,
                  longitude: Number(data.longitude) || null,
                }
              : data;
        void run(path, payload, view === "edit" ? "PUT" : "POST", (r) =>
          view === "input"
            ? { view: "mail", id: r.id }
            : { view: "project", id: id || r.id },
        );
      }}
    >
      {view === "input" && demo && (
        <p>
          Zum Testen z. B. kontakt1@pulse.example verwenden. Bei unbekanntem
          Absender ohne Projektbezug ist eine Zuordnung erforderlich.
        </p>
      )}
      {view === "input" && demo && (
        <>
          <small>
            {ai
              ? "Betreff und Text werden zur Analyse an OpenAI übermittelt. Nur fiktive Daten verwenden."
              : "Lokale Regelerkennung · kein externer Dienst"}
          </small>
          {s.ai_available && (
            <label>
              <input
                type="checkbox"
                checked={ai}
                onChange={(e) => useAI(e.target.checked)}
              />{" "}
              OpenAI für diese Testnachricht nutzen
            </label>
          )}
        </>
      )}
      {fields[view].map((key) => (
        <label key={key}>
          {names[key]}
          {key === "body" ? (
            <textarea name={key} required rows={7} />
          ) : (
            <input
              name={key}
              type={
                [
                  "progress",
                  "grid_budget",
                  "latitude",
                  "longitude",
                  "megawatts",
                ].includes(key)
                  ? "number"
                  : ["sender", "email"].includes(key)
                    ? "email"
                    : "text"
              }
              required={
                ![
                  "grid_budget",
                  "operator",
                  "megawatts",
                  "latitude",
                  "longitude",
                ].includes(key)
              }
              readOnly={!!current && key === "name"}
              defaultValue={current?.[key as keyof typeof current] ?? undefined}
              min={
                key === "latitude"
                  ? 47
                  : key === "longitude"
                    ? 5.8
                    : key === "grid_budget"
                      ? 1
                      : 0
              }
              step={
                ["latitude", "longitude", "megawatts"].includes(key) ? "any" : 1
              }
              max={
                key === "latitude"
                  ? 55.15
                  : key === "longitude"
                    ? 15.1
                    : key === "grid_budget"
                      ? 10000000000
                      : key === "megawatts"
                        ? 100000
                        : 100
              }
            />
          )}
        </label>
      ))}
      <button className="primary" disabled={busy}>
        {view === "input" ? "Analysieren" : "Bestätigen & speichern"}
      </button>
    </form>
  );
}
export function Drawer({
  overlay,
  back,
}: {
  overlay: Overlay;
  back?: () => void;
}) {
  const { s, project, open, close, run, busy, active, today } = useData(),
    { view, id = 0 } = overlay;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const c = s.contacts.find((c) => c.id === id),
    a = s.audit.find((a) => a.id === id);
  const title = {
    task: "Aufgabe erfassen",
    recalculate: "Wirtschaftlichkeit prüfen",
    flow: "Agentenablauf",
    impact: "Automatisierungsnutzen",
    demo: "Live-Demo",
    reset: "Demo zurücksetzen?",
    project: project(id)?.name,
    contact: c?.name,
    logs: "Aktionsdetails",
    search: "Suche",
    mail: "Nachricht",
    draft: "Freigabe prüfen",
    new: "Projekt anlegen",
    edit: "Projekt bearbeiten",
    person: "Kontakt bestätigen",
    input: "Nachricht erfassen",
    doc: "Dokument erfassen",
    due: "Fristen & Eskalationen",
  }[view];
  return (
    <dialog
      className={view === "flow" || view === "impact" ? "wide" : ""}
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="sheet">
        <div className="section-title">
          {back && (
            <button className="icon" aria-label="Zurück" onClick={back}>
              <ChevronLeft />
            </button>
          )}
          <h2 className="grow">{title}</h2>
          <button className="icon" aria-label="Schließen" onClick={close}>
            <X />
          </button>
        </div>
        <div className="sheet-body">
          {view === "flow" && <Pipeline mid={id} autoplay />}
          {view === "impact" && <Impact mid={id} />}
          {view === "demo" && <Simulation />}
          {view === "task" && <TaskForm id={id} />}
          {view === "recalculate" && (
            <TaskForm
              id={s.tasks.find((t) => t.id === id)!.project_id}
              source={id}
            />
          )}
          {view === "reset" && (
            <>
              <p>
                Alle Änderungen und Simulationen in dieser Demo werden durch den
                fiktiven Ausgangsbestand ersetzt.
              </p>
              <button
                disabled={busy}
                className="primary"
                onClick={() => run("demo/reset", undefined, "POST", () => null)}
              >
                Zurücksetzen bestätigen
              </button>
            </>
          )}
          {view === "search" && <SearchPanel />}
          {view === "project" && <ProjectView id={id} />}
          {view === "draft" && <DraftView id={id} />}
          {view === "mail" && <MailView id={id} />}
          {view === "due" && (
            <>
              <small>Stand {date(today, true)} · nach Fälligkeit</small>
              {active.map((t) => (
                <TaskRow key={t.id} t={t} />
              ))}
            </>
          )}
          {view === "contact" && c && (
            <>
              <p>
                {c.role} · {c.company}
                <br />
                {c.email}
              </p>
              <button
                className="link"
                onClick={() => open("project", c.project_id)}
              >
                {project(c.project_id)?.name}
                <ArrowRight />
              </button>
              {active
                .filter((t) => t.contact_id === id)
                .map((t) => (
                  <TaskRow t={t} key={t.id} />
                ))}
              <h3>Kommunikationsverlauf</h3>
              {s.messages
                .filter(
                  (m) => m.sender === c.email && m.project_id === c.project_id,
                )
                .map((m) => (
                  <MailRow m={m} key={m.id} />
                ))}
              {s.actions
                .filter(
                  (x) =>
                    x.recipient === c.email &&
                    x.project_id === c.project_id &&
                    x.sent,
                )
                .map((x) => (
                  <DraftRow a={x} key={x.id} />
                ))}
            </>
          )}
          {view === "logs" && a && (
            <>
              <small>
                {agents[a.agent] || a.agent} · {date(a.day, true)}
              </small>
              <h3>{a.title}</h3>
              <p>{a.reason}</p>
              {a.project_id && (
                <button
                  className="link"
                  onClick={() => open("project", a.project_id)}
                >
                  {project(a.project_id)?.name}
                  <ArrowRight />
                </button>
              )}
              {!!a.evidence.message && (
                <button
                  className="link"
                  onClick={() => open("mail", Number(a.evidence.message))}
                >
                  Nachricht öffnen
                </button>
              )}
              {!!a.evidence.action && (
                <button
                  className="link"
                  onClick={() => open("draft", Number(a.evidence.action))}
                >
                  Entwurf öffnen
                </button>
              )}
              <details>
                <summary>Datenquellen & Werte</summary>
                <pre>{JSON.stringify(a.evidence, null, 2)}</pre>
              </details>
            </>
          )}
          {["new", "input", "person", "edit", "doc"].includes(view) && (
            <EntryForm view={view} id={id} />
          )}
        </div>
      </div>
    </dialog>
  );
}

function TaskForm({ id, source }: { id: number; source?: number }) {
  const { s, today, run, busy } = useData();
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void run(
          "projects/" + id + "/tasks",
          {
            title: form.get("title"),
            due: form.get("due"),
            contact_id: Number(form.get("contact")) || null,
            dependency: Number(form.get("parent")) || null,
            last_contact: form.get("last") || null,
          },
          "POST",
          () => ({ view: "project", id }),
        );
      }}
    >
      <label>
        Aufgabe
        <input
          required
          name="title"
          defaultValue={
            source ? "Wirtschaftlichkeit mit neuen Anschlusskosten prüfen" : ""
          }
        />
      </label>
      <label>
        Fällig am
        <input
          required
          type="date"
          name="due"
          defaultValue={s.tasks.find((t) => t.id === source)?.due}
        />
      </label>
      <label>
        Voraussetzung
        <select className="block w-full mt-2" name="parent">
          <option value="">Keine</option>
          {s.tasks
            .filter((t) => !t.completed && t.project_id === id)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
        </select>
      </label>
      <label>
        Kontakt
        <select className="block w-full mt-2" name="contact">
          <option value="">Intern</option>
          {s.contacts
            .filter((c) => c.project_id === id)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Bereits angefragt am (optional)
        <input type="date" name="last" max={today} />
      </label>
      <small>
        Mit Kontakt und Versanddatum wird die ausstehende Rückmeldung überwacht.
      </small>
      <button className="primary" disabled={busy}>
        Aufgabe speichern
      </button>
    </form>
  );
}
