import { Button, Card, Empty, Segmented, Table } from "antd";
import { useState } from "react";
import { climbingSummary, localDate, weekRange, weekSummary, type Entry } from "./activity";

export function ClimbingTrends({entries, onOpen}: {entries: Entry[]; onOpen: (entry: Entry) => void}) {
  const [discipline, setDiscipline] = useState<"抱石" | "难度">("抱石");
  const today = localDate();
  const [from] = weekRange(-3);
  const training = entries.filter(entry => entry.properties.discipline === discipline);
  const weeks = [-3, -2, -1, 0].map(offset => {
    const [start, end] = weekRange(offset);
    const summary = weekSummary(training, start, end < today ? end : today);
    return {start, count: summary.training.length, minutes: summary.trainingMinutes};
  });
  const {grades, projects} = climbingSummary(entries, discipline, from, today);
  return <div className="report-grid">
    <Card title="近四周训练" extra={<Segmented options={["抱石", "难度"]} value={discipline} onChange={setDiscipline} />}>
      {weeks.map(week => <div key={week.start} className="entry"><span>{week.start} 起</span><strong>{week.count} 次 · {week.minutes} 分钟</strong></div>)}
    </Card>
    <Card title="各等级完攀率">
      {grades.length ? <Table rowKey="grade" size="small" pagination={false} dataSource={grades} columns={[
        {title: "等级", dataIndex: "grade"}, {title: "完攀 / 记录线路", render: (_, row) => row.sent + " / " + row.logged},
        {title: "完攀率", render: (_, row) => Math.round(row.sent / row.logged * 100) + "%"},
      ]} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无线路尝试" />}
    </Card>
    <Card title="待攻克线路">
      {projects.length ? projects.map(line => <div className="entry" key={line.key}>
        <span>{line.route ? <Button type="link" onClick={() => onOpen(line.route!)}>{line.title}</Button> : line.title} · {line.grade}</span>
        <strong>{line.tries} 次尝试</strong>
      </div>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="近期没有未完攀的线路" />}
    </Card>
  </div>;
}
