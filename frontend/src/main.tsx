import { advance, start } from "./gridWorkflow";
import { Connection } from "./Connection";
import { roles } from "./de";
import { useEffect, useState, useRef, useReducer } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  LayoutDashboard,
  FolderKanban,
  Inbox,
  ListChecks,
  Users,
  Workflow,
  ChartColumn,
  Settings2,
  PanelLeft,
  ChevronRight,
  Search,
  Play,
  Plus,
  CalendarDays,
  Menu,
  Radio,
  MapPinned,
} from "lucide-react";
import "@fontsource-variable/geist/index.css";
import "./style.css";
import {
  Context,
  pages,
  date,
  pending,
  request,
  setToken,
  type Overlay,
  type State,
} from "./model";
import { Grid } from "./Grid";
import { Overview } from "./Operations";
import "./console.css";
import { Portfolio } from "./Dashboard";
import {
  Inbox as InboxPage,
  Center,
  Activity as ActivityPage,
  Contacts,
  initials,
} from "./Work";
import { Drawer } from "./Panels";
import { Analytics, Settings } from "./Analytics";

const icons = [
  LayoutDashboard,
  FolderKanban,
  Inbox,
  ListChecks,
  Users,
  Workflow,
  ChartColumn,
  Settings2,
  MapPinned,
];
const components = [
  Overview,
  Portfolio,
  InboxPage,
  Center,
  Contacts,
  ActivityPage,
  Analytics,
  Settings,
  Grid,
];
const descriptions = [
  "Dein Portfolio und die wichtigsten Entscheidungen auf einen Blick.",
  "Phasen, Fortschritt und Risiken im Portfolio.",
  "Nachrichten nach Handlungsbedarf priorisiert.",
  "Prüfe Entwürfe und entscheide über den Versand.",
  "Ansprechpartner, Projekte und Rückmeldungen.",
  "Entscheidungen und verwendete Informationen der acht Agenten.",
  "Bearbeitungszeiten und wirtschaftliches Potenzial.",
  "Regeln, Integrationen und Zugriffsrechte.",
  "Anschlusskosten, Bearbeitungszeiten und Rückmeldungen im Portfolio.",
];
function App() {
  const [s, set] = useState<State>(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [toast, notify] = useState(""),
    [page, jump] = useState(0),
    [panels, show] = useState<Overlay[]>([]),
    [compact, toggle] = useState(false),
    [mobile, menu] = useState(false);
  const [scope, choose] = useState<number | undefined>(
    () => Number(location.hash.match(/^#project-(\d+)$/)?.[1]) || undefined,
  );
  useEffect(() => {
    if (s)
      history.replaceState(
        null,
        "",
        location.href.split("#")[0] + (scope ? "#project-" + scope : ""),
      );
  }, [scope, !!s]);
  const workflow = useReducer(advance, undefined, start);
  const [workspace, enter] = useState(!!scope);
  const sequence = useRef(0);
  const endpoint = (id?: number) =>
    id === undefined ? "state" : "state?project_id=" + id;
  async function switchScope(id?: number) {
    if (busy) return;
    const version = ++sequence.current;
    lock(true);
    close();
    try {
      const data = await request<State>(endpoint(id));
      if (version !== sequence.current) return;
      set(data);
      close();
      choose(id);
      jump(id === undefined ? 1 : 0);
      fail("");
      menu(false);
      window.scrollTo(0, 0);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const overlay = panels.at(-1),
    close = () => show([]);
  function open(view: Overlay["view"], id?: number) {
    if (view === "project" && id && scope !== id) {
      void switchScope(id);
      return;
    }
    show((p) => [...p, { view, id }]);
    menu(false);
  }
  function go(n: number) {
    if (n === 1 && scope) {
      void switchScope();
      return;
    }
    jump(n);
    menu(false);
    close();
    window.scrollTo(0, 0);
  }
  async function refresh() {
    try {
      const version = ++sequence.current;
      const data = await request<State>(endpoint(scope));
      if (version !== sequence.current) return;
      set(data);
      fail("");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  useEffect(() => {
    void refresh();
    const key = (e: KeyboardEvent) => {
      if (document.querySelector(".field")) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        show([{ view: "search" }]);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (busy || overlay) return;
    const t = setInterval(refresh, 30000);
    return () => clearInterval(t);
  }, [busy, overlay, scope]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(t);
  }, [toast]);
  async function run(
    path: string,
    data?: unknown,
    method = "POST",
    next?: (r: Record<string, number>) => Overlay | null,
  ) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      const r = await request<Record<string, number>>(path, data, method);
      ++sequence.current;
      const fresh = await request<State>(endpoint(scope));
      set(fresh);
      if (next) {
        const panel = next(r);
        if (panel?.view === "project" && panel.id && !scope) {
          set(await request<State>(endpoint(panel.id)));
          choose(panel.id);
          jump(0);
          show([]);
        } else show(panel ? [panel] : []);
      }
      notify(
        path === "demo/reset"
          ? "Demo zurückgesetzt"
          : path.startsWith("demo/advance")
            ? "Überwachung ausgeführt"
            : "Änderung gespeichert",
      );
    } catch (e) {
      const message = (e as Error).message;
      if (overlay) window.alert(message);
      else fail(message);
    } finally {
      lock(false);
    }
  }
  if (!s)
    return (
      <div className="login">
        <Activity />
        {error === "login" ? (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              setToken(String(new FormData(e.currentTarget).get("token")));
              void refresh();
            }}
          >
            <h2>Project Pulse</h2>
            <input
              name="token"
              type="password"
              placeholder="Zugangsschlüssel"
              required
            />
            <button className="primary">Anmelden</button>
          </form>
        ) : error ? (
          <button
            className="btn"
            onClick={() => (scope ? void switchScope() : void refresh())}
          >
            {scope ? "Zurück zum Portfolio" : "Erneut verbinden"}
          </button>
        ) : (
          "Project Pulse wird geladen …"
        )}
      </div>
    );
  if (!workspace && s.rules.mode === "demo" && !scope)
    return (
      <Connection
        workflow={workflow}
        portfolio={() => {
          enter(true);
          go(1);
        }}
      />
    );
  const Page = components[page],
    demo = !scope && s.rules.mode === "demo",
    admin = s.user.role === "admin";
  const count = s.actions.filter(pending).length;
  return (
    <Context.Provider value={{ s, go, open, close, busy, run }}>
      <div
        className={
          "app " + (compact ? "compact " : "") + (mobile ? "mobile" : "")
        }
      >
        {mobile && (
          <button
            aria-label="Menü schließen"
            className="scrim"
            onClick={() => menu(false)}
          />
        )}
        <aside>
          <button className="brand" onClick={() => go(0)}>
            <svg
              viewBox="0 0 36 32"
              width="35"
              height="32"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M1 27 12 5h6L7 27zm10 0L22 5h6L17 27zm10 0 8-16 4 6-5 10z" />
            </svg>
            <b>Project Pulse</b>
          </button>
          {demo && (
            <button
              className="monitor"
              onClick={() => {
                close();
                enter(false);
                menu(false);
              }}
            >
              ← Netzanschluss-Demo
            </button>
          )}
          <nav>
            {[0, 5, 8, 1, 2, 3, 4, 6, 7]
              .filter((i) => !scope || i !== 7)
              .map((i) => {
                const title = pages[i];
                const Icon = icons[i];
                return (
                  <div key={i}>
                    {[0, 1, 6].includes(i) && (
                      <div className="navgroup">
                        {i === 0
                          ? "Betrieb"
                          : i === 1
                            ? "Arbeitsbereich"
                            : "Auswertung"}
                      </div>
                    )}
                    <button
                      className={page === i ? "selected" : ""}
                      title={title}
                      onClick={() => go(i)}
                    >
                      <Icon />
                      <span>{title}</span>
                      {i === 3 && count > 0 && <em>{count}</em>}
                    </button>
                  </div>
                );
              })}
          </nav>
          <div className="bottom">
            <button className="monitor" onClick={() => go(5)}>
              <Radio />
              <span>
                Überwachung
                <small>
                  {s.preview
                    ? "Aufzeichnung"
                    : Date.now() - Date.parse(s.rules.last_check) < 130000
                      ? "Aktiv"
                      : "Prüflauf ausstehend"}
                </small>
              </span>
            </button>
            <button
              className="user"
              onClick={() => (scope ? open("project", scope) : go(7))}
            >
              <span className="avatar">{initials(s.user.name)}</span>
              <div>
                {s.user.name}
                <small>{roles[s.user.role]}</small>
              </div>
            </button>
          </div>
        </aside>
        <main>
          <header>
            <button
              className="icon desktop"
              aria-label="Seitenleiste"
              onClick={() => toggle(!compact)}
            >
              <PanelLeft />
            </button>
            <button
              className="icon mobile-nav"
              aria-label="Menü"
              onClick={() => menu(true)}
            >
              <Menu />
            </button>
            <div className="crumb">
              {scope ? s.projects[0].name : "Alle Projekte"} <ChevronRight />
              {pages[page]}
            </div>
            <div className="grow" />
            <button
              className="search"
              aria-label="Suche"
              onClick={() => open("search")}
            >
              <Search />
              <span>Suchen</span>
              <kbd>⌘ K</kbd>
            </button>
            {demo && (
              <button className="demo" onClick={() => open("demo")}>
                <i />
                {s.preview ? "Demo · Vorschau" : "Demo-Modus"}
              </button>
            )}
          </header>
          <article key={scope ?? "all"}>
            {scope && (
              <div className="scopeBar">
                <button onClick={() => go(1)}>← Portfolio</button>
                <strong>{s.projects[0].name}</strong>
                <button className="link" onClick={() => open("project", scope)}>
                  Projektakte öffnen →
                </button>
              </div>
            )}
            {error && <div className="paper danger">{error}</div>}
            <div className="heading">
              <div>
                <h1>{pages[page]}</h1>
                {page !== 0 && !scope && <p>{descriptions[page]}</p>}
              </div>
              <div className="row wrap">
                {page === 0 && (
                  <span className="date">
                    <CalendarDays />
                    {date(s.rules.today, true)}
                  </span>
                )}
                {page === 1 && admin && (
                  <button className="primary" onClick={() => open("new")}>
                    <Plus />
                    Neues Projekt
                  </button>
                )}
                {page === 2 && !scope && admin && (
                  <button className="primary" onClick={() => open("input")}>
                    <Plus />
                    Nachricht erfassen
                  </button>
                )}
                {demo && page !== 1 && page !== 2 && (
                  <button className="primary" onClick={() => open("demo")}>
                    <Play size={15} fill="currentColor" />
                    {s.preview ? "Fälle ansehen" : "Simulation starten"}
                  </button>
                )}
              </div>
            </div>
            <Page />
          </article>
        </main>
        {overlay && (
          <Drawer
            key={overlay.view + overlay.id + ":" + panels.length}
            overlay={overlay}
            back={
              panels.length > 1 ? () => show((p) => p.slice(0, -1)) : undefined
            }
          />
        )}
        {toast && !overlay && (
          <div role="status" className="toast">
            {toast}
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
