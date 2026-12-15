export const site = "Agri-PV Sonnenried";
export const plan = {
  name: "Lageplan",
  ref: "SR-17",
  text: "Stand B · Maßstab 1:5.000 · Flur 18, Modulfelder A–D, Einspeisepunkt Nord",
};
export const sheet = {
  name: "Wechselrichter-Datenblatt",
  ref: "SR-17",
  text: "Stand 03 · Typ WR-250 · 250 kW je Gerät · 800 V AC · 50 Hz · 24 Geräte",
};
export const recipient = "anschluss@netzregion.example";
const request = {
  ref: "SR-17",
  sender: recipient,
  required: [plan.name, sheet.name],
};
export const agents = [
  "Intake",
  "Document",
  "Task",
  "Monitoring",
  "Communication",
] as const;
type Agent = (typeof agents)[number];
type Entry = { agent: Agent | "Expert"; text: string; day: number };
export type Case = {
  day: number;
  events: Entry[];
  task: {
    owner: string;
    document: string;
    requested: number;
    completed: number | null;
  };
  documents: (typeof plan)[];
  draft: string;
  sent: number | null;
  confirmed: boolean;
  reply: boolean;
};
export type Command =
  "receive" | "confirm" | "send" | "reply" | "restart" | 1 | 7 | 14;
export function start(): Case {
  const events: Entry[] = [];
  const project = [{ ref: plan.ref, name: site, contact: recipient }].find(
    (p) => p.ref === request.ref && p.contact === request.sender,
  );
  if (!project) throw Error("Projektzuordnung offen");
  events.push({
    agent: "Intake",
    text: "Netzanfrage " + request.ref + " zugeordnet",
    day: 0,
  });
  const documents = [plan].filter((d) => d.ref === project.ref);
  const missing = request.required.filter(
    (name) => !documents.some((d) => d.name === name),
  );
  events.push({
    agent: "Document",
    text: "Lageplan gefunden · " + missing.join(", ") + " fehlt",
    day: 0,
  });
  for (const name of missing)
    events.push({
      agent: "Task",
      text: name + " bei der Elektroplanung angefordert",
      day: 0,
    });
  events.push({
    agent: "Monitoring",
    text: "Einreichungsfrist erfasst · 14 Tage",
    day: 0,
  });
  return {
    day: 0,
    events,
    task: {
      owner: "Elektroplanung",
      document: missing[0],
      requested: 0,
      completed: null,
    },
    documents,
    draft: "",
    sent: null,
    confirmed: false,
    reply: false,
  };
}
export function advance(state: Case, command: Command): Case {
  if (command === "restart") return start();
  const next = { ...state, events: [...state.events] };
  function log(agent: Entry["agent"], text: string, day = next.day) {
    next.events.push({ agent, text, day });
  }
  if (typeof command === "number") {
    next.day += command;
    if (state.sent === null) {
      if (!state.draft && state.day < 7 && next.day >= 7)
        log("Task", "Elektroplanung an das Datenblatt erinnert", 7);
      for (const [offset, label] of [
        [12, "Frist in zwei Tagen"],
        [14, "Einreichung heute fällig"],
        [15, "Frist überschritten · Projektleitung informiert"],
      ] as const) {
        if (state.day < offset && next.day >= offset)
          log("Monitoring", label, offset);
      }
    } else if (
      !state.reply &&
      state.day < state.sent + 14 &&
      next.day >= state.sent + 14
    )
      log(
        "Monitoring",
        "Keine Antwort nach 14 Tagen · Projektleitung informiert",
        state.sent + 14,
      );
  } else if (command === "receive" && !state.draft) {
    next.documents = [...state.documents, sheet];
    log("Task", "Datenblatt erhalten · interne Anfrage abgeschlossen");
    if (
      !request.required.every((name) =>
        next.documents.some(
          (d) => d.name === name && d.ref === request.ref && d.text.trim(),
        ),
      )
    )
      return state;
    next.task = { ...state.task, completed: state.day };
    log("Document", "Beide Unterlagen dem Projekt zugeordnet");
    next.draft =
      "Guten Tag, zur Anfrage " +
      request.ref +
      " für " +
      site +
      " erhalten Sie den Lageplan und das Wechselrichter-Datenblatt. Bitte bestätigen Sie den Eingang und teilen Sie uns den nächsten Prüfschritt mit. Vielen Dank!";
    log("Communication", "Antwort mit zwei Anlagen vorbereitet");
  } else if (command === "confirm" && state.draft && state.sent === null) {
    next.confirmed = !state.confirmed;
  } else if (
    command === "send" &&
    state.confirmed &&
    state.sent === null &&
    state.draft
  ) {
    next.sent = state.day;
    log("Expert", "Technische Prüfung bestätigt und Versand freigegeben");
    log(
      "Communication",
      "Antwort und beide Anlagen an " + recipient + " versendet (Simulation)",
    );
    log("Monitoring", "Rückmeldung in 14 Tagen prüfen");
  } else if (command === "reply" && state.sent !== null && !state.reply) {
    next.reply = true;
    log("Intake", "Netzbetreiber bestätigt den Eingang beider Anlagen");
    log("Monitoring", "Rückmeldung eingegangen · Überwachung beendet");
  } else return state;
  return next;
}
export function stamp(day: number) {
  return new Date(Date.UTC(2027, 0, 15 + day)).toLocaleDateString("de-DE", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
