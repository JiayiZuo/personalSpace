export type Entry = {
  id?: string;
  kind: string;
  title: string;
  date: string;
  body: string;
  properties: Record<string, string>;
  version: number;
  attachments?: {id: string; filename: string}[];
  climbAttachments?: {id: string; filename: string; mediaType: string}[];
};

export function localDate(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

export function weekRange(offset = 0, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - (start.getDay() + 6) % 7 + offset * 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return [localDate(start), localDate(end)] as const;
}

export function inRange(date: string, from: string, to: string) {
  return date >= from && date <= to;
}

export function weekSummary(entries: Entry[], from: string, to: string) {
  const current = entries.filter(entry => inRange(entry.date, from, to));
  const done = (entry: Entry) => entry.properties.status === "已完成";
  const completedTasks = entries.filter(entry => entry.kind === "task" && done(entry) && inRange(entry.properties.completedOn || entry.date, from, to));
  const completedGoals = entries.filter(entry => entry.kind === "goal" && done(entry) && inRange(entry.properties.completedOn || entry.date, from, to));
  const goals = [...new Set([...current.filter(entry => entry.kind === "goal"), ...completedGoals])];
  const training = current.filter(entry => entry.kind === "climb_session");
  const study = current.filter(entry => entry.kind === "study");
  const minutes = (rows: Entry[]) => rows.reduce((sum, entry) => sum + Math.max(0, Number(entry.properties.minutes) || 0), 0);
  return { completedTasks, goals, achieved: completedGoals.length, training, study, trainingMinutes: minutes(training), studyMinutes: minutes(study) };
}

export function climbingSummary(entries: Entry[], discipline: string, from: string, to: string) {
  const lines = new Map<string, {key: string; title: string; grade: string; tries: number; sent: boolean; route?: Entry}>();
  const routes = new Map(entries.filter(entry => entry.kind === "climb_route").map(entry => [entry.id, entry]));
  for (const [index, entry] of entries.entries()) {
    const {route, grade, result, tries} = entry.properties;
    if (entry.kind !== "climb_attempt" || entry.properties.discipline !== discipline || !inRange(entry.date, from, to)) continue;
    const key = route ? route + "/" + grade : entry.id || String(index);
    const line = lines.get(key) ?? {key, title: routes.get(route)?.title ?? entry.title, grade, tries: 0, sent: false, route: routes.get(route)};
    line.tries += Number(tries) > 0 ? Number(tries) : 1;
    line.sent ||= result === "首攀" || result === "完攀";
    lines.set(key, line);
  }
  const byGrade = new Map<string, {grade: string; logged: number; sent: number}>();
  for (const line of lines.values()) {
    const grade = byGrade.get(line.grade) ?? {grade: line.grade, logged: 0, sent: 0};
    grade.logged++;
    if (line.sent) grade.sent++;
    byGrade.set(line.grade, grade);
  }
  return {
    grades: [...byGrade.values()].sort((a, b) => a.grade.localeCompare(b.grade, undefined, {numeric: true})),
    projects: [...lines.values()].filter(line => !line.sent).sort((a, b) => b.tries - a.tries).slice(0, 5),
  };
}
