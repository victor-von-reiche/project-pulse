import { Assessment } from "./Operations";
import { intents, kinds, filters, agents } from "./de";
import { useState, type FormEvent } from "react";
import {
  ChevronRight,
  Clock3,
  Plus,
  ShieldAlert,
  Mail,
  Search,
  FileText,
  Check,
  TriangleAlert,
} from "lucide-react";
import {
  useData,
  days,
  date,
  relative,
  statuses,
  request,
  type Doc,
  type Mail as Message,
  type Task,
  type Project,
} from "./model";
import { Box, DraftRow, Empty, EventRow } from "./Dashboard";

export function MailRow({ m }: { m: Message }) {
  const { open, project } = useData();
  return (
    <button className="listrow" onClick={() => open("mail", m.id)}>
      <span className="mark blue">
        <Mail />
      </span>
      <div className="grow">
        <strong>{m.subject}</strong>
        <small>
          {m.sender} · {project(m.project_id)?.name || "Zuordnung prüfen"}
        </small>
      </div>
      <span
        className={
          "badge " +
          (!m.project_id ? "amber" : m.analysis.urgent ? "red" : "gray")
        }
      >
        {intents[m.analysis.intent]}
      </span>
      <small>{date(m.received)}</small>
    </button>
  );
}
export function TaskRow({ t }: { t: Task }) {
  const { s, open, project, today, manager, editor, blocked, task, run, busy } =
    useData();
  const draft = s.actions.find(
    (a) => a.task_id === t.id && ["pending", "deferred"].includes(a.status),
  );
  return (
    <div className="taskrow">
      <div className="row">
        <strong className="grow">{t.title}</strong>
        <span
          className={
            "badge " + (t.completed ? "green" : t.due < today ? "red" : "gray")
          }
        >
          {t.completed ? "Erledigt" : relative(days(t.due, today))}
        </span>
      </div>
      <small>
        {project(t.project_id)?.name} · {date(t.due, true)}{" "}
        {t.escalated && " · Eskaliert"}
      </small>
      {blocked(t) && <p>Blockiert durch {task(t.dependency!).title}</p>}
      {t.waiting && !t.completed && (
        <p>Wartet auf Rückmeldung · {t.reminders} Erinnerungen</p>
      )}
      <div className="row wrap">
        {draft && (
          <button className="link" onClick={() => open("draft", draft.id)}>
            Zum Entwurf <ChevronRight />
          </button>
        )}
        {!t.completed && !blocked(t) && editor && (!draft || manager) && (
          <button
            className="link"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  "Aufgabe abschließen und offene Entwürfe dazu verwerfen?",
                )
              )
                void run("tasks/" + t.id + "/complete");
            }}
          >
            <Check />
            Abschließen
          </button>
        )}
      </div>
    </div>
  );
}
export function Inbox() {
  const { s } = useData(),
    [filter, set] = useState("all"),
    [q, search] = useState("");
  const items = s.messages
    .filter(
      (m) =>
        (filter === "all" ||
          (filter === "review"
            ? !m.project_id
            : filter === "urgent"
              ? m.analysis.urgent
              : !!m.analysis.task)) &&
        [m.body, m.sender, m.subject]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(!b.project_id) - Number(!a.project_id) ||
        Number(b.analysis.urgent) - Number(a.analysis.urgent),
    );
  return (
    <Box title="Eingehende Nachrichten">
      <div className="tools">
        <input
          type="search"
          placeholder="Nachrichten durchsuchen …"
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Priorität" onChange={(e) => set(e.target.value)}>
          {["all", "review", "urgent", "actionable"].map((v) => (
            <option key={v} value={v}>
              {filters[v]}
            </option>
          ))}
        </select>
      </div>
      {items.map((m) => (
        <MailRow key={m.id} m={m} />
      ))}
      {!items.length && <Empty />}
    </Box>
  );
}
export function Center() {
  const { s, active, approvals } = useData(),
    [tab, set] = useState("pending");
  const drafts =
    tab === "pending"
      ? approvals
      : s.actions.filter((a) =>
          tab === "deferred"
            ? a.status === "deferred"
            : !["deferred", "pending"].includes(a.status),
        );
  const tasks = active.filter((t) =>
    tab === "escalated"
      ? t.escalated
      : s.messages.find((m) => m.id === t.message_id)?.analysis.missing,
  );
  return (
    <Box title="Entscheidungen">
      <Tabs
        options={["pending", "deferred", "escalated", "missing", "history"]}
        value={tab}
        set={set}
      />
      {["escalated", "missing"].includes(tab) ? (
        tasks.length ? (
          tasks.map((t) => <TaskRow key={t.id} t={t} />)
        ) : (
          <Empty />
        )
      ) : drafts.length ? (
        drafts.map((a) => (
          <div key={a.id}>
            {tab !== "pending" && (
              <small className="px-5 pt-4">
                {statuses[a.status]}{" "}
                {a.status === "deferred" && a.wake && "bis " + date(a.wake)}
              </small>
            )}
            <DraftRow a={a} />
          </div>
        ))
      ) : (
        <Empty />
      )}
    </Box>
  );
}
export function Tabs({
  options,
  value,
  set,
}: {
  options: string[];
  value: string;
  set: (v: string) => void;
}) {
  return (
    <div className="tabs">
      {options.map((v) => (
        <button key={v} aria-pressed={value === v} onClick={() => set(v)}>
          {filters[v] || agents[v] || v}
        </button>
      ))}
    </div>
  );
}
export function Contacts() {
  const { s, project, open, active } = useData(),
    [q, set] = useState("");
  return (
    <Box title="Ansprechpartner">
      <div className="tools">
        <input
          type="search"
          placeholder="Kontakt, Rolle oder Projekt …"
          onChange={(e) => set(e.target.value)}
        />
      </div>
      {s.contacts
        .filter((c) =>
          [c.name, c.company, c.role, project(c.project_id)?.name]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase()),
        )
        .map((c) => (
          <button
            className="listrow"
            key={c.id}
            onClick={() => open("contact", c.id)}
          >
            <span className="avatar">{initials(c.name)}</span>
            <div className="grow">
              <strong>
                {c.name} · {c.company}
              </strong>
              <small>
                {c.role} · {project(c.project_id)?.name}
              </small>
            </div>
            {active.some((t) => t.contact_id === c.id && t.waiting) && (
              <span className="badge amber">Antwort offen</span>
            )}
            <ChevronRight />
          </button>
        ))}
    </Box>
  );
}
export function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
}
export function Activity() {
  const { s } = useData(),
    [filter, set] = useState("all");
  return (
    <div className="stack">
      <Box
        title="Aktionsprotokoll"
        extra={
          <span className="badge green">
            <Clock3 />
            Prüflauf {new Date(s.rules.last_check).toLocaleTimeString("de-DE")}
          </span>
        }
      >
        <Tabs
          options={[
            "all",
            "Intake",
            "Document",
            "Grid",
            "Financial",
            "Task",
            "Monitoring",
            "Communication",
            "Risk",
            "manual",
          ]}
          value={filter}
          set={set}
        />
        {s.audit
          .filter(
            (a) =>
              filter === "all" ||
              filter === a.agent ||
              (filter === "manual" &&
                ![
                  "Intake",
                  "Document",
                  "Grid",
                  "Financial",
                  "Task",
                  "Risk",
                  "Communication",
                  "Monitoring",
                ].includes(a.agent)),
          )
          .map((a) => (
            <EventRow key={a.id} item={a} />
          ))}
      </Box>
    </div>
  );
}
export function Timeline({ p }: { p: Project }) {
  const { s, open, blocked, today } = useData(),
    [id, set] = useState(0);
  const tasks = s.tasks
    .filter((t) => t.project_id === p.id)
    .sort((a, b) => a.started.localeCompare(b.started));
  if (!tasks.length) return <Empty>Keine Aufgaben</Empty>;
  const start = tasks[0].started,
    end = [today, ...tasks.map((t) => t.due)].sort().at(-1)!,
    length = Math.max(1, days(end, start));
  return (
    <>
      <div className="row justify-between">
        <small>{date(start)}</small>
        <small>{date(end)}</small>
      </div>
      {tasks.map((t) => (
        <div key={t.id}>
          <button
            className="timeline"
            onClick={() => set(id === t.id ? 0 : t.id)}
          >
            <div className="row justify-between">
              {t.title}
              <small>{date(t.due)}</small>
            </div>
            <div>
              <i
                style={{
                  left:
                    Math.min(98, (days(t.started, start) / length) * 100) + "%",
                  width:
                    Math.max(2, (days(t.due, t.started) / length) * 100) + "%",
                  background: t.completed
                    ? "#1bac83"
                    : t.due < today
                      ? "#e56762"
                      : blocked(t)
                        ? "#e2af4d"
                        : "#476cf1",
                }}
              />
            </div>
          </button>
          {t.id === id && <TaskRow t={t} />}
        </div>
      ))}
      <button className="link" onClick={() => open("due")}>
        Alle Projektfristen anzeigen
      </button>
    </>
  );
}
function Memory({ id }: { id: number }) {
  const { s, open, editor } = useData(),
    [results, set] = useState<Doc[] | null>(null),
    [error, fail] = useState("");
  async function find(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get("q") as string;
    fail("");
    try {
      set(
        q
          ? await request<Doc[]>(
              "projects/" + id + "/search?q=" + encodeURIComponent(q),
            )
          : null,
      );
    } catch {
      fail("Suche fehlgeschlagen");
    }
  }
  return (
    <>
      <form className="row" onSubmit={find}>
        <input
          name="q"
          placeholder={s.preview ? "Textsuche …" : "Semantische Suche …"}
          onChange={(e) => {
            if (!e.target.value) set(null);
          }}
        />
        <button className="btn" aria-label="Suchen">
          <Search />
        </button>
      </form>
      {error}
      {editor && (
        <button className="link" onClick={() => open("doc", id)}>
          <Plus />
          Dokument erfassen
        </button>
      )}
      {results?.length === 0 && <Empty />}
      {(results ?? s.documents.filter((d) => d.project_id === id)).map((d) => (
        <details key={d.id}>
          <summary>
            <FileText size={16} /> {d.title}
          </summary>
          <p>{d.body}</p>
        </details>
      ))}
    </>
  );
}
export function ProjectView({ id }: { id: number }) {
  const { s, project, open, manager, editor } = useData(),
    p = project(id)!,
    [tab, set] = useState("tasks");
  return (
    <>
      <small>
        {p.kind} · {p.phase} · {p.progress} % · {p.owner}
      </small>
      {manager && (
        <div className="row wrap">
          <button className="btn" onClick={() => open("edit", id)}>
            Projekt bearbeiten
          </button>
          <button className="btn" onClick={() => open("person", id)}>
            <Plus />
            Kontakt
          </button>
        </div>
      )}
      <Tabs
        options={["tasks", "timeline", "memory", "history", "contacts"]}
        value={tab}
        set={set}
      />
      {tab === "tasks" && editor && (
        <button className="link" onClick={() => open("task", id)}>
          <Plus />
          Aufgabe oder Rückfrage erfassen
        </button>
      )}
      {tab === "tasks" &&
        s.tasks
          .filter((t) => t.project_id === id)
          .map((t) => <TaskRow key={t.id} t={t} />)}
      {tab === "timeline" && <Timeline p={p} />}
      {tab === "memory" && <Memory id={id} />}
      {tab === "history" &&
        s.audit
          .filter((a) => a.project_id === id)
          .map((a) => <EventRow key={a.id} item={a} />)}
      {tab === "contacts" &&
        s.contacts
          .filter((c) => c.project_id === id)
          .map((c) => (
            <button
              className="btn"
              key={c.id}
              onClick={() => open("contact", c.id)}
            >
              {c.name} · {c.role}
            </button>
          ))}
    </>
  );
}
export function MailView({ id }: { id: number }) {
  const { s, open, run, busy, project } = useData(),
    m = s.messages.find((m) => m.id === id)!,
    a = m.analysis,
    [pid, set] = useState(0);
  const task = s.tasks.find((t) => t.message_id === id);
  return (
    <>
      <h3>{m.subject}</h3>
      <small>
        {m.sender} · {date(m.received, true)}
      </small>
      <p className="paper">{m.body}</p>
      <h3>Analyse · {intents[a.intent]}</h3>
      <p>{a.summary}</p>
      {a.missing && (
        <span className="badge amber">
          <TriangleAlert />
          {a.missing} fehlt
        </span>
      )}
      <p>
        Frist · {a.deadline ? date(a.deadline, true) : "Keine explizite Frist"}
        <br />
        Empfehlung · {a.recommendation}
      </p>
      {m.project_id ? (
        <button className="link" onClick={() => open("project", m.project_id)}>
          {project(m.project_id)?.name}
          <ChevronRight />
        </button>
      ) : (
        <div className="row">
          <select onChange={(e) => set(+e.target.value)}>
            <option value="0">Projekt auswählen</option>
            {s.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            disabled={busy || !pid}
            className="primary"
            onClick={() => run("messages/" + id + "/assign/" + pid)}
          >
            Zuordnen
          </button>
        </div>
      )}
      {a.facts && <Assessment m={m} />}
      {task && (
        <button className="link" onClick={() => open("flow", id)}>
          Agentenablauf ansehen
        </button>
      )}
      {task && <TaskRow t={task} />}{" "}
      {s.audit
        .filter(
          (a) =>
            a.evidence.message === id || (task && a.evidence.task === task.id),
        )
        .map((a) => (
          <EventRow key={a.id} item={a} />
        ))}
    </>
  );
}
export function DraftView({ id }: { id: number }) {
  const { s, open, run, busy, task, manager, demo } = useData();
  const a = s.actions.find((a) => a.id === id)!,
    t = task(a.task_id),
    [body, set] = useState(a.body),
    [version] = useState(a.version);
  const editable = manager && ["pending", "deferred"].includes(a.status);
  const evidence = s.audit.find(
    (x) =>
      x.evidence.action === id &&
      x.agent === "Communication" &&
      x.evidence.documents,
  )?.evidence.documents as number[] | undefined;
  const source = s.messages.find((m) => m.id === t.message_id);
  function decide(decision: string) {
    if (
      decision === "approve" &&
      !demo &&
      !window.confirm(
        "Diese Nachricht jetzt extern an " + a.recipient + " versenden?",
      )
    )
      return;
    void run("actions/" + id, { version, body, decision }, "POST", () => null);
  }
  return (
    <>
      <div className="row wrap">
        <span className="badge blue">{kinds[a.kind]}</span>
        <span className="badge gray">{statuses[a.status]}</span>
        {t.escalated && (
          <span className="badge red">
            <ShieldAlert />
            Eskaliert
          </span>
        )}
      </div>
      {source?.analysis.facts?.grid && <Assessment m={source} />}
      <h3>{a.subject}</h3>
      <p>An · {a.recipient}</p>
      {t.message_id && (
        <button className="link" onClick={() => open("mail", t.message_id!)}>
          Original und Analyse ansehen <ChevronRight />
        </button>
      )}
      {editable && source?.analysis.intent === "offer" && (
        <div className="stack">
          <small>Antwortvariante wählen · ersetzt den Entwurf</small>
          <div className="row wrap">
            <button className="btn" onClick={() => set(a.body)}>
              Alternativen anfragen
            </button>
            <button
              className="btn"
              onClick={() =>
                set(
                  a.body.split("\n\n")[0] +
                    "\n\nkönnen wir die Kostenaufteilung und mögliche Ausbauvarianten gemeinsam besprechen? Diese Anfrage enthält keine Zusage.\n\nFreundliche Grüße\n" +
                    s.projects.find((p) => p.id === t.project_id)?.owner,
                )
              }
            >
              Verhandlung vorbereiten
            </button>
            <button className="link" onClick={() => open("recalculate", t.id)}>
              Wirtschaftlichkeit neu prüfen lassen
            </button>
          </div>
        </div>
      )}
      <textarea
        aria-label="Entwurf"
        rows={8}
        value={body}
        readOnly={!editable}
        onChange={(e) => set(e.target.value)}
      />
      {editable && (
        <>
          <small>
            {demo
              ? "Demo · Der Versand wird nur simuliert."
              : "Externes Senden erfordert deine Freigabe."}{" "}
            Die Aufgabe bleibt bis zum Abschluss offen.
          </small>
          <fieldset disabled={busy || !body.trim()} className="row wrap">
            <button className="primary" onClick={() => decide("approve")}>
              Freigeben & {demo ? "simulieren" : "senden"}
            </button>
            <button className="btn" onClick={() => decide("save")}>
              Speichern
            </button>
            <button className="btn" onClick={() => decide("defer")}>
              +3 Tage
            </button>
            <button className="btn danger" onClick={() => decide("reject")}>
              Ablehnen
            </button>
          </fieldset>
        </>
      )}
      <h3>Projektkontext</h3>
      {evidence
        ?.map((i) => s.documents.find((d) => d.id === i)!)
        .filter(Boolean)
        .map((d) => (
          <details key={d.id}>
            <summary>{d.title}</summary>
            <p>{d.body}</p>
          </details>
        ))}
      <button className="link" onClick={() => open("project", t.project_id)}>
        Aufgaben und Abhängigkeiten <ChevronRight />
      </button>
    </>
  );
}
