import { PDFDocument, PDFName, rgb } from "pdf-lib";
import { zipSync, strToU8 } from "fflate";
import { files, names, original, type Records } from "./extract";
import { validate, type Result, type Progress } from "./agents";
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
export async function fill(result: Result, progress: Progress) {
  await progress("Originalformular laden", profile.version, 700);
  const source = await PDFDocument.load(original);
  const pdf = await PDFDocument.create();
  for (const page of await pdf.copyPages(source, source.getPageIndices()))
    pdf.addPage(page);

  pdf.catalog.delete(PDFName.of("Names"));
  pdf.catalog.delete(PDFName.of("OpenAction"));
  for (const [i, page] of pdf.getPages().entries()) {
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
      if (["1.1", "1.6", "1.19", "1.31", "2.1"].includes(box.id))
        await progress(
          "Seite " + (i + 1) + " · " + box.key + " übertragen",
          field.value + (box.key === "Modulleistung" ? " kWp" : ""),
          700,
        );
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
  }
  await progress(
    "PDF-Entwurf erstellen",
    pdf.getPageCount() + " Seiten · zur Fachprüfung",
    800,
  );
  return pdf.save();
}
export async function approve(
  data: Records,
  selected: number,
  decision: string,
  confirmed: boolean,
  draft: Uint8Array,
  progress: Progress,
) {
  await progress("Freigabe und Pflichtangaben prüfen", profile.version, 1000);
  const result = await validate(data, selected);
  if (!result.valid || !confirmed || !decision)
    throw Error("Fachfreigabe gesperrt");
  const timestamp = new Date().toISOString();
  await progress("Antragsunterlagen zusammenstellen", names[selected], 1100);
  const application = Object.fromEntries(
    [2, 3, selected].map((i) => ["Netzbetreiber/" + names[i], files[i]]),
  );
  await progress(
    "Interne Nachweise archivieren",
    "Beide Revisionen · Quellen und Freigabe",
    1100,
  );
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
    "Anschlusswerte im Demofall aus summierten Wechselrichterleistungen.",
    "Keine Netzberechnung. Keine Signatur. Keine Einreichung.",
    "Persönliche Erklärungen und Unterschrift bleiben offen.",
  ];
  await progress(
    "ZIP-Paket erstellen",
    "Netzbetreiber und interne Dokumentation getrennt",
    850,
  );
  return zipSync(
    {
      "Netzbetreiber/Anfrage.pdf": draft,
      ...application,
      "Intern/Validierung.txt": strToU8(report.join("\n")),
      "Intern/Quellen.csv": strToU8(
        "\ufeffFeld;Wert;Berechnung;Fundstellen\n" + list.join("\n"),
      ),
      "Intern/Freigabe.txt": strToU8(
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
      ...Object.fromEntries(
        names.map((n, i) => ["Intern/Quellen/" + n, files[i]]),
      ),
    },
    { level: 4 },
  );
}
