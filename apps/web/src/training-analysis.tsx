import { Card, Empty, Segmented, Space } from "antd";
import { useState } from "react";
import { gradeRank, readGradeCounts, type Entry } from "./activity";
import { usePreferences } from "./preferences";
import { addDays, zonedDate } from "./timezone";

function measure(entry: Entry, key: string, maximum = Infinity) {
  const raw = entry.properties[key]?.trim();
  if (!raw) return null;
  const number = Number(raw);
  return Number.isFinite(number) && number >= 0 && number <= maximum ? number : null;
}

function load(entry: Entry) {
  const minutes = measure(entry, "minutes");
  const rpe = measure(entry, "rpe", 10);
  return minutes !== null && minutes > 0 && rpe !== null ? minutes * rpe : null;
}

function summarize(entries: Entry[]) {
  const values = entries.map(load).filter((value): value is number => value !== null);
  return {sessions: entries.length, days: new Set(entries.map(entry => entry.date)).size,
    load: values.reduce((sum, value) => sum + value, 0), covered: values.length};
}

function bestGrade(entries: Entry[], discipline: string, from: string, to: string) {
  let best = {grade: "", rank: -Infinity};
  for (const entry of entries) {
    if (entry.properties.discipline !== discipline || entry.date < from || entry.date > to) continue;
    const grades = entry.kind === "climb_session"
      ? readGradeCounts(entry.properties.routesByGrade).filter(row => Number(row.count) > 0).map(row => row.grade)
      : (entry.kind === "climb_attempt" || entry.kind === "climb_route") && ["首攀", "完攀"].includes(entry.properties.result) ? [entry.properties.grade] : [];
    for (const grade of grades) {
      const rank = gradeRank(grade, discipline);
      if (rank !== null && rank > best.rank) best = {grade, rank};
    }
  }
  return best;
}

const recoveryFields = [
  {key: "sleepHours", label: "前一晚睡眠（小时）", max: 24},
  {key: "fatigue", label: "训练前疲劳（0–10）", max: 10},
  {key: "pain", label: "训练中疼痛（0–10）", max: 10},
];

export function TrainingAnalysis({entries}: {entries: Entry[]}) {
  const {t, preferences} = usePreferences();
  const today = zonedDate(preferences.timezone);
  const [days, setDays] = useState(28);
  const from = addDays(today, 1 - days);
  const priorFrom = addDays(from, -days);
  const sessions = entries.filter(entry => entry.kind === "climb_session" && entry.date);
  const current = sessions.filter(entry => entry.date >= from && entry.date <= today);
  const previous = sessions.filter(entry => entry.date >= priorFrom && entry.date < from);
  const now = summarize(current);
  const prior = summarize(previous);
  const comparable = now.sessions > 0 && prior.sessions > 0 && now.covered === now.sessions && prior.covered === prior.sessions;
  const ratio = comparable && prior.load > 0 ? (now.load - prior.load) / prior.load * 100 : null;
  const number = new Intl.NumberFormat(preferences.language, {maximumFractionDigits: 1});
  const groups = (key: string) => {
    const counts = new Map<string, number>();
    for (const entry of current) {
      const value = entry.properties[key];
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  };
  const recovery = recoveryFields.map(field => {
    const values = current.flatMap(entry => {
      const value = measure(entry, field.key, field.max);
      return value === null ? [] : [value];
    });
    return {...field, count: values.length, mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null};
  });
  const painSessions = current.filter(entry => (measure(entry, "pain", 10) ?? 0) > 0).length;
  const focus = groups("focus");
  const weakness = groups("weakness");
  const progress = ["抱石", "难度"].map(discipline => ({
    discipline, current: bestGrade(entries, discipline, from, today),
    previous: bestGrade(entries, discipline, priorFrom, addDays(from, -1)),
  }));
  const metrics = [
    {label: "训练次数", current: now.sessions, previous: prior.sessions},
    {label: "训练天数", current: now.days, previous: prior.days},
    {label: "主观训练负荷", current: now.load, previous: prior.load},
  ];
  return <section className="climbing-trends">
    <Space wrap><Segmented options={[14, 28, 56].map(value => ({value, label: value + " " + t("天")}))} value={days} onChange={setDays} />
      <span>{from} – {today}</span></Space>
    {!current.length ? <Empty description={t("本周期暂无训练日志")} /> : <div className="climbing-trends-grid">
      <Card title={t("训练量对比")}>
        <div className="metadata">{t("当前周期")} · {t("上一周期")}</div>
        {metrics.map(metric => <div key={metric.label} className="analysis-metric">
          <strong>{t(metric.label)}</strong>
          {[metric.current, metric.previous].map((value, i) => <div className="analysis-bar-row" key={i}>
            <span>{i === 0 ? t("当前周期") : t("上一周期")}</span>
            <span className="trend-bar-track"><span className={i ? "analysis-previous" : ""} style={{width: value / Math.max(1, metric.current, metric.previous) * 100 + "%"}} /></span>
            <span>{number.format(value)}{metric.label === "主观训练负荷" ? " AU" : ""}</span>
          </div>)}
        </div>)}
        <p>{t("有效负荷记录")} {now.covered}/{now.sessions} · {prior.covered}/{prior.sessions}</p>
      </Card>
      <Card title={t("训练重点分布")}>
        {focus.length ? <ul className="trend-bars">{focus.map(([label, count]) => <li className="trend-bar-row" key={label}>
          <span>{t(label)}</span><span className="trend-bar-track"><span style={{width: count / now.sessions * 100 + "%"}} /></span><strong>{count}</strong>
        </li>)}</ul> : <Empty description={t("暂无训练重点记录")} />}
        <p>{t("已填写")} {focus.reduce((sum, [, count]) => sum + count, 0)}/{now.sessions}</p>
      </Card>
      <Card title={t("恢复与身体反馈")}>
        {recovery.map(field => <div className="analysis-metric" key={field.key}>
          <strong>{t(field.label)}</strong>
          <div className="analysis-bar-row"><span className="trend-bar-track"><span style={{width: (field.mean ?? 0) / field.max * 100 + "%"}} /></span>
            <span>{field.mean === null ? t("缺数据") : number.format(field.mean)} · {field.count}/{now.sessions}</span></div>
        </div>)}
        <p>{t("有疼痛记录的训练")} {painSessions}</p>
      </Card>
      <Card title={t("分析与训练建议")}>
        <ul className="analysis-insights">
          <li>{ratio === null ? t("负荷对比需要两个周期均有完整时长和 RPE 记录。") : t("与上一等长周期相比，训练负荷变化") + " " + (ratio > 0 ? "+" : "") + number.format(ratio) + "%。"} {ratio !== null && ratio > 0 && t("结合疲劳和疼痛反馈判断是否需要调整训练量。")}</li>
          <li>{painSessions > 0 ? t("记录中有疼痛反馈，请优先评估原因和恢复情况，避免盲目增加强度。") : t("持续记录睡眠、疲劳和疼痛，以便观察恢复情况。")}</li>
          <li>{weakness.length ? t("最常记录的限制因素") + " · " + t(weakness[0][0]) + " (" + weakness[0][1] + ")" : t("补充主要限制因素，可按实际遇到的难点分析训练方向。")}</li>
          {progress.map(({discipline, current, previous}) => <li key={discipline}>{t(discipline)} · {t("最高完攀等级")}：{previous.grade || t("缺数据")} → {current.grade || t("缺数据")}。{current.grade && previous.grade && t(current.rank > previous.rank ? "本周期记录的最高等级提升。" : current.rank < previous.rank ? "本周期记录的最高等级降低，请结合线路和训练目的观察。" : "本周期记录的最高等级持平。")}</li>)}
          <li>{weakness[0]?.[0] === "指力" || weakness[0]?.[0] === "力量耐力" ? t("可考虑记录标准化指力或前臂耐力测试，评估专项训练变化。") : t("观察最高完攀等级和同类线路表现，结合训练重点判断进步。")}</li>
        </ul>
        <p>{t("建议基于记录与统计规则，负荷变化没有统一的安全阈值。")}</p>
        <a href="https://pubmed.ncbi.nlm.nih.gov/36636194/" target="_blank" rel="noreferrer">{t("攀岩专项训练研究")}</a>
      </Card>
    </div>}
  </section>;
}
