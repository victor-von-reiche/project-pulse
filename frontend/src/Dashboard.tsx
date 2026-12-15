import { kinds, agents } from "./de";
import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  BatteryCharging,
  ChevronRight,
  Clock3,
  ListChecks,
  FileText,
  MailCheck,
  ShieldAlert,
  SunMedium,
  Layers3,
  Radio,
  UserRound,
  Inbox,
  CheckCheck,
  FileSignature,
  Landmark,
  ChartNoAxesCombined,
  Send,
} from "lucide-react";
import {
  useData,
  health,
  tone,
  days,
  relative,
  date,
  type Draft,
  type Project,
  type Audit,
} from "./model";

export function Box({
  title,
  extra,
  children,
  cls = "",
}: {
  title: string;
  extra?: ReactNode;
  children: ReactNode;
  cls?: string;
}) {
  return (
    <section className={"box " + cls}>
      <div className="section-title">
        <h2>{title}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}
export function Empty({
  children = "Keine offenen Einträge",
}: {
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <CheckCheck />
      {children}
    </div>
  );
}
export function Mark({ p }: { p: Project }) {
  const Icon =
    p.kind === "Batteriespeicher"
      ? BatteryCharging
      : p.kind === "Hybrid"
        ? Layers3
        : SunMedium;
  return (
    <span
      className={
        "mark " +
        (p.kind === "Batteriespeicher"
          ? "sky"
          : p.kind === "Hybrid"
            ? "violet"
            : "gold")
      }
    >
      <Icon size={18} />
    </span>
  );
}
export function DraftRow({ a }: { a: Draft }) {
  const { today, task, project, open, s } = useData(),
    t = task(a.task_id),
    diff = days(t.due, today);
  const intent = s.messages.find((m) => m.id === t.message_id)?.analysis.intent;
  const Icon =
    a.kind === "follow_up"
      ? Send
      : intent === "contract"
        ? FileSignature
        : intent === "deadline"
          ? Landmark
          : intent === "status"
            ? ChartNoAxesCombined
            : FileText;
  return (
    <button className="listrow" onClick={() => open("draft", a.id)}>
      <span className="mark neutral">
        <Icon />
      </span>
      <div className="grow min-w-0">
        <strong>{t.title}</strong>
        <small>
          {project(a.project_id)?.name} <span>·</span> {kinds[a.kind]}
        </small>
      </div>
      {a.status === "pending" ? (
        <span
          className={
            "badge " + (diff < 0 ? "red" : diff <= 3 ? "amber" : "gray")
          }
        >
          <Clock3 size={13} />
          {relative(diff)}
        </span>
      ) : (
        <small>{date(a.created)}</small>
      )}
      <ChevronRight className="chev" />
    </button>
  );
}
export function Portfolio({ short = false }: { short?: boolean }) {
  const { s, risk, open, go } = useData(),
    [filter, set] = useState(-1),
    [q, search] = useState("");
  const items = s.projects.filter(
    (p) =>
      (filter === -1 || risk(p.id) === filter) &&
      [p.name, p.kind, p.owner, p.phase]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <Box
      title="Projektportfolio"
      extra={
        short ? (
          <button className="link" onClick={() => go(1)}>
            Alle Projekte <ArrowRight />
          </button>
        ) : null
      }
    >
      {!short && (
        <div className="tools">
          <input
            placeholder="Projekte suchen …"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Projektstatus"
            onChange={(e) => set(+e.target.value)}
          >
            <option value="-1">Alle Status</option>
            {health.map((v, i) => (
              <option value={i} key={i}>
                {v}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Projekt</th>
              <th>Phase</th>
              <th>Fortschritt</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {items.slice(0, short ? 5 : undefined).map((p) => (
              <tr key={p.id} onClick={() => open("project", p.id)}>
                <td>
                  <button className="row">
                    <Mark p={p} />
                    <strong>{p.name}</strong>
                  </button>
                </td>
                <td>{p.phase}</td>
                <td>
                  <div className="row">
                    <progress value={p.progress} max={100} />
                    {p.progress} %
                  </div>
                </td>
                <td>
                  <span className={"badge " + tone[risk(p.id)]}>
                    <i />
                    {health[risk(p.id)]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!items.length && <Empty />}
    </Box>
  );
}
export function EventRow({ item }: { item: Audit }) {
  const { open, project } = useData();
  const [Icon, color] = (
    {
      Task: [ListChecks, "violet"],
      Risk: [ShieldAlert, "rose"],
      Monitoring: [Radio, "gold"],
      Intake: [Inbox, "blue"],
      Communication: [MailCheck, "mint"],
    } as const
  )[item.agent as "Task"] ?? [UserRound, "neutral"];
  return (
    <button className="listrow event" onClick={() => open("logs", item.id)}>
      <span className={"mark " + color}>
        <Icon />
      </span>
      <div className="grow">
        <strong>{item.title}</strong>
        <small>
          {agents[item.agent] || item.agent} ·{" "}
          {project(item.project_id)?.name || "System"}
        </small>
      </div>
      <small>{date(item.day)}</small>
    </button>
  );
}
