import profile from "./profile.json";
import { type Records, type Fact, names } from "./extract";
export type Field = { value: string; sources: Fact[]; formula?: string };
export function requirements(data: Records) {
  const keys = new Set(
    data
      .flat()
      .filter((x) => x.value)
      .map((x) => x.key),
  );
  const conditions = profile.conditions.filter(([key, val]) =>
    data.flat().some((f) => f.key === key && f.value === val),
  );
  const required = [
    ...profile.required,
    ...conditions.flatMap((row) => row.slice(3)),
  ];
  return {
    conditions,
    required,
    missing: required.filter((key) => !keys.has(key)),
  };
}
export function validate(
  data: Records,
  selected: number,
  checklist = requirements(data),
) {
  const errors = checklist.missing.map((k) => k + " fehlt");
  const item = (i: number, key: string) => data[i].find((f) => f.key === key);
  const get = (i: number, key: string) => item(i, key)?.value ?? "";
  const fields: Record<string, Field> = {};
  function add(
    key: string,
    value: string,
    sources: (Fact | undefined)[],
    formula?: string,
  ) {
    if (!value || sources.some((f) => !f?.value)) {
      errors.push(key + " unvollständig");
      return;
    }
    fields[key] = { value, sources: sources as Fact[], formula };
  }
  for (const i of [0, 1, 7])
    for (const f of data[i])
      if (Object.values(profile.fields).includes(f.key))
        add(f.key, f.value, [f]);
  for (const [i, rows] of data.entries()) {
    if (i === 2 && !rows.length) continue;
    if (get(i, "Projekt") !== "SR-017" || !get(i, "Version"))
      errors.push(names[i] + " · Zuordnung oder Version fehlt");
  }
  if (get(2, "Pächter") !== get(0, "Betreiber") && data[2].length)
    errors.push("Pächter weicht vom Betreiber ab");
  const land = get(1, "Flurstücke")
    .split(",")
    .map((p) => p.trim());
  for (const i of [2, 3]) {
    const covered = get(i, "Flurstücke")
      .split(",")
      .map((p) => p.trim());
    if (
      !land.every((p) => p && covered.includes(p)) ||
      get(i, "Gemarkung") !== get(1, "Gemarkung")
    )
      errors.push(names[i] + " · Flächennachweis fehlt oder weicht ab");
  }
  if (
    get(3, "Koordinaten") !== get(1, "Koordinaten") ||
    get(3, "Maßstab") !== "1:500"
  )
    errors.push("Lageplan prüfen");
  for (const [i, k, v] of [
    [0, "Speicher", "Nein"],
    [0, "Bestandsanlagen", "Nein"],
    [0, "Rolle", "Elektroplaner"],
    [0, "Vermarktung", "Direktvermarktung"],
    [0, "Netzanschluss vorhanden", "Nein"],
    [1, "Bauart", "Freifläche"],
    [7, "Messkonzept", "1"],
    [7, "Speicher", "Nein"],
    [0, "Netzbetreiber", "Netze BW"],
    [8, "Auftraggeber", get(0, "Betreiber")],
    [8, "Bevollmächtigt", get(0, "Planer")],
  ] as const)
    if (get(i, k) !== v) errors.push(k + " außerhalb des Demoprofils");
  const plans = [4, 5].map((i) => ({
    i,
    date: get(i, "Stand"),
    version: get(i, "Version"),
    count: Number(get(i, "Wechselrichter")),
    cell: item(i, "Wechselrichter")?.location,
  }));
  if (
    plans[0].version !== "V1" ||
    plans[1].version !== "V2" ||
    !(Date.parse(plans[1].date) > Date.parse(plans[0].date))
  )
    errors.push("Revisionsfolge unklar");
  const conflict = plans[0].count !== plans[1].count;
  const choice = plans.find((p) => p.i === selected);
  const power = "AC je Einheit (kW)",
    apparent = "S je Einheit (kVA)",
    watts = "Modulleistung (Wp)";
  for (const p of plans) {
    if (!Number.isSafeInteger(p.count) || p.count <= 0)
      errors.push("Ungültige Stückzahl");
    for (const k of ["Module", watts, "Modultyp"])
      if (!get(p.i, k) || get(p.i, k) !== get(4, k))
        errors.push(k + " abweichend");
    for (const k of ["Typ", power, apparent])
      if (!get(p.i, k) || get(p.i, k) !== get(6, k))
        errors.push(k + " weicht vom Zertifikat ab");
  }
  const i = choice?.i ?? 4;
  const modules = Number(get(i, "Module")),
    wp = Number(get(i, watts));
  if (
    ![modules, wp, Number(get(6, power)), Number(get(6, apparent))].every(
      (x) => Number.isFinite(x) && x > 0,
    ) ||
    !Number.isInteger(modules) ||
    Number(get(6, power)) > Number(get(6, apparent))
  )
    errors.push("Leistungsdaten ungültig");
  add(
    "Modulleistung",
    String((modules * wp) / 1000),
    [item(i, "Module"), item(i, watts)],
    modules + " × " + wp + " Wp / 1.000",
  );
  if (choice) {
    for (const [key, unit] of [
      ["Wirkleistung", power],
      ["Scheinleistung", apparent],
    ]) {
      const total = choice.count * Number(get(6, unit));
      if (key === "Wirkleistung" && total < profile.minimumKW)
        errors.push("Unterhalb der Profilgrenze");
      add(
        key,
        String(total),
        [item(i, "Wechselrichter"), item(6, unit)],
        choice.count + " × " + get(6, unit),
      );
    }
  }
  add("Lage", get(1, "Gemarkung") + ", " + get(1, "Koordinaten"), [
    item(1, "Gemarkung"),
    item(1, "Koordinaten"),
  ]);
  add(
    "Hinweis",
    "DEMO SR-017 / Agri-PV / " +
      get(0, "Planungsannahme") +
      " (Annahme) / nicht einreichen",
    [item(0, "Projekt"), item(0, "Planungsannahme")],
  );
  return {
    fields,
    errors: [...new Set(errors)],
    plans,
    conflict,
    choice,
    checklist,
    valid:
      !!choice &&
      !errors.length &&
      Object.values(profile.fields).every((k) => fields[k]?.value),
  };
}
export type Result = ReturnType<typeof validate>;
