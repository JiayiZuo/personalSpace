import { Button, Card, Empty, Select, Space, Table } from "antd";
import { useState } from "react";
import { weekRange, weekSummary, type Entry } from "./activity";
import { usePreferences } from "./preferences";
import { ReviewSections } from "./planning-review";
import { SortableCards } from "./sortable-cards";
import { calendarDate, zonedDate } from "./timezone";

const periods = ["日", "周", "月", "季度", "年"] as const;
type Period = typeof periods[number];

export function currentRange(period: Period, today = new Date()) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  switch (period) {
    case "周": start.setDate(start.getDate() - (start.getDay() + 6) % 7); break;
    case "月": start.setDate(1); break;
    case "季度": start.setMonth(Math.floor(start.getMonth() / 3) * 3, 1); break;
    case "年": start.setMonth(0, 1); break;
  }
  const asDate = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, "0")).join("-");
  return [asDate(start), asDate(today)] as const;
}

export function Reports({ entries, reviewOrderScope, onReview, onOpen }: {entries: Entry[]; reviewOrderScope: string; onReview: (date: string, existing?: Entry) => void; onOpen: (entry: Entry) => void}) {
  const {preferences, t} = usePreferences();
  const anchor = calendarDate(zonedDate(preferences.timezone));
  const [period, setPeriod] = useState<Period>("周");
  const [offset, setOffset] = useState(0);
  if (period === "周") {
    const [from, to] = weekRange(offset, anchor);
    const summary = weekSummary(entries, from, to);
    const notes = entries.filter(entry => entry.kind === "review" && entry.properties.period === "周" && entry.date === from);
    const highlights = [
      {label: t("完成目标"), value: summary.achieved + " / " + summary.goals.length, rows: summary.goals},
      {label: t("完成任务"), value: summary.completedTasks.length + " " + t("项"), rows: summary.completedTasks},
      {label: t("攀岩训练"), value: summary.training.length + " " + t("次") + " · " + summary.trainingMinutes + " " + t("分钟"), rows: summary.training},
      {label: t("学习投入"), value: summary.studyMinutes + " " + t("分钟"), rows: summary.study},
    ];
    return <div className="report-grid">
      <Card title={t("每周复盘")} extra={<Select aria-label={t("复盘周期")} value={period} onChange={setPeriod} options={periods.map(value => ({value, label: t(value)}))} />}>
        <Space wrap><Button onClick={() => setOffset(value => value - 1)}>{t("上一周")}</Button>
          <span>{from} {t("至")} {to}</span><Button disabled={offset === 0} onClick={() => setOffset(value => value + 1)}>{t("下一周")}</Button></Space>
        {highlights.map(item => <div key={item.label} className="entry">
          <div><strong>{item.label}</strong><div>{item.rows.map(entry => <Button key={entry.id} type="link" onClick={() => onOpen(entry)}>{entry.title}</Button>)}</div></div>
          <span>{item.value}</span>
        </div>)}
      </Card>
      <Card title={t("周复盘")} extra={!notes.length && <Button onClick={() => onReview(from)}>{t("写复盘")}</Button>}>
        {notes.length ? <SortableCards scope={reviewOrderScope} className="schedule-grid" items={notes} render={(note, handle) => <article className="entry schedule-card goal-card">
          <div className="schedule-card-header"><strong>{note.title}</strong><Space>{handle}<Button size="small" onClick={() => onReview(from, note)}>{t("编辑复盘")}</Button></Space></div>
          <ReviewSections entry={note} />
        </article>} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("这一周还没有手写复盘")} />}
      </Card>
    </div>;
  }
  const [from, to] = currentRange(period, anchor);
  const selected = entries.filter(entry => entry.date >= from && entry.date <= to);
  const tasks = selected.filter(entry => entry.kind === "task");
  const sessions = selected.filter(entry => entry.kind === "climb_session");
  const minutes = (kind: string) => selected.filter(entry => entry.kind === kind).reduce((sum, entry) => sum + (Number(entry.properties.minutes) || 0), 0);
  const metrics = [
    {label:t("任务完成"), value: tasks.filter(task => task.properties.status === "已完成").length + " / " + tasks.length},
    {label:t("攀岩训练"), value: sessions.length + " " + t("次") + " · " + minutes("climb_session") + " " + t("分钟")},
    {label:t("学习投入"), value: minutes("study") + " " + t("分钟")},
    {label:t("灵感与日记"), value: selected.filter(entry => entry.kind === "inspiration" || entry.kind === "journal").length + " " + t("篇")},
    {label:t("穿搭记录"), value: selected.filter(entry => entry.kind === "wear").length + " " + t("次")},
  ];
  const byGrade = new Map<string, {key: string; discipline: string; grade: string; logged: number; finished: number; first: number}>();
  for (const entry of selected.filter(entry => entry.kind === "climb_attempt")) {
    const {discipline, grade, result} = entry.properties;
    const key = discipline + "/" + grade;
    const row = byGrade.get(key) ?? {key, discipline, grade, logged: 0, finished: 0, first: 0};
    row.logged++;
    if (result === "完攀" || result === "首攀") row.finished++;
    if (result === "首攀") row.first++;
    byGrade.set(key, row);
  }
  return <div className="report-grid">
    <Card title={t("周期概览")} extra={<Select aria-label={t("复盘周期")} value={period} onChange={setPeriod} options={periods.map(value => ({value, label: t(value)}))} />}>
      <div className="metadata">{from} {t("至")} {to}</div>
      {metrics.map(metric => <div className="entry" key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong></div>)}
    </Card>
    <Card title={t("攀岩完攀统计")}>
      {byGrade.size === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("本周期暂无线路记录")} /> :
        <Table size="small" pagination={false} scroll={{x:400}}
          dataSource={[...byGrade.values()].sort((a,b) => a.discipline.localeCompare(b.discipline) || a.grade.localeCompare(b.grade, undefined, {numeric:true}))}
          columns={[
            {title:t("项目"),dataIndex:"discipline",render: value => t(value)},{title:t("等级"),dataIndex:"grade"},
            {title:t("完攀 / 线路"),render:(_, row) => row.finished + " / " + row.logged},
            {title:t("首攀"),dataIndex:"first"},
          ]}/>}
    </Card>
  </div>;
}
