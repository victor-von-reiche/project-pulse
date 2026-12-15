import { PDFDocument, PDFName, rgb } from "pdf-lib";
import { zipSync, strToU8 } from "fflate";
import { files, names, original, type Records } from "./extract";
import { validate, type Result } from "./agents";
import profile from "./profile.json";
import boxes from "./widgets.json";
export const widgets = Object.entries(boxes).map(
  ([id, [x, y, right, bottom]]) => ({
    id,
    key: profile.fields[id as keyof typeof profile.fields],
    page: Number(id[0]),
    x,
    y,
    width: right - x,
    height: bottom - y,
  }),
);
export async function fill(result: Result) {
  const source = await PDFDocument.load(original);
  const pdf = await PDFDocument.create();
  for (const page of await pdf.copyPages(source, source.getPageIndices()))
    pdf.addPage(page);

  pdf.catalog.delete(PDFName.of("Names"));
  pdf.catalog.delete(PDFName.of("OpenAction"));
  pdf.getPages().forEach((page, i) => {
    page.node.delete(PDFName.of("Annots"));
    const height = page.getHeight();
    page.drawText("DEMO · NICHT EINREICHEN", {
      x: 80,
      y: height - 27,
      size: 9,
      color: rgb(0.68, 0.24, 0.1),
    });
    for (const box of widgets.filter((b) => b.page === i + 1)) {
      const field = result.fields[box.key];
      if (!field) continue;
      const text = box.width < 12 ? "X" : field.value;
      const size =
        box.width < 12 ? 9 : Math.min(10, box.width / (text.length * 0.59));
      page.drawText(text, {
        x: box.x + (box.id === "1.8" ? 55 : 0) + (box.width < 12 ? 1 : 3),
        y:
          height -
          box.y -
          (box.id === "2.1" ? 14 : box.height / 2 + size * 0.34),
        size,
        color: rgb(0.01, 0.27, 0.25),
      });
    }
  });
  return pdf.save();
}
export async function approve(
  data: Records,
  selected: number,
  decision: string,
  confirmed: boolean,
) {
  const result = validate(data, selected);
  if (!result.valid || !confirmed || !decision)
    throw Error("Fachfreigabe gesperrt");
  const timestamp = new Date().toISOString();
  const list = Object.entries(result.fields).map(([key, f]) =>
    [
      key,
      f.value,
      f.formula ?? "",
      f.sources
        .map(
          (s) =>
            names[s.file] +
            " · " +
            s.version +
            " · " +
            s.location +
            " · " +
            s.value,
        )
        .join(" + "),
    ].join(";"),
  );
  const report = [
    "SR-017 · Interne Demoprüfung",
    profile.version,
    profile.source,
    "Planung " +
      result.choice!.version +
      " · " +
      result.choice!.count +
      " Wechselrichter",
    "Flurstücke in Pachtvertrag und Lageplan abgeglichen",
    "Modulleistung " + result.fields.Modulleistung.value + " kWp",
    "Wirkleistung " + result.fields.Wirkleistung.value + " kW",
    "Scheinleistung " + result.fields.Scheinleistung.value + " kVA",
    "Prüfumfang: " + result.checklist.required.join(", "),
    "Keine Netzberechnung. Keine Signatur. Keine Einreichung.",
    "Persönliche Erklärungen und Unterschrift bleiben offen.",
  ];
  return zipSync(
    {
      "Anfrage.pdf": await fill(result),
      "Validierung.txt": strToU8(report.join("\n")),
      "Quellen.csv": strToU8(
        "\ufeffFeld;Wert;Berechnung;Fundstellen\n" + list.join("\n"),
      ),
      "Freigabe.txt": strToU8(
        [
          "SR-017 · Simulation · Fachprüfung",
          ...result.plans.map(
            (p) => p.version + " · " + p.count + " Wechselrichter · " + p.date,
          ),
          decision + " · " + result.choice!.version + " ausgewählt",
          timestamp + " · Paket intern freigegeben",
          "Ohne rechtsverbindliche Wirkung.",
        ].join("\n"),
      ),
      ...Object.fromEntries(names.map((n, i) => ["Quellen/" + n, files[i]])),
    },
    { level: 4 },
  );
}
