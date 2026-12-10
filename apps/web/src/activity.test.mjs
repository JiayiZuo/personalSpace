import assert from "node:assert/strict";
import test from "node:test";
import { climbingGradeRates, climbingSummary, climbingWeeks, gradeRank, weekRange, weekSummary } from "./activity.ts";

function entry(kind, id, date, properties) {
  return {kind, id, date, title: id, body: "", properties, version: 1};
}

test("V4 rates include unfinished records with older result text or inherited route fields", () => {
  const date = "2026-12-06";
  const rows = [
    entry("climb_attempt", "黑色", date, {discipline: "抱石", grade: "V4", result: "完攀"}),
    entry("climb_route", "紫线", date, {grade: "v4"}),
    entry("climb_attempt", "紫色", "", {route: "紫线", result: "未完成"}),
    entry("climb_route", "橙色", date, {grade: "Ｖ４", result: "未完攀 "}),
  ];
  assert.deepEqual(climbingGradeRates(rows, "抱石", date, date), [{grade: "V4", sent: 1, logged: 3}]);
});

test("editing a legacy route adds its result without counting its linked attempt twice", () => {
  const date = "2026-12-06";
  const properties = {discipline: "抱石", grade: "V4"};
  const route = entry("climb_route", "orange", date, properties);
  const attempt = {...entry("climb_attempt", "try", date, {...properties, route: "orange", result: "未完成"}), title: route.title};
  assert.deepEqual(climbingGradeRates([route], "抱石", date, date), [{grade: "V4", sent: 0, logged: 1}]);
  const edited = {...route, properties: {...properties, result: "完攀"}};
  assert.deepEqual(climbingGradeRates([edited, attempt], "抱石", date, date), [{grade: "V4", sent: 1, logged: 1}]);
});

test("one logged V4 send and three V4 route cards produce a one-in-three rate", () => {
  const date = "2026-12-06";
  const props = {discipline: "抱石", grade: "V4"};
  const session = entry("climb_session", "mars", date, {...props, routesByGrade: '[{"grade":"V4","count":1}]'});
  const rows = [
    session,
    entry("climb_attempt", "黑色", date, {...props, session: "mars", result: "完攀"}),
    entry("climb_route", "紫色", "2026-12-07", {...props, session: "mars"}),
    entry("climb_route", "橙色", "2026-12-07", {...props, session: "mars"}),
  ];
  assert.deepEqual(climbingGradeRates(rows, "抱石", date, date), [{grade: "V4", sent: 1, logged: 3}]);
});

test("different named V4 routes count separately even with the same linked route", () => {
  const date = "2026-12-06";
  const rows = ["黑色", "紫色", "橙色", "橙色"].map((title, index) => ({
    ...entry("climb_attempt", String(index), date, {
      discipline: "抱石", grade: "V4", route: "shared", result: index === 0 ? "完攀" : "未完成",
    }),
    title,
  }));
  assert.deepEqual(climbingGradeRates(rows, "抱石", date, date), [{grade: "V4", sent: 1, logged: 3}]);
});

test("grade counts combine with unfinished routes by grade and provide daily totals without duplication", () => {
  const date = "2026-12-02";
  const logs = [
    entry("climb_session", "totals", date, {discipline:"抱石", routesSent:"9", routesByGrade:JSON.stringify([{grade:"V3",count:"4"},{grade:"V4",count:"2"}])}),
    entry("climb_attempt", "sent", date, {discipline:"抱石", grade:"V4", route:"a", result:"完攀"}),
    entry("climb_attempt", "fail3", date, {discipline:"抱石", grade:"V3", route:"b", result:"未完成"}),
    entry("climb_attempt", "fail4", date, {discipline:"抱石", grade:"V4", route:"c", result:"未完成"}),
  ];
  assert.deepEqual(climbingGradeRates(logs,"抱石",date,date), [
    {grade:"V3",sent:4,logged:5},{grade:"V4",sent:2,logged:3},
  ]);
  const [week] = climbingWeeks(logs,"抱石",1,date,new Date(2026,11,2));
  assert.deepEqual(week.daily,[{date,sent:6,tried:8}]);
  assert.equal(week.bestGrade,"V4");
  const [emptyWeek, recordedWeek] = climbingWeeks(logs,"抱石",2,date,new Date(2026,11,2));
  assert.deepEqual(emptyWeek.daily,[]);
  assert.deepEqual(recordedWeek.daily,[{date,sent:6,tried:8}]);
});

test("session counts support send-only logs and do not double count detailed attempts", () => {
  const date = "2026-12-02";
  const logs = [
    entry("climb_session", "totals", date, {discipline:"抱石", routesSent:"4", routesTried:"5"}),
    entry("climb_session", "send-only", date, {discipline:"抱石", routesSent:"3"}),
    entry("climb_session", "no-sends", date, {discipline:"抱石", routesSent:"0", routesTried:"3"}),
    entry("climb_attempt", "detailed", date, {discipline:"抱石", result:"完攀", grade:"V4"}),
  ];
  const [week] = climbingWeeks(logs, "抱石", 1, date, new Date(2026, 11, 2));
  assert.deepEqual([week.totalSent, week.ratedSent, week.ratedTried, week.countedSessions], [7, 4, 8, 3]);
});

test("daily aggregate combines six logged sends and two unfinished routes, without counting repeated attempts twice", () => {
  const date = "2026-12-02";
  const logs = [
    entry("climb_session", "log", date, {discipline:"抱石", routesSent:"6"}),
    entry("climb_attempt", "one", date, {discipline:"抱石", route:"A", result:"未完成"}),
    {...entry("climb_attempt", "repeat", date, {discipline:"抱石", route:"A", result:"未完成", tries:"4"}), title:"one"},
    entry("climb_attempt", "two", date, {discipline:"抱石", route:"B", result:"未完成"}),
    entry("climb_attempt", "before", "2026-12-01", {discipline:"抱石", route:"C", result:"未完成"}),
  ];
  const [week] = climbingWeeks(logs.slice(0, -1), "抱石", 1, date, new Date(2026, 11, 2));
  assert.deepEqual([week.ratedSent, week.ratedTried, week.ratedSent / week.ratedTried], [6, 8, 0.75]);
  const [full] = climbingWeeks(logs, "抱石", 1, date, new Date(2026, 11, 2));
  assert.deepEqual([full.ratedSent, full.ratedTried], [6, 9]);
});

test("weekly load ignores missing or out-of-scale RPE and keeps true zero", () => {
  const records = [
    entry("climb_session", "complete", "2026-12-01", {discipline: "抱石", minutes: "60", rpe: "7"}),
    entry("climb_session", "missing", "2026-12-01", {discipline: "抱石", minutes: "40", rpe: ""}),
    entry("climb_session", "zero", "2026-12-02", {discipline: "抱石", minutes: "30", rpe: "0"}),
    entry("climb_session", "invalid", "2026-12-02", {discipline: "抱石", minutes: "20", rpe: "11"}),
    entry("climb_session", "future", "2026-12-06", {discipline: "抱石", minutes: "99", rpe: "10"}),
    entry("climb_attempt", "send", "2026-12-02", {discipline: "抱石", grade: "V4", result: "完攀"}),
    entry("climb_attempt", "try", "2026-12-02", {discipline: "抱石", grade: "V5", result: "未完成"}),
  ];
  const [week] = climbingWeeks(records, "抱石", 1, "2026-12-02", new Date(2026, 11, 2));
  assert.deepEqual([week.sessions, week.minutes, week.loadCount, week.load, week.bestGrade, week.partial], [4, 150, 2, 420, "V4", true]);
  assert.ok(gradeRank("5.10d", "难度") < gradeRank("5.11a", "难度"));
  assert.equal(gradeRank("5.11a", "抱石"), null);
});

test("week review separates completed date from task planning date", () => {
  const [from, to] = weekRange(0, new Date(2026, 11, 2));
  assert.deepEqual([from, to], ["2026-11-30", "2026-12-06"]);
  const summary = weekSummary([
    entry("task", "late", "2026-11-28", {status: "已完成", completedOn: "2026-12-01"}),
    entry("task", "legacy", "2026-12-02", {status: "已完成"}),
    entry("task", "future", "2026-12-03", {status: "进行中"}),
    entry("study", "study", "2026-12-03", {minutes: "45"}),
  ], from, to);
  assert.deepEqual(summary.completedTasks.map(task => task.id), ["late", "legacy"]);
  assert.equal(summary.studyMinutes, 45);
});

test("a linked route contributes one line and combines attempts across entries", () => {
  const data = [
    entry("climb_route", "route", "2026-11-29", {discipline: "抱石", grade: "V4"}),
    {...entry("climb_attempt", "try1", "2026-12-01", {route: "route", discipline: "抱石", grade: "V4", tries: "4", result: "未完成", openProject: "是"}), title:"route"},
    {...entry("climb_attempt", "try2", "2026-12-02", {route: "route", discipline: "抱石", grade: "V4", tries: "2", result: "完攀"}), title:"route"},
    entry("climb_attempt", "legacy", "2026-12-03", {discipline: "抱石", grade: "V4", tries: "1", result: "未完成"}),
    entry("climb_attempt", "lead", "2026-12-03", {discipline: "难度", grade: "5.11a", tries: "8", result: "未完成"}),
  ];
  const early = climbingSummary(data, "抱石", "2026-12-01", "2026-12-01");
  assert.equal(early.projects[0].tries, 4);
  const result = climbingSummary(data, "抱石", "2026-12-01", "2026-12-06");
  assert.deepEqual(result.grades, [{grade: "V4", logged: 2, sent: 1}]);
  assert.deepEqual(result.projects.map(line => [line.title, line.tries]), [["route", 6]]);
});
