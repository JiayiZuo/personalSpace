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
  const projects = new Set<string>();
  const ratedLines = new Set<string>();
  const routes = new Map(entries.filter(entry => entry.kind === "climb_route").map(entry => [entry.id, entry]));
  for (const [index, entry] of entries.entries()) {
    const {grade, result, tries} = entry.properties;
    if ((entry.kind !== "climb_attempt" && entry.kind !== "climb_route") || entry.properties.discipline !== discipline || !inRange(entry.date, from, to)) continue;
    if (gradeRank(grade, discipline) === null) continue;
    const key = attemptRouteKey(entry, index);
    if (entry.properties.openProject === "是") projects.add(key);
    if (result === "完攀" || result === "首攀" || result === "未完成") ratedLines.add(key);
    else if (entry.properties.openProject !== "是") continue;
    const route = entry.kind === "climb_route" ? entry : routes.get(entry.properties.route);
    const line = lines.get(key) ?? {key, title: entry.title, grade, tries: 0, sent: false, route};
    if (entry.kind === "climb_attempt") line.tries += Number(tries) > 0 ? Number(tries) : 1;
    line.sent ||= result === "首攀" || result === "完攀";
    lines.set(key, line);
  }
  const byGrade = new Map<string, {grade: string; logged: number; sent: number}>();
  for (const line of lines.values()) {
    if (!ratedLines.has(line.key)) continue;
    const grade = byGrade.get(line.grade) ?? {grade: line.grade, logged: 0, sent: 0};
    grade.logged++;
    if (line.sent) grade.sent++;
    byGrade.set(line.grade, grade);
  }
  return {
    grades: [...byGrade.values()].sort((a, b) => gradeRank(a.grade, discipline)! - gradeRank(b.grade, discipline)!),
    projects: [...lines.values()].filter(line => projects.has(line.key)).sort((a, b) => b.tries - a.tries),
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

function routeCount(value: string | undefined) {
  const number = measuredNumber(value, 0, 2147483647);
  return number !== null && Number.isInteger(number) ? number : null;
}

export type GradeCount = {grade: string; count: string};

export function readGradeCounts(value: string | undefined): GradeCount[] {
  if (!value) return [];
  try {
    const rows: unknown = JSON.parse(value);
    return Array.isArray(rows) ? rows.filter((row): row is GradeCount =>
      row && typeof row.grade === "string" && typeof row.count === "string") : [];
  } catch { return []; }
}

function gradedSends(entry: Entry, discipline: string) {
  return readGradeCounts(entry.properties.routesByGrade).flatMap(row => {
    const grade = discipline === "抱石" ? row.grade.trim().toUpperCase() : row.grade.trim().toLowerCase();
    const count = routeCount(row.count);
    return count !== null && gradeRank(grade, discipline) !== null ? [{grade, count}] : [];
  });
}

export function gradedSendTotal(entry: Entry) {
  const grades = gradedSends(entry, entry.properties.discipline);
  return grades.length ? grades.reduce((sum, row) => sum + row.count, 0) : null;
}

function attemptRouteKey(entry: Entry, index: number) {
  const {grade} = entry.properties;
  const route = entry.kind === "climb_route" ? entry.id : entry.properties.route;
  return route ? JSON.stringify([route, grade || "", entry.title.trim().normalize("NFKC").toLowerCase()]) : entry.id || "entry:" + index;
}

function climbingResultEntries(entries: Entry[]) {
  const records = new Map(entries.map(entry => [entry.id, entry]));
  return entries.map(entry => {
    if (entry.kind !== "climb_attempt" && entry.kind !== "climb_route") return entry;
    const route = entry.properties.route ? records.get(entry.properties.route) : undefined;
    const sessionID = entry.properties.session || route?.properties.session;
    const session = sessionID ? records.get(sessionID) : undefined;
    const grade = (entry.properties.grade || route?.properties.grade || "").normalize("NFKC").trim().toUpperCase().replace(/^5\.(\d+)([A-D])$/, (_, level, suffix) => "5." + level + suffix.toLowerCase());
    const raw = (entry.properties.result || "").normalize("NFKC").trim();
    const result = ({完攀: "完攀", 完成: "完攀", 已完成: "完攀", 首攀: "首攀", 未完成: "未完成", 未完攀: "未完成"} as Record<string, string>)[raw] || "";
    return {...entry, date: session?.date || entry.date || route?.date || "", properties: {
      ...entry.properties, grade, result, session: sessionID || "",
      discipline: entry.properties.discipline || route?.properties.discipline || session?.properties.discipline ||
        (/^V(?:B|\d+)$/.test(grade) ? "抱石" : /^5\./.test(grade) ? "难度" : ""),
    }};
  });
}

export function climbingGradeRates(entries: Entry[], discipline: string, from: string, to: string) {
  const records = climbingResultEntries(entries);
  const linkedRoutes = new Set(records.filter(entry => entry.kind === "climb_attempt" &&
    entry.properties.discipline === discipline && inRange(entry.date, from, to) &&
    gradeRank(entry.properties.grade, discipline) !== null && entry.properties.route)
    .map(entry => entry.date + "/" + entry.properties.grade + "/" + entry.properties.route));
  const days = new Map<string, {count: number; outcomes: Map<string, boolean | null>}>();
  for (const [index, entry] of records.entries()) {
    if (entry.properties.discipline !== discipline || !inRange(entry.date, from, to)) continue;
    if (entry.kind === "climb_session") {
      for (const {grade, count} of gradedSends(entry, discipline)) {
        const key = entry.date + "/" + grade;
        const day = days.get(key) ?? {count: 0, outcomes: new Map()};
        day.count += count;
        days.set(key, day);
      }
    }
    if (entry.kind === "climb_attempt" || entry.kind === "climb_route") {
      const {grade, result} = entry.properties;
      if (gradeRank(grade, discipline) === null) continue;
      const key = entry.date + "/" + grade;
      if (!result && entry.kind === "climb_route" && linkedRoutes.has(key + "/" + entry.id)) continue;
      const day = days.get(key) ?? {count: 0, outcomes: new Map()};
      const routeKey = attemptRouteKey(entry, index);
      const previous = day.outcomes.get(routeKey);
      const outcome = previous === true || result === "首攀" || result === "完攀" ? true :
        previous === false || result === "未完成" ? false : null;
      day.outcomes.set(routeKey, outcome);
      days.set(key, day);
    }
  }
  const grades = new Map<string, {grade: string; sent: number; logged: number}>();
  for (const [key, day] of days) {
    const grade = key.split("/")[1];
    const details = [...day.outcomes.values()];
    const detailSent = details.filter(value => value === true).length;
    const failed = details.filter(value => value === false).length;
    const unknown = details.length - detailSent - failed;
    const sent = Math.max(day.count, detailSent);
    const logged = sent + failed + Math.max(0, unknown - (sent - detailSent));
    if (!logged) continue;
    const row = grades.get(grade) ?? {grade, sent: 0, logged: 0};
    row.sent += sent;
    row.logged += logged;
    grades.set(grade, row);
  }
  return [...grades.values()].sort((a, b) => gradeRank(a.grade, discipline)! - gradeRank(b.grade, discipline)!);
}

function dailySendCounts(entries: Entry[]) {
  const days = new Map<string, Entry[]>();
  for (const entry of entries) {
    const day = days.get(entry.date) ?? [];
    day.push(entry);
    days.set(entry.date, day);
  }
  let totalSent = 0, ratedSent = 0, ratedTried = 0, countedSessions = 0;
  const daily: {date: string; sent: number; tried: number}[] = [];
  for (const [date, day] of days) {
    const startSent = ratedSent, startTried = ratedTried;
    let loggedSent = 0, explicitSent = 0, explicitTried = 0;
    const withoutDenominator = new Map<string, number>();
    for (const entry of day.filter(entry => entry.kind === "climb_session")) {
      const sent = gradedSendTotal(entry) ?? routeCount(entry.properties.routesSent);
      const tried = routeCount(entry.properties.routesTried);
      if (sent === null) continue;
      countedSessions++;
      loggedSent += sent;
      if (tried !== null && tried > 0 && sent <= tried) {
        explicitSent += sent;
        explicitTried += tried;
      } else if (tried === null) {
        if (entry.id) withoutDenominator.set(entry.id, sent);
      }
    }

    const routes = new Map<string, {sent: boolean; usable: boolean}>();
    const inferredSessions = new Set<string>();
    for (const [index, entry] of day.entries()) {
      if (entry.kind !== "climb_attempt" && entry.kind !== "climb_route") continue;
      const {result, session} = entry.properties;
      if (!["首攀", "完攀", "未完成"].includes(result)) continue;
      const key = attemptRouteKey(entry, index);
      const state = routes.get(key) ?? {sent: false, usable: false};
      state.sent ||= result !== "未完成";
      state.usable ||= explicitTried === 0 || withoutDenominator.has(session);
      if (withoutDenominator.has(session)) inferredSessions.add(session);
      routes.set(key, state);
    }
    const outcomes = [...routes.values()].filter(route => route.usable);
    const detailSent = outcomes.filter(route => route.sent).length;
    const failures = outcomes.length - detailSent;
    if (explicitTried > 0) {
      totalSent += loggedSent;
      ratedSent += explicitSent;
      ratedTried += explicitTried;
      if (inferredSessions.size > 0) {
        const inferredSent = [...inferredSessions].reduce((sum, id) => sum + (withoutDenominator.get(id) ?? 0), 0);
        ratedSent += inferredSent;
        ratedTried += inferredSent + failures;
      }
    } else {
      const sent = Math.max(loggedSent, detailSent);
      totalSent += sent;
      if (outcomes.length > 0) {
        ratedSent += sent;
        ratedTried += sent + failures;
      }
    }
    if (ratedTried > startTried) daily.push({date, sent: ratedSent - startSent, tried: ratedTried - startTried});
  }
  return {totalSent, ratedSent, ratedTried, countedSessions, daily};
}

export function climbingWeeks(entries: Entry[], discipline: string, weeks: number, today: string, anchor: Date) {
  const relevant = climbingResultEntries(entries).filter(entry => entry.properties.discipline === discipline && entry.date <= today);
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
    for (const entry of records) {
      const sends = entry.kind === "climb_session" ? gradedSends(entry, discipline).filter(row => row.count > 0).map(row => row.grade)
        : (entry.kind === "climb_attempt" || entry.kind === "climb_route") && ["完攀", "首攀"].includes(entry.properties.result) ? [entry.properties.grade] : [];
      for (const grade of sends) {
        const rank = gradeRank(grade, discipline);
        if (rank !== null && rank > bestRank) {
          bestGrade = grade;
          bestRank = rank;
        }
      }
      if (entry.kind === "climb_session") {
        sessions++;
        const duration = measuredNumber(entry.properties.minutes, 0);
        if (duration === null || duration === 0) continue;
        durationCount++;
        minutes += duration;
        const rpe = measuredNumber(entry.properties.rpe, 0, 10);
        if (rpe !== null) {
          loadCount++;
          load += duration * rpe;
        }
      }
    }
    return {from, to, partial: index === weeks - 1, sessions, durationCount, minutes, loadCount, load, bestGrade, bestRank, ...dailySendCounts(records)};
  });
}
