import assert from "node:assert/strict";
import test from "node:test";
import { climbingSummary, weekRange, weekSummary } from "./activity.ts";

function entry(kind, id, date, properties) {
  return {kind, id, date, title: id, body: "", properties, version: 1};
}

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
    entry("climb_attempt", "try1", "2026-12-01", {route: "route", discipline: "抱石", grade: "V4", tries: "4", result: "未完成"}),
    entry("climb_attempt", "try2", "2026-12-02", {route: "route", discipline: "抱石", grade: "V4", tries: "2", result: "完攀"}),
    entry("climb_attempt", "legacy", "2026-12-03", {discipline: "抱石", grade: "V4", tries: "1", result: "未完成"}),
    entry("climb_attempt", "lead", "2026-12-03", {discipline: "难度", grade: "5.11a", tries: "8", result: "未完成"}),
  ];
  const early = climbingSummary(data, "抱石", "2026-12-01", "2026-12-01");
  assert.equal(early.projects[0].tries, 4);
  const result = climbingSummary(data, "抱石", "2026-12-01", "2026-12-06");
  assert.deepEqual(result.grades, [{grade: "V4", logged: 2, sent: 1}]);
  assert.deepEqual(result.projects.map(line => line.key), ["legacy"]);
});
