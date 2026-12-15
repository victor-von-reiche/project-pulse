export const intents: Record<string, string> = {
  land: "Flächenangebot",
  objection: "Einwand",
  offer: "Netzangebot",
  rejection: "Netzabsage",
  conditional: "Auflagen",
  acceptance: "Netzzusage",
  document: "Dokument",
  contract: "Vertrag",
  deadline: "Frist",
  grid: "Netzanschluss",
  status: "Status",
  information: "Information",
  request: "Anfrage",
};
export const kinds: Record<string, string> = {
  reply: "Antwort",
  follow_up: "Follow-up",
};
export const filters: Record<string, string> = {
  all: "Alle",
  review: "Zu prüfen",
  urgent: "Dringend",
  actionable: "Mit Aufgabe",
  pending: "Offen",
  deferred: "Zurückgestellt",
  escalated: "Eskalationen",
  missing: "Fehlende Unterlagen",
  history: "Verlauf",
  manual: "Manuell",
  tasks: "Aufgaben",
  timeline: "Zeitachse",
  memory: "Gedächtnis",
  contacts: "Kontakte",
};
export const agents: Record<string, string> = {
  Document: "Dokumente",
  Grid: "Netzprüfung",
  Financial: "Finanzen",
  Intake: "Eingang",
  Task: "Aufgaben",
  Risk: "Risiken",
  Communication: "Kommunikation",
  Monitoring: "Überwachung",
};
export const roles: Record<string, string> = {
  admin: "Administrator",
  manager: "Projektleitung",
  editor: "Bearbeitung",
  viewer: "Lesezugriff",
  intake: "Nachrichteneingang",
};
export const pages = [
  "Monitoring",
  "Portfolio",
  "Posteingang",
  "Freigaben",
  "Stakeholder",
  "Aktionsprotokoll",
  "Analysen",
  "Einstellungen",
  "Netzkarte",
];
export const statuses: Record<string, string> = {
  pending: "Offen",
  sent: "Versendet",
  rejected: "Abgelehnt",
  deferred: "Zurückgestellt",
  queued: "Freigegeben",
  sending: "Im Versand",
  uncertain: "Versand prüfen",
  cancelled: "Erledigt",
};
export const health = ["Im Plan", "Beobachten", "Kritisch"];
