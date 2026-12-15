export { pages, statuses, health } from "./de";
import { createContext, useContext } from "react";
export type Project = {
  id: number;
  name: string;
  phase: string;
  grid_budget: number | null;
  latitude: number | null;
  longitude: number | null;
  operator: string | null;
  megawatts: number | null;
  baseline: string | null;
  baseline_cost: number | null;
  response_days: number | null;
  kind: string;
  owner: string;
  progress: number;
};
export type Entry = { id: number; project_id: number };
export type Contact = Entry & {
  name: string;
  email: string;
  role: string;
  company: string;
};
export type Task = Entry & {
  title: string;
  started: string;
  due: string;
  completed: string | null;
  dependency: number | null;
  waiting: boolean;
  escalated: string | null;
  message_id: number | null;
  contact_id: number | null;
  automatic: boolean;
  reminders: number;
};
export type Mail = Entry & {
  event_id: string;
  sender: string;
  received: string;
  subject: string;
  body: string;
  analysis: {
    intent: string;
    facts?: {
      price?: number;
      budget?: number;
      delta?: number;
      percent?: number;
      grid?: string;
      questions?: string[];
      area?: string;
      matches?: number[];
    };
    summary: string;
    urgent: boolean;
    missing: string | null;
    deadline: string | null;
    task: string | null;
    recommendation: string;
  };
};
export type Draft = Entry & {
  task_id: number;
  kind: string;
  created: string;
  recipient: string;
  subject: string;
  body: string;
  status: string;
  version: number;
  wake: string | null;
  sent: string | null;
};
export type Doc = Entry & { title: string; body: string; added: string };
export type Audit = Entry & {
  day: string;
  agent: string;
  title: string;
  reason: string;
  evidence: Record<string, unknown>;
};
export type User = { name: string; role: string; projects: number[] };
export type State = {
  preview?: boolean;
  projects: Project[];
  contacts: Contact[];
  tasks: Task[];
  messages: Mail[];
  documents: Doc[];
  actions: Draft[];
  audit: Audit[];
  rules: {
    today: string;
    mode: string;
    interval_days: number;
    alert_days: number;
    max_reminders: number;
    auto_follow: boolean;
    last_check: string;
  };
  user: User;
  users: User[];
  provider: string;
  smtp: boolean;
  scenarios: string[];
  targets: number[];
  ai_available: boolean;
};
export type Panel =
  | "recalculate"
  | "flow"
  | "impact"
  | "task"
  | "demo"
  | "search"
  | "mail"
  | "draft"
  | "project"
  | "input"
  | "contact"
  | "new"
  | "reset"
  | "logs"
  | "edit"
  | "person"
  | "doc"
  | "due";
export type Overlay = { view: Panel; id?: number };
type UI = {
  s: State;
  go: (page: number) => void;
  open: (view: Panel, id?: number) => void;
  close: () => void;
  busy: boolean;
  run: (
    path: string,
    data?: unknown,
    method?: string,
    next?: (r: Record<string, number>) => Overlay | null,
  ) => Promise<void>;
};
export const Context = createContext<UI>(null!);
export const useApp = () => useContext(Context);
export const days = (a: string, b: string) =>
  Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
export const date = (day: string, full = false) =>
  new Date(day + "T12:00:00").toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "short",
    year: full ? "numeric" : undefined,
  });
export const relative = (n: number) =>
  n < 0
    ? Math.abs(n) + " T. überfällig"
    : n === 0
      ? "Heute"
      : n === 1
        ? "Morgen"
        : "In " + n + " Tagen";
export const pending = (a: Draft) => a.status === "pending";
export const tone = ["green", "amber", "red"];
export function useData() {
  const app = useApp(),
    { s } = app,
    today = s.rules.today;
  const project = (id: number) => s.projects.find((p) => p.id === id);
  const task = (id: number) => s.tasks.find((t) => t.id === id)!;
  const active = s.tasks
    .filter((t) => !t.completed)
    .sort((a, b) => a.due.localeCompare(b.due));
  const blocked = (t: Task) => !!t.dependency && !task(t.dependency)?.completed;
  const risk = (id: number) =>
    Math.max(
      0,
      ...active
        .filter((t) => t.project_id === id)
        .map((t) =>
          t.due < today || t.escalated
            ? 2
            : blocked(t) || days(t.due, today) <= 3
              ? 1
              : 0,
        ),
    );
  const approvals = s.actions
    .filter(pending)
    .sort((a, b) => task(a.task_id).due.localeCompare(task(b.task_id).due));
  const admin = s.user.role === "admin",
    manager = admin || s.user.role === "manager",
    editor = manager || s.user.role === "editor";
  return {
    ...app,
    today,
    project,
    task,
    active,
    blocked,
    risk,
    approvals,
    admin,
    manager,
    editor,
    demo: s.rules.mode === "demo",
  };
}
let token = "";
export function setToken(value: string) {
  token = value;
}
export async function request<T>(
  path: string,
  data?: unknown,
  method = "GET",
): Promise<T> {
  const fixture = document.getElementById("fixture");
  if (fixture) {
    const snapshot: State = JSON.parse(fixture.textContent!);
    if (path === "state") return snapshot as T;
    if (path.startsWith("state?")) {
      const id = Number(path.split("=")[1]);
      if (!snapshot.projects.some((p) => p.id === id))
        throw Error("Projekt nicht gefunden");
      const belongs = (item: Entry) => item.project_id === id;
      return {
        ...snapshot,
        projects: snapshot.projects.filter((p) => p.id === id),
        messages: snapshot.messages.filter(belongs),
        contacts: snapshot.contacts.filter(belongs),
        documents: snapshot.documents.filter(belongs),
        tasks: snapshot.tasks.filter(belongs),
        actions: snapshot.actions.filter(belongs),
        audit: snapshot.audit.filter(belongs),
        targets: [],
        scenarios: [],
      } as T;
    }
    if (path.includes("/search?")) {
      const q = decodeURIComponent(path.split("q=")[1]).toLowerCase();
      return snapshot.documents.filter(
        (d) =>
          d.project_id === Number(path.split("/")[1]) &&
          (d.title + " " + d.body).toLowerCase().includes(q),
      ) as T;
    }
    throw Error("Nur in der lokalen Anwendung verfügbar");
  }
  const res = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (res.status === 401) throw Error("login");
  if (!res.ok) {
    const detail = (await res.json().catch(() => ({}))).detail;
    throw Error(
      typeof detail === "string" ? detail : "Eingaben oder Verbindung prüfen.",
    );
  }
  return res.json();
}
