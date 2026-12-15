import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Check,
  ChartNoAxesCombined,
  ChevronRight,
  Clock3,
  FileSearch,
  Inbox,
  ListChecks,
  Network,
  RadioTower,
  RotateCcw,
  Send,
  ShieldAlert,
  Timer,
  GitBranch,
  LockKeyhole,
} from "lucide-react";
import { Box, DraftRow, Empty } from "./Dashboard";
import { agents, kinds } from "./de";
import { useData, date, type Mail, type State, type Audit } from "./model";
import { trace, workSteps } from "./Impact";
import { MiniGrid, money } from "./Grid";
const nodes = [
  ["Intake", Inbox, 10, 46, "Nachricht einordnen"],
  ["Grid", RadioTower, 30, 22, "Netzantwort einordnen"],
  ["Document", FileSearch, 30, 70, "Projektquellen finden"],
  ["Financial", ChartNoAxesCombined, 50, 22, "Kosten vergleichen"],
  ["Task", ListChecks, 50, 70, "Aufgaben anlegen"],
  ["Risk", ShieldAlert, 70, 22, "Abhängigkeiten prüfen"],
  ["Monitoring", Clock3, 70, 70, "Frist überwachen"],
  ["Communication", Send, 90, 46, "Entwurf vorbereiten"],
] as const;
const edges = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 4],
  [3, 5],
  [4, 6],
  [4, 5],
  [5, 7],
  [6, 7],
];
function match(s: State, m: Mail) {
  const t = s.tasks.find((t) => t.message_id === m.id);
  return s.actions.find((a) => a.task_id === t?.id);
}
function Evidence({
  item,
  events,
  reset,
}: {
  item: Audit;
  events: Audit[];
  reset: () => void;
}) {
  const { s, open } = useData();
  const i = events.indexOf(item);
  return (
    <>
      <button className="link" onClick={reset}>
        ← Zum Ergebnis
      </button>
      <h2>{agents[item.agent]} · Agent</h2>
      <strong>{item.title}</strong>
      <p>{item.reason}</p>
      {item.agent === "Financial" && item.evidence.delta != null && (
        <h3>{money(Number(item.evidence.delta) / 100)} Abweichung</h3>
      )}
      {item.agent === "Document" &&
        s.documents
          .filter((d) =>
            (item.evidence.documents as number[] | undefined)?.includes(d.id),
          )
          .map((d) => (
            <small key={d.id}>
              {d.title} · {date(d.added, true)}
            </small>
          ))}
      <small>
        Protokoll · {date(item.day, true)}
        {events[i + 1] && " · Danach folgt " + agents[events[i + 1].agent]}
      </small>
      <button className="btn" onClick={() => open("logs", item.id)}>
        Quellen & Protokoll <ArrowUpRight />
      </button>
    </>
  );
}
export function Assessment({ m }: { m: Mail }) {
  const f = m.analysis.facts;
  if (!f) return null;
  if (f.delta == null || f.price == null || !f.budget)
    return (
      <div>
        <h2>{m.analysis.task}</h2>
        <p>
          {f.area && f.area + " ha · "}
          {f.questions?.join(", ") ||
            (m.analysis.recommendation !== m.analysis.task
              ? m.analysis.recommendation
              : m.analysis.summary)}
        </p>
        {!!f.matches?.length && (
          <p>Passender Dokumenttitel im Bestand. Bitte Version prüfen.</p>
        )}
        {f.grid && (
          <p>
            {f.price != null ? money(f.price / 100) + " · " : ""}Netzstatus vor
            der Investition prüfen.
          </p>
        )}
      </div>
    );
  return (
    <div className="assessment">
      <div className="row justify-between">
        <strong>Netzanschluss</strong>
        <span className={"badge " + (f.delta > 0 ? "red" : "green")}>
          {f.delta > 0 ? "Über Budget" : "Im Budget"}
        </span>
      </div>
      <div className="amount">
        {f.delta > 0 ? "+" : ""}
        {money(f.delta / 100)}
      </div>
      <small>
        {f.percent?.toLocaleString("de-DE")} % Abweichung vom Budget
      </small>
      {(
        [
          ["Angebot", f.price / 100],
          ["Budget", f.budget],
        ] as const
      ).map(([label, n]) => (
        <div className="comparison" key={label}>
          <div className="row justify-between">
            {label}
            <b>{money(n)}</b>
          </div>
          <div className="track">
            <div
              style={{
                width: (100 * n) / Math.max(f.price! / 100, f.budget!) + "%",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
export function Pipeline({
  mid,
  autoplay = false,
}: {
  mid?: number;
  autoplay?: boolean;
}) {
  const { s, project, open } = useData();
  const options = s.messages.filter(
    (m) => m.project_id && s.tasks.some((t) => t.message_id === m.id),
  );
  const [id, pick] = useState(mid);
  const initial =
    options.find(
      (x) => x.analysis.intent === "offer" && match(s, x)?.status === "pending",
    ) ?? options[0];
  const chosen = id ?? initial?.id,
    [step, set] = useState(autoplay ? 0 : 100),
    [agent, select] = useState("");
  const m = options.find((m) => m.id === chosen) ?? initial;
  const all = m ? trace(s, m) : [];
  const events = all.filter(
    (e, i) => all.findIndex((r) => r.agent === e.agent) === i,
  );
  const running = step < events.length;
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => set((n) => n + 1), 760);
    return () => clearTimeout(timer);
  }, [step, running]);
  if (!m)
    return (
      <Box title="Agentennetzwerk">
        <Empty>Noch kein zugeordneter Vorgang</Empty>
      </Box>
    );
  const a = match(s, m),
    p = project(m.project_id)!;
  const seen = events.slice(0, step),
    current = seen.find((e) => e.agent === agent);
  const has = (i: number) => seen.some((e) => e.agent === nodes[i][0]);
  const latest = seen.at(-1);
  const minutes = workSteps(events).reduce(
    (total, step) => total + step.minutes,
    0,
  );
  function replay() {
    select("");
    set(running ? 100 : 0);
  }
  const decision = s.tasks.find((t) => t.message_id === m.id);
  const blocked = s.tasks.find(
    (t) =>
      t.dependency === decision?.id && !t.completed && !decision?.completed,
  );
  return (
    <section className="flowbox">
      <div className="process">
        <div className="flowhead">
          <div className="row">
            <Network />
            <h2>Agentennetzwerk</h2>
          </div>
          <button className="replay" onClick={replay}>
            {running ? (
              <>
                <Check size={14} />
                Ergebnis
              </>
            ) : (
              <>
                <RotateCcw size={14} />
                Ablauf abspielen
              </>
            )}
          </button>
        </div>
        <div className="case-select">
          {mid ? (
            <button onClick={() => open("mail", mid)}>{m.subject} ↗</button>
          ) : (
            <select
              aria-label="Vorgang im Netzwerk"
              value={m.id}
              onChange={(e) => {
                pick(+e.target.value);
                select("");
                set(100);
              }}
            >
              {options.map((x) => (
                <option key={x.id} value={x.id}>
                  {project(x.project_id)?.name} · {x.subject.split(" · ")[0]}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="canvas">
          <svg
            className="wires"
            viewBox="0 0 1000 300"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {edges.map(([a, b]) => {
              const [, , ax, ay] = nodes[a],
                [, , bx, by] = nodes[b],
                d =
                  "M" +
                  ax * 10 +
                  " " +
                  ay * 3 +
                  " C" +
                  (ax * 10 + 105) +
                  " " +
                  ay * 3 +
                  " " +
                  (bx * 10 - 105) +
                  " " +
                  by * 3 +
                  " " +
                  bx * 10 +
                  " " +
                  by * 3;
              return (
                <g
                  key={a + "-" + b}
                  className={has(a) && has(b) ? "wired" : ""}
                >
                  <path d={d} />
                  {has(a) && has(b) && (
                    <circle cx={(ax + bx) * 5} cy={(ay + by) * 1.5} r={3.6} />
                  )}
                </g>
              );
            })}
          </svg>
          {nodes.map(([key, Icon, x, y, action], i) => (
            <button
              key={key}
              title={action}
              aria-pressed={agent === key}
              disabled={!has(i)}
              onClick={() => select(agent === key ? "" : key)}
              className={
                "station " + (running && latest?.agent === key ? "now" : "")
              }
              style={{ left: x + "%", top: y + "%" }}
            >
              <span>
                <Icon />
                {has(i) && (
                  <em>
                    <Check size={10} />
                  </em>
                )}
              </span>
              <b>
                {key === "Communication" ? (
                  <>
                    <div className="longname">Kommunikation</div>
                    <div className="shortname">Antwort</div>
                  </>
                ) : (
                  agents[key]
                )}
              </b>
            </button>
          ))}
        </div>
        <div className="flowfoot">
          <div className="row">
            <GitBranch size={16} />
            {running
              ? "Wiedergabe · " + (latest?.title ?? "Start")
              : seen.length + " von 8 Agenten beteiligt"}
          </div>
          <button onClick={() => open("mail", m.id)}>
            Protokoll <ChevronRight size={14} />
          </button>
        </div>
      </div>
      <div className="verdict">
        {running ? (
          <>
            <div className="eyebrow">
              Wiedergabe · {step}/{events.length}
            </div>
            <h2>{latest?.title ?? "Nachricht eingegangen"}</h2>
            <p>{latest?.reason ?? m.body}</p>
          </>
        ) : current ? (
          <Evidence item={current} events={events} reset={() => select("")} />
        ) : (
          <>
            <div className="eyebrow">
              {p.name} {p.megawatts && " / " + p.megawatts + " MW"}
            </div>
            <Assessment m={m} />
            {!m.analysis.facts && <h2>{decision?.title}</h2>}
            {blocked && (
              <div className="row blocker">
                <LockKeyhole size={15} />
                {blocked.title} blockiert
              </div>
            )}
            <div className="actionsbar">
              {a ? (
                <button className="primary" onClick={() => open("draft", a.id)}>
                  {a.status === "pending"
                    ? "Entwurf prüfen"
                    : kinds[a.kind] + " ansehen"}{" "}
                  <ArrowRight />
                </button>
              ) : (
                <button className="primary" onClick={() => open("mail", m.id)}>
                  Vorgang prüfen
                </button>
              )}
            </div>
            <button
              className="saving"
              aria-label="Zeitvergleich"
              onClick={() => open("impact", m.id)}
            >
              <Timer size={15} /> Zeitmodell <b>{minutes} → 5 Min.</b>
              <ChevronRight size={14} />
            </button>
          </>
        )}
      </div>
    </section>
  );
}
export function Overview() {
  const { s, approvals, go, open, task } = useData();
  const [selected, select] = useState("");
  const [network, toggle] = useState(false);
  const entries = s.audit.filter((e) => e.agent === selected);
  const pending = approvals.map((a) => task(a.task_id));
  const waiting = s.tasks.filter((t) => t.waiting && !t.completed);
  const active = s.tasks.filter((t) => !t.completed && !t.dependency);
  const offer = s.messages.find(
    (m) =>
      (m.analysis.facts?.delta ?? 0) > 0 &&
      pending.some((t) => t.message_id === m.id),
  );
  const count = (n: number, single: string, multiple: string) =>
    n + " " + (n === 1 ? single : multiple);
  const grid = s.messages.filter((m) => m.analysis.facts?.grid);
  const costs = grid.filter((m) => m.analysis.facts?.delta != null);
  const missing = s.messages.filter((m) => m.analysis.missing && m.project_id);
  const assigned = s.messages.filter((m) => m.project_id);
  const risk = s.tasks.filter((t) => t.escalated);
  const summary: Record<string, string> = {
    Intake:
      count(assigned.length, "Nachricht", "Nachrichten") +
      " analysiert und zugeordnet",
    Document:
      count(missing.length, "fehlende Unterlage", "fehlende Unterlagen") +
      " erkannt",
    Grid: count(grid.length, "Netzantwort", "Netzantworten") + " ausgewertet",
    Financial:
      count(costs.length, "Angebot", "Angebote") +
      " mit dem Budget abgeglichen",
    Task:
      count(s.tasks.filter((t) => t.automatic).length, "Aufgabe", "Aufgaben") +
      " angelegt",
    Risk:
      count(risk.length, "kritischen Vorgang", "kritische Vorgänge") +
      " eskaliert",
    Monitoring:
      count(
        waiting.length,
        "ausstehende Rückmeldung",
        "ausstehende Rückmeldungen",
      ) + " unter Beobachtung",
    Communication:
      count(s.actions.length, "Antwort", "Antworten") + " vorbereitet",
  };
  const detail: Record<string, string> = {
    Intake: "Projekt und Absender prüfen",
    Document: "Unterlagen mit dem Projektbestand abgleichen",
    Grid: "Netzzusagen und Auflagen prüfen",
    Financial: "Kostenabweichungen berechnen",
    Task: "Fristen und Abhängigkeiten anlegen",
    Risk: "Blockaden und Eskalationen erkennen",
    Monitoring: "Offene Rückmeldungen und Fristen verfolgen",
    Communication: "Antworten zur Freigabe vorlegen",
  };
  const queue =
    selected === "Monitoring"
      ? waiting
      : selected === "Risk"
        ? active.filter((t) => t.escalated)
        : selected === "Task"
          ? active
          : [];
  return (
    <div className="ops">
      <section className="box watch">
        <div className="section-title">
          <h2>Agentenübersicht</h2>
          <button className="link" onClick={() => go(5)}>
            Aktionsprotokoll <ChevronRight size={15} />
          </button>
        </div>
        <div className="watchRow watchHead">
          <span>Agent</span>
          <span>Zuletzt ausgeführte Aktion</span>
          <span>Status</span>
        </div>
        {[0, 2, 1, 3, 4, 5, 6, 7].map((i) => {
          const [key, Icon] = nodes[i];
          const last = s.audit.find((e) => e.agent === key);
          const review = key === "Communication" && approvals.length > 0;
          const stale =
            key === "Monitoring" &&
            !s.preview &&
            Date.now() - Date.parse(s.rules.last_check) >= 130000;
          const expanded = selected === key;
          return (
            <div key={key}>
              <button
                className={"watchRow" + (review || stale ? " needs" : "")}
                aria-expanded={expanded}
                onClick={() => select(expanded ? "" : key)}
              >
                <strong>
                  <Icon size={17} />
                  {key} Agent
                </strong>
                <span>
                  {last || review || key === "Monitoring"
                    ? summary[key]
                    : "Noch keine Aktivität"}
                  {last && (
                    <small className="latest">
                      {s.projects.find((p) => p.id === last.project_id)?.name ??
                        "Nicht zugeordnet"}{" "}
                      · {last.title}
                    </small>
                  )}
                </span>
                <b className={!last && !review ? "idle" : ""}>
                  <i />
                  {stale
                    ? "Prüflauf ausstehend"
                    : review
                      ? approvals.length + " zur Freigabe"
                      : key === "Monitoring"
                        ? s.preview
                          ? "Aufzeichnung"
                          : "Überwachung"
                        : last
                          ? "Erledigt"
                          : "Bereit"}
                  <ChevronRight size={15} />
                </b>
              </button>
              {expanded && (
                <div className="watchDetail">
                  <strong>{detail[key]}</strong>
                  <p>
                    {review
                      ? "Wartet auf deine Entscheidung"
                      : queue.length
                        ? "Aktuell im Blick"
                        : "Kein laufender Auftrag"}
                  </p>
                  {queue.map((t) => (
                    <button
                      key={t.id}
                      className="link"
                      onClick={() => open("task", t.id)}
                    >
                      {t.title} · {date(t.due)}
                    </button>
                  ))}
                  {review &&
                    approvals.map((a) => <DraftRow a={a} key={a.id} />)}
                  <strong>Letzte Aktionen</strong>
                  {entries.map((e) => (
                    <button
                      className="listrow"
                      key={e.id}
                      onClick={() => open("logs", e.id)}
                    >
                      <small>{date(e.day)}</small>
                      <span className="grow">
                        {e.title} ·{" "}
                        {s.projects.find((p) => p.id === e.project_id)?.name}
                      </span>
                      <ChevronRight size={15} />
                    </button>
                  ))}
                  {!entries.length && <Empty />}
                </div>
              )}
            </div>
          );
        })}
      </section>
      {approvals.length > 0 && (
        <div className="decisionStrip">
          <div>
            <small>Deine Entscheidung</small>
            <h2>
              {offer
                ? s.projects.find((p) => p.id === offer.project_id)?.name +
                  " · Netzangebot " +
                  money(offer.analysis.facts!.delta! / 100) +
                  " über Budget"
                : pending[0].title}
            </h2>
            <span>
              {offer
                ? "Rückfrage zu Alternativen vorbereitet. Die Investition bleibt gesperrt."
                : "Der Versand wartet auf deine Freigabe."}
            </span>
          </div>
          <button
            className="primary"
            onClick={() =>
              open(
                "draft",
                (offer
                  ? approvals.find(
                      (a) => task(a.task_id).message_id === offer.id,
                    )
                  : approvals[0])!.id,
              )
            }
          >
            Entwurf prüfen <ArrowRight size={16} />
          </button>
        </div>
      )}
      <button
        className="link"
        aria-expanded={network}
        onClick={() => toggle(!network)}
      >
        <Network size={16} /> Agentennetzwerk{" "}
        {network ? "ausblenden" : "anzeigen"}
      </button>
      {network && <Pipeline />}
      <div className="lower">
        <Box
          title="Handlungsbedarf"
          extra={
            <button className="link" onClick={() => go(3)}>
              Alle Freigaben
            </button>
          }
        >
          {approvals.slice(0, 5).map((a) => (
            <DraftRow a={a} key={a.id} />
          ))}
          {!approvals.length && <Empty />}
        </Box>
        <MiniGrid />
      </div>
    </div>
  );
}
