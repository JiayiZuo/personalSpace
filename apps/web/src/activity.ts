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
    if (gradeRank(grade, discipline) === null) continue;
    if (result !== "完攀" && result !== "首攀" && result !== "未完成") continue;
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
    grades: [...byGrade.values()].sort((a, b) => gradeRank(a.grade, discipline)! - gradeRank(b.grade, discipline)!),
    projects: [...lines.values()].filter(line => !line.sent).sort((a, b) => b.tries - a.tries).slice(0, 5),
  };
}

export function gradeRank(grade: string | undefined, discipline: string): number | null {
  if (!grade) return null;
  if (discipline === "抱石") {
    if (grade.toUpperCase() === "VB") return -1;
    const v = /^V(\d{1,2})$/i.exec(grade);
    return v ? Number(v[1]) : null;
  }
  const yds = /^5\.(\d{1,2})([a-d]?)$/i.exec(grade);
  if (!yds) return null;
  const suffix = yds[2].toLowerCase();
  return Number(yds[1]) * 5 + (suffix ? "abcd".indexOf(suffix) + 1 : 0);
}

function measuredNumber(value: string | undefined, min: number, max = Infinity) {
  if (!value?.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}

export function climbingWeeks(entries: Entry[], discipline: string, weeks: number, today: string, anchor: Date) {
  const relevant = entries.filter(entry => entry.properties.discipline === discipline && entry.date <= today);
  return Array.from({length: weeks}, (_, index) => {
    const [from, end] = weekRange(index - weeks + 1, anchor);
    const to = end < today ? end : today;
    const records = relevant.filter(entry => inRange(entry.date, from, to));
    let sessions = 0;
    let durationCount = 0;
    let minutes = 0;
    let loadCount = 0;
    let load = 0;
    let bestGrade: string | null = null;
    let bestRank = -Infinity;
    let totalSent = 0;
    let ratedSent = 0;
    let ratedTried = 0;
    let countedSessions = 0;
    for (const entry of records) {
      if (entry.kind === "climb_session") {
        sessions++;
        const sent = measuredNumber(entry.properties.routesSent, 0, 2147483647);
        const tried = measuredNumber(entry.properties.routesTried, 0, 2147483647);
        if (sent !== null && Number.isInteger(sent)) {
          totalSent += sent;
          countedSessions++;
          if (tried !== null && Number.isInteger(tried) && tried > 0 && sent <= tried) {
            ratedSent += sent;
            ratedTried += tried;
          }
        }
        const duration = measuredNumber(entry.properties.minutes, 0);
        if (duration === null || duration === 0) continue;
        durationCount++;
        minutes += duration;
        const rpe = measuredNumber(entry.properties.rpe, 0, 10);
        if (rpe !== null) {
          loadCount++;
          load += duration * rpe;
        }
      } else if (entry.kind === "climb_attempt" && ["完攀", "首攀"].includes(entry.properties.result)) {
        const rank = gradeRank(entry.properties.grade, discipline);
        if (rank !== null && rank > bestRank) {
          bestGrade = entry.properties.grade;
          bestRank = rank;
        }
      }
    }
    return {from, to, partial: index === weeks - 1, sessions, durationCount, minutes, loadCount, load, bestGrade, bestRank, totalSent, ratedSent, ratedTried, countedSessions};
  });
}
