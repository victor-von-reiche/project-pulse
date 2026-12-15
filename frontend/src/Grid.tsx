import { useState } from "react";
import regions from "./regions.json";
import { useData, type State } from "./model";
import { Box, Empty } from "./Dashboard";
import { ArrowUpRight, MapPin, RotateCcw } from "lucide-react";
export const gridLabels: Record<string, string> = {
  pending: "Ausstehend",
  conditional: "Unter Auflagen",
  accepted: "Zusage",
  over_budget: "Über Budget",
  rejected: "Absage",
};
export const money = (n: number) =>
  n.toLocaleString("de-DE", { maximumFractionDigits: 2 }) + " €";
function sites(s: State) {
  return s.projects.map((p) => {
    const msg = s.messages.find(
      (m) => m.project_id === p.id && m.analysis.facts?.grid,
    );
    const facts = msg?.analysis.facts;
    return {
      ...p,
      status: facts?.grid ?? p.baseline ?? "pending",
      cost:
        facts?.price != null
          ? facts.price / 100
          : facts?.grid
            ? null
            : p.baseline_cost,
      mid: msg?.id,
    };
  });
}
type Site = ReturnType<typeof sites>[number];
function MapView({
  items,
  selected,
  select,
}: {
  items: Site[];
  selected?: number;
  select: (p: Site) => void;
}) {
  return (
    <div className="atlas">
      <svg viewBox="-12 -10 365 476" aria-label="Deutschland">
        {regions.map((path, i) => (
          <path d={path} key={i} />
        ))}
      </svg>
      {items
        .filter((p) => p.longitude != null && p.latitude != null)
        .map((p) => (
          <button
            key={p.id}
            title={p.name + " · " + gridLabels[p.status]}
            aria-label={p.name}
            className={"pin " + p.status}
            aria-pressed={p.id === selected}
            style={{
              left: (((p.longitude! - 5.8) * 36 + 12) / 365) * 100 + "%",
              top: (((55.15 - p.latitude!) * 56 + 10) / 476) * 100 + "%",
            }}
            onClick={() => select(p)}
          />
        ))}
    </div>
  );
}
export function MiniGrid() {
  const { s, open, go } = useData(),
    items = sites(s).filter((p) => p.longitude != null);
  return (
    <Box
      title="Netzanschlüsse"
      extra={
        <button className="link" onClick={() => go(8)}>
          Netzkarte <ArrowUpRight />
        </button>
      }
    >
      <div className="mapmini">
        <MapView items={items} select={(p) => open("project", p.id)} />
        <div>
          {Object.entries(gridLabels).map(([k, v]) => (
            <div className="row" key={k}>
              <i className={k} />
              {v}
              <b>{items.filter((p) => p.status === k).length}</b>
            </div>
          ))}
        </div>
      </div>
    </Box>
  );
}
export function Grid() {
  const { s, open, demo } = useData(),
    all = sites(s),
    [filter, set] = useState<Record<string, string>>({}),
    [id, pick] = useState(0);
  const options: Record<string, [string, string[]]> = {
    operator: [
      "Alle Netzbetreiber",
      [...new Set(all.map((p) => p.operator).filter(Boolean))] as string[],
    ],
    kind: ["Technologie", [...new Set(all.map((p) => p.kind))]],
    status: ["Alle Status", Object.keys(gridLabels)],
    megawatts: ["Leistung", ["< 20 MW", "≥ 20 MW"]],
    cost: ["Anschlusskosten", ["< 500.000 €", "≥ 500.000 €"]],
    response_days: ["Antwortzeit", ["≤ 30 Tage", "> 30 Tage"]],
  };
  const items = all.filter((p) =>
    Object.entries(filter).every(([key, v]) => {
      if (!v) return true;
      const x = p[key as keyof Site];
      if (typeof x !== "number") return x === v;
      return key === "megawatts"
        ? v.startsWith("<")
          ? x < 20
          : x >= 20
        : key === "cost"
          ? v.startsWith("<")
            ? x < 500000
            : x >= 500000
          : v.startsWith("≤")
            ? x <= 30
            : x > 30;
    }),
  );
  const selected = items.find((p) => p.id === id) ?? items[0];
  const groups = [...new Set(items.map((p) => p.operator))];
  return (
    <div className="stack">
      <div className="row wrap filters">
        {Object.entries(options).map(([k, [label, choices]]) => (
          <select
            key={k}
            aria-label={label}
            value={filter[k] || ""}
            onChange={(e) => set({ ...filter, [k]: e.target.value })}
          >
            <option value="">{label}</option>
            {choices.map((v) => (
              <option key={v} value={v}>
                {gridLabels[v] ?? v}
              </option>
            ))}
          </select>
        ))}
        <button
          className="icon"
          aria-label="Filter zurücksetzen"
          onClick={() => set({})}
        >
          <RotateCcw />
        </button>
      </div>
      <div className="geosplit">
        <div className="geo">
          <MapView
            items={items}
            selected={selected?.id}
            select={(p) => pick(p.id)}
          />
          <small>
            {demo ? "Fiktive Standorte · " : ""}Kartendaten Natural Earth
          </small>
        </div>
        <div className="stack">
          <Box
            title={selected?.name ?? "Keine Treffer"}
            extra={
              selected && (
                <button
                  className="link"
                  onClick={() => open("project", selected.id)}
                >
                  Projekt <ArrowUpRight />
                </button>
              )
            }
          >
            {selected ? (
              <div className="pad stack">
                <div className="row">
                  <i className={selected.status} />
                  {gridLabels[selected.status]} · {selected.kind} ·{" "}
                  {selected.megawatts ?? "–"} MW
                </div>
                <div className="geo-price">
                  {selected.cost != null ? money(selected.cost) : "–"}
                  <small>
                    Anschlusskosten ·{" "}
                    {selected.operator || "Kein Netzbetreiber"}
                  </small>
                </div>
                {selected.mid && (
                  <button
                    className="link"
                    onClick={() => open("mail", selected.mid)}
                  >
                    Netzantwort prüfen <ArrowUpRight />
                  </button>
                )}
              </div>
            ) : (
              <Empty />
            )}
          </Box>
          <Box title={"Standorte · " + items.length}>
            <div className="sitelist">
              {items.map((p) => (
                <button
                  className="listrow"
                  aria-pressed={p.id === selected?.id}
                  key={p.id}
                  onClick={() => pick(p.id)}
                >
                  <MapPin size={15} />
                  <span className="grow">{p.name}</span>
                  <i className={p.status} />
                  {gridLabels[p.status]}
                </button>
              ))}
            </div>
          </Box>
        </div>
      </div>
      <Box title="Erfahrungswerte nach Netzbetreiber">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Netzbetreiber",
                  "Projekte",
                  "Zusagen",
                  "Offen",
                  "Ø Antwortzeit",
                  "Zeitangaben",
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((op) => {
                const group = items.filter((p) => p.operator === op),
                  times = group.flatMap((p) =>
                    p.response_days == null ? [] : [p.response_days],
                  );
                return (
                  <tr key={op ?? "unknown"}>
                    <td>{op ?? "Unbekannt"}</td>
                    <td>{group.length}</td>
                    <td>
                      {group.filter((p) => p.status === "accepted").length}
                    </td>
                    <td>
                      {group.filter((p) => p.status === "pending").length}
                    </td>
                    <td>
                      {times.length
                        ? Math.round(
                            times.reduce((a, b) => a + b) / times.length,
                          ) + " Tage"
                        : "–"}
                    </td>
                    <td>{times.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <small className="pad">
          Je Projekt zählt der letzte erkannte Netzstatus. Antwortzeiten stammen
          aus der Projekthistorie. Die Stichprobe erlaubt keine Prognose.
        </small>
      </Box>
    </div>
  );
}
