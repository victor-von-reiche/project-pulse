import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  FileText,
  FolderOpen,
  Calculator,
  RotateCcw,
  Check,
  Lock,
  ArrowRight,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  ChevronRight,
  ScanText,
  ListChecks,
  FileOutput,
  AlertCircle,
  X,
  LoaderCircle,
  Loader,
} from "lucide-react";
import "@fontsource-variable/geist/index.css";
import "./grid/style.css";
import { extract, names, type Records } from "./grid/extract";
import { validate, requirements, type Result } from "./grid/agents";
import { approve, fill } from "./grid/application";
import { Viewer, Table, save } from "./grid/Viewer";
import profile from "./grid/profile.json";

function Business() {
  const [inputs, set] = useState([50, 180, 30, 60, 1200]);
  const [cases, manual, review, rate, cost] = inputs,
    h = (cases * (manual - review)) / 60;
  return (
    <>
      <h2>Wirtschaftlichkeit</h2>
      <p>
        Modellrechnung für einen frei gewählten Zeitraum. Alle Eingaben sind
        Annahmen.
      </p>
      {[
        "Anträge",
        "Manuell · Minuten je Antrag",
        "Mit Fachprüfung · Minuten je Antrag",
        "Personalkosten · €/h",
        "Systemkosten · € im Zeitraum",
      ].map((l, i) => (
        <label className="number" key={l}>
          {l}
          <input
            type="number"
            min="0"
            value={inputs[i]}
            onChange={(e) =>
              set(
                inputs.map((n, j) =>
                  j === i
                    ? Math.max(
                        0,
                        i === 0 ? Math.floor(+e.target.value) : +e.target.value,
                      )
                    : n,
                ),
              )
            }
          />
        </label>
      ))}
      {[
        "Freigesetzte Stunden",
        "Arbeitstage à 8 Stunden",
        "Kapazitätswert (€)",
        "Abzüglich Systemkosten (€)",
      ].map((l, i) => (
        <div className="number" key={l}>
          {l}
          <b>
            {[h, h / 8, h * rate, h * rate - cost][i].toLocaleString("de-DE", {
              maximumFractionDigits: 2,
            })}
          </b>
        </div>
      ))}
      <p>Freie Kapazität ist keine garantierte Kostensenkung.</p>
    </>
  );
}
function summary(rows: Records[number]) {
  const fact = rows.find(
    (f) =>
      f.key ===
      [
        "Betreiber",
        "Flurstücke",
        "Pächter",
        "Maßstab",
        "Wechselrichter",
        "Wechselrichter",
        "Typ",
        "Messkonzept",
        "Bevollmächtigt",
      ][rows[0]?.file],
  );
  return fact?.value
    ? fact.key + " · " + fact.value
    : rows.length + " Datenfelder";
}
function App() {
  const [data, setData] = useState<Records>([]),
    [result, setResult] = useState<Result>(),
    [pdf, setPdf] = useState<Uint8Array>(),
    [zip, setZip] = useState<Uint8Array>(),
    [view, show] = useState(-2),
    [step, setStep] = useState(-1),
    [missing, omit] = useState(false),
    [modal, open] = useState(""),
    [decision, log] = useState(""),
    [confirmed, confirm] = useState(false),
    [error, fail] = useState(""),
    [current, reading] = useState(-1),
    [finishing, finish] = useState(false),
    [tasks, setTasks] = useState<
      { task: string; detail: string; warning: boolean }[]
    >([]),
    [count, tick] = useState(0);
  const busy = step >= 0,
    started = !!result,
    choice = result?.choice,
    done = !!zip;
  useEffect(() => {
    if (busy)
      document
        .querySelector(".agent.running")
        ?.scrollIntoView({ block: "nearest" });
  }, [step, tasks.length]);
  const docs = names
    .map((name, i) => ({ name, i }))
    .filter((d) => !missing || d.i !== 2);
  function reset() {
    setData([]);
    setResult(undefined);
    setPdf(undefined);
    setZip(undefined);
    show(-2);
    window.scrollTo(0, 0);
    omit(false);
    open("");
    log("");
    confirm(false);
    fail("");
    tick(0);
  }
  function run(agent: number) {
    finish(false);
    setStep(agent);
    setTasks([]);
  }
  async function collapse() {
    finish(true);
    await new Promise((resolve) => setTimeout(resolve, 480));
  }
  async function progress(
    task: string,
    detail: string,
    duration: number,
    previousWarning = false,
  ) {
    setTasks((previous) => [
      ...previous.map((row, index) =>
        previousWarning && index === previous.length - 1
          ? { ...row, warning: true }
          : row,
      ),
      { task, detail, warning: false },
    ]);
    await new Promise((resolve) => setTimeout(resolve, duration));
  }
  async function process(selected = 0, restore = false) {
    if (busy || done) return;
    fail("");
    confirm(false);
    open("");
    setPdf(undefined);
    if (selected && !restore) log(new Date().toISOString());
    try {
      const rows: Records = data.length ? [...data] : names.map(() => []);
      if (!data.length || restore) {
        run(0);
        show(-2);
        if (restore) omit(false);
        for (const i of restore ? [2] : docs.map((d) => d.i)) {
          reading(i);
          await progress(names[i], "Daten auslesen", restore ? 3000 : 680);
          rows[i] = await extract(i);
          setData([...rows]);
          tick(rows.filter((a) => a.length).length);
          setTasks((previous) =>
            previous.map((row, index) =>
              index === previous.length - 1
                ? { ...row, detail: summary(rows[i]) }
                : row,
            ),
          );
        }
        reading(-1);
        await collapse();
      }
      let checklist = result?.checklist;
      if (!checklist || restore) {
        run(1);
        const operator = rows[0].find((f) => f.key === "Netzbetreiber")?.value;
        await progress(
          "Netzbetreiberprofil laden",
          operator || "Netzbetreiber fehlt",
          1100,
        );
        const model = new Map([["Netze BW", profile]]).get(operator ?? "");
        if (!model) throw Error("Kein passendes Netzbetreiberprofil");
        await progress(
          "Pflichtangaben bestimmen",
          model.version + " · " + model.required.length + " Basismerkmale",
          1100,
        );
        checklist = requirements(rows, model);
        await progress(
          "Bedingte Anforderungen zuordnen",
          checklist.required.length +
            " Prüfmerkmale · " +
            checklist.conditions.map((c) => c[2]).join(", "),
          1150,
        );
        await collapse();
      }
      run(2);
      const next = await validate(rows, selected, checklist, progress);
      await collapse();
      setResult(next);
      show(-3);
      if (next.valid) {
        run(3);
        const output = await fill(next, progress);
        await collapse();
        setPdf(output);
        show(-1);
      }
      window.scrollTo(0, 0);
    } catch {
      fail("Dokumente konnten nicht verarbeitet werden. Bitte zurücksetzen.");
    } finally {
      reading(-1);
      run(-1);
    }
  }
  async function release() {
    if (!result?.valid || !choice || !confirmed || busy || done || !pdf) return;
    run(3);
    open("");
    show(-1);
    fail("");
    try {
      const output = await approve(
        data,
        choice.i,
        decision,
        confirmed,
        pdf,
        progress,
      );
      await collapse();
      setZip(output);
    } catch {
      fail("Paket konnte nicht erstellt werden.");
    } finally {
      run(-1);
    }
  }
  const field = result?.fields[modal];
  const states = [
    count + " von " + docs.length + " Dateien gelesen",
    result
      ? result.checklist.required.length + " Prüfmerkmale · Freifläche"
      : "Profil PV ab 135 kW",
    result?.errors.length
      ? "Fehler · Nachweis prüfen"
      : choice
        ? "Planung " + choice.version + " · Leistungswerte berechnet"
        : "Abweichende Wechselrichterzahl",
    done
      ? "ZIP erstellt · Antrag und interne Nachweise"
      : pdf
        ? "PDF-Entwurf erstellt · Fachfreigabe offen"
        : "Originalformular befüllen",
  ];
  const numbers = ["Modulleistung", "Wirkleistung", "Scheinleistung"];
  const header = (
    <div className="head">
      <div>
        <small>SR-017　 /　 Netzanschluss</small>
        <h1>Agri-PV Sonnenried</h1>
      </div>
      <button onClick={() => open("profile")}>
        Netze BW · PV ab 135 kW <ChevronRight />
      </button>
    </div>
  );
  return (
    <>
      <nav>
        <strong>
          <Layers />
          Project Pulse
        </strong>
        <button
          className={view !== -2 ? "active" : ""}
          onClick={() =>
            pdf ? show(-1) : started ? show(-3) : open("original")
          }
        >
          <FileText />
          Netzanfrage
        </button>
        <button
          className={view === -2 ? "active" : ""}
          onClick={() => show(-2)}
        >
          <FolderOpen />
          Dokumente
        </button>
        <button onClick={() => open("profile")}>
          <ListChecks />
          Anforderungen
        </button>
        <button onClick={() => open("business")}>
          <Calculator />
          Modellrechnung
        </button>
        <div className="bottom">
          <button disabled={busy} onClick={reset}>
            <RotateCcw />
            Zurücksetzen
          </button>
          <small>
            Demo · Fiktive Daten
            <br />
            Keine Einreichung
          </small>
        </div>
      </nav>
      <main>
        {header}
        <div className="workspace">
          <article>
            {started && (
              <div className="tabs">
                {[
                  [-1, "Antrag"],
                  [-3, "Planvergleich"],
                  [-4, "Feldquellen"],
                  [-2, "Dokumente"],
                ].map(([id, title]) => (
                  <button
                    key={id}
                    disabled={id === -1 && !pdf}
                    className={view === id ? "on" : ""}
                    onClick={() => show(+id)}
                  >
                    {title}
                  </button>
                ))}
              </div>
            )}
            {view === -2 ? (
              <div className="list">
                <h2>
                  Quelldokumente <small>{docs.length} Dateien</small>
                </h2>
                {!started && (
                  <p>
                    Vier Agenten prüfen die Unterlagen und füllen das
                    Originalformular aus. Du entscheidest bei Widersprüchen und
                    gibst das Paket frei.
                  </p>
                )}
                {docs.map(({ name, i }) => (
                  <button
                    className={current === i ? "processing" : ""}
                    key={name}
                    onClick={() => show(i)}
                  >
                    {name.endsWith("pdf") ? (
                      <FileText className="red" />
                    ) : (
                      <FileSpreadsheet className="green" />
                    )}
                    <b>{name}</b>
                    <small>
                      {data[i]?.length
                        ? summary(data[i])
                        : [
                            "Betreiber & Planung",
                            "Standort",
                            "Flächensicherung",
                            "Anlagenstandort",
                            "Revision 01",
                            "Revision 02",
                            "Leistungsdaten",
                            "Messung",
                            "Vertretung",
                          ][i]}
                    </small>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            ) : view === -3 && result ? (
              <div className="list">
                <small>TECHNISCHE PRÜFUNG</small>
                <h2>
                  {choice
                    ? choice.version + " übernommen"
                    : "Welcher technische Planungsstand ist freigegeben?"}
                </h2>
                <p>
                  {result.conflict
                    ? "Die beiden Planungsstände weichen voneinander ab."
                    : "Die Stückzahlen stimmen überein."}{" "}
                  Im vereinfachten Demofall bilden die summierten
                  Wechselrichterleistungen die Grundlage der Anschlusswerte.
                  Keine Anlagenauslegung oder Netzberechnung.
                </p>
                <div className="compare">
                  {result.plans.map((p) => (
                    <section key={p.i}>
                      <button onClick={() => show(p.i)}>
                        <span className="fullName">{names[p.i]}</span>
                        <span className="shortName">
                          Planung {p.version}
                        </span>{" "}
                        <ArrowUpRight />
                      </button>
                      <small>
                        {p.date}　/　{p.cell}
                      </small>
                      <h1>{p.count} Stück</h1>
                      <small>
                        Wirkleistung · {p.active.toLocaleString("de-DE")} kW
                      </small>
                      <small>
                        Scheinleistung · {p.apparent.toLocaleString("de-DE")}{" "}
                        kVA
                      </small>
                      <Table
                        rows={data[p.i].filter((f) =>
                          ["Module", "Wechselrichter", "Typ"].includes(f.key),
                        )}
                      />
                      <button
                        className={p.i === 5 ? "primary" : "secondary"}
                        disabled={busy || done || choice?.i === p.i}
                        onClick={() => process(p.i)}
                      >
                        {choice?.i === p.i
                          ? "Bestätigt"
                          : p.version + " übernehmen"}
                      </button>
                    </section>
                  ))}
                </div>
                {!choice &&
                  !result.errors.some((e) => /Revision|Zertifikat/.test(e)) && (
                    <p>
                      <b>Empfehlung · V2</b> ist die jüngere Revision. Bitte
                      bestätige fachlich, welcher Stand gilt. Das Datum allein
                      belegt keine technische Richtigkeit.
                    </p>
                  )}
              </div>
            ) : view === -4 && result ? (
              <div className="list">
                <h2>Feldquellen</h2>
                {Object.entries(result.fields).map(([k, f]) => (
                  <button key={k} onClick={() => open(k)}>
                    <b>{k}</b>
                    {f.value}
                    <ChevronRight />
                  </button>
                ))}
              </div>
            ) : (
              <>
                {!started && (
                  <button onClick={() => show(-2)}>← Alle Dokumente</button>
                )}
                <Viewer
                  key={view + decision}
                  index={view}
                  pdf={pdf}
                  result={result}
                  inspect={open}
                />
              </>
            )}
          </article>
          <aside>
            <h2>Agentenaktivität</h2>
            {(
              [
                ["Data Extraction Agent", ScanText],
                ["Requirements Agent", ListChecks],
                ["Validation Agent", ShieldCheck],
                ["Application Agent", FileOutput],
              ] as const
            ).map(([title, Icon], i) => {
              const active = step === i,
                complete = busy
                  ? i < step
                  : i === 3
                    ? done
                    : i === 2
                      ? !!result?.valid
                      : started,
                waiting =
                  !busy &&
                  ((i === 2 && started && !choice) ||
                    (i === 3 && !!pdf && !done)),
                blocked =
                  !busy && i === 2 && !!choice && !!result?.errors.length,
                status = active
                  ? "In Arbeit"
                  : complete
                    ? "Abgeschlossen"
                    : waiting
                      ? "Expertenentscheidung erforderlich"
                      : blocked
                        ? "Nachweis prüfen"
                        : "Ausstehend";
              return (
                <div
                  key={title}
                  className={"agent" + (active ? " running" : "")}
                  title={status}
                >
                  {active ? <LoaderCircle className="spin green" /> : <Icon />}
                  <div aria-live="polite">
                    <b>{title}</b>
                    <small
                      className={
                        active || complete
                          ? "green"
                          : waiting || blocked
                            ? "amber"
                            : ""
                      }
                    >
                      {status}
                    </small>
                    <div
                      className={"subtasks" + (finishing ? " closing" : "")}
                      aria-hidden={!active}
                    >
                      <ol>
                        {active &&
                          tasks.map(({ task, detail, warning }, index) => {
                            const pending =
                              !finishing && index === tasks.length - 1;
                            return (
                              <li
                                key={task}
                                aria-current={pending ? "step" : undefined}
                              >
                                {pending ? (
                                  <Loader className="task-spinner" />
                                ) : warning ? (
                                  <AlertCircle className="amber" />
                                ) : (
                                  <Check className="green" />
                                )}
                                <div>
                                  {task}
                                  {(pending ||
                                    (i === 0 && index >= tasks.length - 2) ||
                                    warning) && (
                                    <small>
                                      {warning
                                        ? "Flächennachweis prüfen"
                                        : detail}
                                    </small>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                      </ol>
                    </div>
                    {!active && (
                      <small>
                        {complete || waiting || blocked
                          ? states[i]
                          : [
                              "PDF, Excel und CSV auslesen",
                              "Pflichtangaben und Anlagen bestimmen",
                              "Versionen und Flurstücke abgleichen",
                              "Formular und ZIP erstellen",
                            ][i]}
                      </small>
                    )}
                  </div>
                  {active ? null : waiting || blocked ? (
                    <AlertCircle className="amber" />
                  ) : complete ? (
                    <Check className="green" />
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
            {error && <p className="red">{error}</p>}
            {!started ? (
              <>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => process()}
                >
                  {busy
                    ? "Verarbeitung läuft …"
                    : "Netzanschlussantrag automatisch erstellen"}
                  <ArrowRight />
                </button>
                <label>
                  <input
                    disabled={busy}
                    type="checkbox"
                    checked={missing}
                    onChange={() => {
                      omit(!missing);
                      show(-2);
                    }}
                  />{" "}
                  Fehlerfall ohne Pachtvertrag
                </label>
              </>
            ) : (
              <>
                {!busy &&
                  result.errors.map((e) => (
                    <p key={e} className="red">
                      {e}
                    </p>
                  ))}
                {missing && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => process(choice?.i, true)}
                  >
                    Pachtvertrag ergänzen
                  </button>
                )}
                {!busy &&
                  (!choice ? (
                    <button className="secondary" onClick={() => show(-3)}>
                      Expertenentscheidung erforderlich
                    </button>
                  ) : (
                    <button onClick={() => show(-3)}>
                      Planung {choice.version} · Vergleich öffnen{" "}
                      <ChevronRight />
                    </button>
                  ))}
                <div className="metrics">
                  {numbers.map((k, i) => (
                    <button
                      key={k}
                      disabled={!result.fields[k]}
                      onClick={() => open(k)}
                    >
                      {k}
                      <b>
                        {result.fields[k]
                          ? Number(result.fields[k].value).toLocaleString(
                              "de-DE",
                            )
                          : "–"}{" "}
                        {["kWp", "kW", "kVA"][i]}
                      </b>
                    </button>
                  ))}
                </div>
                {zip ? (
                  <button
                    className="primary"
                    onClick={() => save(zip, "SR-017.zip")}
                  >
                    <Download />
                    Antragspaket herunterladen
                  </button>
                ) : (
                  <button
                    className="primary"
                    disabled={!result.valid || busy || !pdf}
                    onClick={() => {
                      confirm(false);
                      open("review");
                    }}
                  >
                    <Lock />
                    {busy
                      ? pdf
                        ? "Antragspaket wird erstellt …"
                        : step === 3
                          ? "PDF-Entwurf wird erstellt …"
                          : "Prüfung läuft …"
                      : "Fachfreigabe prüfen"}
                  </button>
                )}
                <small>
                  {busy
                    ? pdf
                      ? "Intern freigegeben · ohne Unterschrift"
                      : "Freigabe bis zum Abschluss der Prüfung gesperrt"
                    : done
                      ? "Intern freigegeben · ohne Unterschrift"
                      : result.valid
                        ? "Entwurf bereit · Fachfreigabe offen"
                        : "Freigabe bis zur Klärung gesperrt"}
                </small>
              </>
            )}
            <footer>
              Regelbasierte Verarbeitung im Browser. Keine Datenübertragung an
              KI-Dienste.
            </footer>
          </aside>
        </div>
      </main>
      {modal && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => open("")}
        >
          <button
            className="close"
            aria-label="Schließen"
            onClick={() => open("")}
          >
            <X />
          </button>
          {modal === "original" ? (
            <>
              <h2>Netzanfrage</h2>
              <p>
                Die Netzanfrage entsteht aus den Quelldokumenten. Zwei
                Planungsstände werden vor der Freigabe abgeglichen.
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => process()}
              >
                Netzanschlussantrag automatisch erstellen
              </button>
            </>
          ) : modal === "business" ? (
            <Business />
          ) : modal === "profile" ? (
            <>
              <h2>Anforderungsprofil</h2>
              <p>{profile.version}</p>
              <a href={profile.source} target="_blank" rel="noreferrer">
                Originalformular · Stand 06/2025 ↗
              </a>
              <h3>Prüfumfang im Musterfall</h3>
              {result ? (
                <div className="checks">
                  {result.checklist.required.map((k) => (
                    <div key={k}>
                      {k}
                      <b>
                        {result.checklist.missing.includes(k)
                          ? "Fehlt"
                          : k === "Wechselrichter" && !choice
                            ? "Klärung"
                            : "Vorhanden"}
                      </b>
                    </div>
                  ))}
                </div>
              ) : (
                <p>{profile.required.join(", ")}</p>
              )}
              <h3>Anlagen</h3>
              <p>
                Lageplan mit Standort und Koordinaten · Flächensicherung bei
                Freiflächen.{" "}
                {missing ? "Pachtvertrag fehlt." : "Pachtvertrag vorhanden."}
              </p>
              <h3>Bedingte Angaben</h3>
              <p>
                Keine Bestandsanlage, kein Speicher, kein bestehender
                Netzanschluss. Antrag durch den Betreiber. Persönliche
                Erklärungen und Unterschrift bleiben offen.
              </p>
              <details>
                <summary>Weitere Felder und Erklärungen</summary>
                {Object.entries(profile.conditionalFields).map(
                  ([id, label]) => (
                    <small key={id}>
                      S. {id[0]} · {label}
                    </small>
                  ),
                )}
              </details>
              <h3>Spätere Phase</h3>
              <p>{profile.later.join(" · ")}</p>
            </>
          ) : modal === "review" ? (
            <>
              <h2>Fachliche Freigabe</h2>
              <p>
                SR-017 · {choice?.version} · {choice?.count} Wechselrichter
              </p>
              {numbers.map((k) => (
                <p key={k}>
                  {k} · {result?.fields[k].formula} = {result?.fields[k].value}
                </p>
              ))}
              <p>
                Die Anschlusswerte basieren auf den summierten
                Wechselrichterleistungen. Interne Freigabe des fiktiven Pakets.
                Keine Unterschrift, keine Einreichung.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={() => confirm(!confirmed)}
                />{" "}
                Ich habe Antrag und Nachweise geprüft.
              </label>
              <button
                className="primary"
                disabled={!confirmed || busy}
                onClick={release}
              >
                Fachlich freigeben
              </button>
            </>
          ) : (
            field && (
              <>
                <h2>{modal}</h2>
                <p>
                  {field.formula} {field.value}
                </p>
                {field.sources.map((f) => (
                  <button
                    className="citation"
                    key={f.location}
                    onClick={() => {
                      show(f.file);
                      open("");
                    }}
                  >
                    {names[f.file]} · {f.version}
                    <br />
                    {f.location} · {f.key} · {f.value} ↗
                  </button>
                ))}
              </>
            )
          )}
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
