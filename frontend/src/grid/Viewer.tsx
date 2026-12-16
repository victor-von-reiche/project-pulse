import { useEffect, useRef, useState } from "react";
import { readPDF, type Fact, files, names, extract } from "./extract";
import { widgets } from "./application";
import type { Result } from "./agents";
import { Minus, Plus, ChevronLeft, ChevronRight, Download } from "lucide-react";
export function save(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([bytes.slice()]));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function Table({
  rows,
  document = false,
}: {
  rows: Fact[];
  document?: boolean;
}) {
  return (
    <table className={document ? "records" : undefined}>
      {document && (
        <thead>
          <tr>
            <th>Fundstelle</th>
            <th>Merkmal</th>
            <th>Angabe</th>
            <th>Bezug</th>
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map((f) => (
          <tr
            key={f.location}
            className={
              f.key === "Wechselrichter"
                ? "highlight"
                : document &&
                    [
                      "Leistungsbilanz",
                      "Planvermerk",
                      "Flächensicherung",
                    ].includes(f.key)
                  ? "section"
                  : ""
            }
          >
            <td data-cell={f.location.split("!").pop()}>{f.location}</td>
            <td>{f.key}</td>
            <th>
              {f.key === "Verhältnis DC / AC"
                ? Number(f.value).toLocaleString("de-DE", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })
                : f.value}
            </th>
            {document && <td>{f.note}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
export function Viewer({
  index,
  pdf,
  result,
  inspect,
  initialPage,
}: {
  index: number;
  initialPage: number;
  pdf?: Uint8Array;
  result?: Result;
  inspect: (key: string) => void;
}) {
  const bytes = index < 0 ? pdf! : files[index],
    name = index < 0 ? "Anfrage.pdf" : names[index];
  const [page, go] = useState(initialPage),
    [pages, setPages] = useState(1),
    [zoom, scale] = useState(100),
    [rows, set] = useState<Fact[]>([]),
    [error, fail] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    async function render() {
      if (!name.endsWith(".pdf")) {
        set(await extract(index));
        return;
      }
      const doc = await readPDF(bytes);
      try {
        if (active) setPages(doc.numPages);
        const p = await doc.getPage(page);
        if (!active) return;
        const viewport = p.getViewport({ scale: 1800 / p.view[2] });
        const temp = document.createElement("canvas");
        temp.width = viewport.width;
        temp.height = viewport.height;
        await p.render({ canvasContext: temp.getContext("2d")!, viewport })
          .promise;
        if (active && canvas.current) {
          const c = canvas.current;
          c.width = temp.width;
          c.height = temp.height;
          c.getContext("2d")!.drawImage(temp, 0, 0);
        }
      } finally {
        await doc.destroy();
      }
    }
    render().catch(() => {
      if (active) fail(true);
    });
    return () => {
      active = false;
    };
  }, [page, bytes, index, name]);
  return (
    <>
      <div className="tools">
        <strong>{name}</strong>
        {pages > 1 && (
          <>
            <button
              aria-label="Zurück"
              disabled={page === 1}
              onClick={() => go(page - 1)}
            >
              <ChevronLeft />
            </button>
            {page}/{pages}
            <button
              aria-label="Weiter"
              disabled={page === pages}
              onClick={() => go(page + 1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
        <button
          aria-label="Verkleinern"
          disabled={zoom <= 75}
          onClick={() => scale(zoom - 25)}
        >
          <Minus />
        </button>
        {zoom}%
        <button
          aria-label="Vergrößern"
          disabled={zoom >= 300}
          onClick={() => scale(zoom + 25)}
        >
          <Plus />
        </button>
        <button
          aria-label="Dokument herunterladen"
          onClick={() => save(bytes, name)}
        >
          <Download />
        </button>
      </div>
      <div className="paper" key={page}>
        <div
          className="sheet"
          style={{ width: zoom + "%", fontSize: zoom + "%" }}
        >
          {error ? (
            "Vorschau nicht verfügbar"
          ) : rows.length ? (
            <>
              <div className="tools">
                <strong>{name.replace(/\.\w+$/, "")}</strong>
                <small>Fiktives Muster · SR-017</small>
              </div>
              <Table rows={rows} document />
            </>
          ) : (
            <canvas ref={canvas} />
          )}
          {index < 0 &&
            widgets
              .filter((w) => w.page === page && result?.fields[w.key])
              .map((w) => (
                <button
                  key={w.id}
                  title={w.key}
                  className="source"
                  onClick={() => inspect(w.key)}
                  style={{
                    left: w.x / 5.9528 + "%",
                    top: w.y / 8.419 + "%",
                    width: w.width / 5.9528 + "%",
                    height: w.height / 8.419 + "%",
                  }}
                />
              ))}
        </div>
      </div>
    </>
  );
}
