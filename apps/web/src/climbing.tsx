import { Button, Card, Empty, Segmented, Table } from "antd";
import { useState } from "react";
import { climbingSummary, weekRange, weekSummary, type Entry } from "./activity";
import { usePreferences } from "./preferences";
import { calendarDate, zonedDate } from "./timezone";

export function ClimbingTrends({entries, onOpen}: {entries: Entry[]; onOpen: (entry: Entry) => void}) {
  const {preferences, t} = usePreferences();
  const [discipline, setDiscipline] = useState<"抱石" | "难度">("抱石");
  const today = zonedDate(preferences.timezone);
  const anchor = calendarDate(today);
  const [from] = weekRange(-3, anchor);
  const training = entries.filter(entry => entry.properties.discipline === discipline);
  const weeks = [-3, -2, -1, 0].map(offset => {
    const [start, end] = weekRange(offset, anchor);
    const summary = weekSummary(training, start, end < today ? end : today);
    return {start, count: summary.training.length, minutes: summary.trainingMinutes};
  });
  const {grades, projects} = climbingSummary(entries, discipline, from, today);
  return <section className="climbing-trends" aria-label={t("攀岩趋势")}>
    <div className="climbing-trends-heading">
      <h2>{t("攀岩趋势")}</h2>
      <Segmented aria-label={t("项目")} options={[{value: "抱石", label: t("抱石")}, {value: "难度", label: t("难度")}]} value={discipline} onChange={setDiscipline} />
    </div>
    <div className="climbing-trends-grid">
    <Card title={t("近四周训练")}>
      {weeks.map(week => <div key={week.start} className="entry"><span>{week.start}</span><strong>{week.count} {t("次")} · {week.minutes} {t("分钟")}</strong></div>)}
    </Card>
    <Card title={t("各等级完攀率")}>
      {grades.length ? <Table rowKey="grade" size="small" pagination={false} dataSource={grades} columns={[
        {title: t("等级"), dataIndex: "grade"}, {title: t("完攀 / 记录线路"), render: (_, row) => row.sent + " / " + row.logged},
        {title: t("完攀率"), render: (_, row) => Math.round(row.sent / row.logged * 100) + "%"},
      ]} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无线路尝试")} />}
    </Card>
    <Card title={t("待攻克线路")}>
      {projects.length ? projects.map(line => <div className="entry" key={line.key}>
        <span>{line.route ? <Button type="link" onClick={() => onOpen(line.route!)}>{line.title}</Button> : line.title} · {line.grade}</span>
        <strong>{line.tries} {t("次尝试")}</strong>
      </div>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("近期没有未完攀的线路")} />}
    </Card>
    </div>
  </section>;
}
