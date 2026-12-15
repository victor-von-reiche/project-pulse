import { unzipSync, strFromU8 } from "fflate";
import { getDocument } from "pdfjs-dist";
import "pdfjs-dist/build/pdf.worker.mjs";
import base from "./original.pdf?inline";
export const names = [
  "Projektstammdaten.xlsx",
  "Flächendaten.csv",
  "Pachtvertrag.pdf",
  "Lageplan.pdf",
  "Anlagenplanung_V1.xlsx",
  "Anlagenplanung_V2.xlsx",
  "Einheitenzertifikat.pdf",
  "Messkonzept.pdf",
  "Vollmacht.pdf",
];
const assets = import.meta.glob<string>("./files/*", {
  eager: true,
  query: "?inline",
  import: "default",
});
function decode(url: string) {
  const data = url.split(",").slice(1).join(",");
  return url.includes(";base64,")
    ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    : new TextEncoder().encode(decodeURIComponent(data));
}
export const files = names.map((n) =>
  decode(assets["./files/" + n.normalize("NFD")] ?? assets["./files/" + n]),
);
export const original = decode(base);
export type Fact = {
  key: string;
  value: string;
  file: number;
  location: string;
  version: string;
};
export type Records = Fact[][];
export function readPDF(bytes: Uint8Array) {
  return getDocument({
    data: bytes.slice(),
    isEvalSupported: false,
    useSystemFonts: true,
  }).promise;
}
function sheet(bytes: Uint8Array) {
  const zip = unzipSync(bytes);
  function tags(path: string, tag: string) {
    return [
      ...new DOMParser()
        .parseFromString(strFromU8(zip[path]), "application/xml")
        .getElementsByTagNameNS("*", tag),
    ];
  }
  const strings = zip["xl/sharedStrings.xml"]
    ? tags("xl/sharedStrings.xml", "si").map((t) => t.textContent!)
    : [];
  const cells = new Map(
    tags("xl/worksheets/sheet1.xml", "c").map((c) => [
      c.getAttribute("r"),
      c.getAttribute("t") === "s"
        ? strings[Number(c.textContent)]
        : c.textContent!,
    ]),
  );
  return [...cells.keys()]
    .filter((k) => k?.startsWith("B") && Number(k.slice(1)) >= 6)
    .map((k) => [
      cells.get(k)!,
      cells.get("C" + k!.slice(1)) || "",
      "Projekt!C" + k!.slice(1),
    ]);
}
export async function extract(
  file: number,
  bytes = files[file],
): Promise<Fact[]> {
  let rows: string[][];
  if (names[file].endsWith("xlsx")) rows = sheet(bytes);
  else if (file === 1)
    rows = strFromU8(bytes)
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((line, i) => [...line.split(";"), "Zeile " + (i + 2)]);
  else {
    const pdf = await readPDF(bytes);
    const page = await pdf.getPage(1);
    const text = await page.getTextContent();
    rows = text.items.flatMap((item) =>
      "str" in item && item.str.includes(" = ")
        ? [[...item.str.split(" = "), "S. 1 · " + item.str.split(" = ")[0]]]
        : [],
    );
    await pdf.destroy();
  }
  const version = rows.find((r) => r[0] === "Version")?.[1] || "";
  return rows.map(([key, value, location]) => ({
    key: key.trim(),
    value: value.trim().normalize("NFC"),
    file,
    location,
    version,
  }));
}
