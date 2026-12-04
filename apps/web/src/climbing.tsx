import { Button, Card, Empty, Segmented, Space, Tag } from "antd";
import { useState } from "react";
import { climbingGradeRates, climbingSummary, climbingWeeks, type Entry } from "./activity";
import { usePreferences } from "./preferences";
import { calendarDate, zonedDate } from "./timezone";

type Metric = "sessions" | "minutes" | "load";
const metrics = {sessions: "训练次数", minutes: "训练时长", load: "主观训练负荷"};

export function ClimbingTrends({entries, onOpen}: {entries: Entry[]; onOpen: (entry: Entry) => void}) {
  const {preferences, t} = usePreferences();
  const [discipline, setDiscipline] = useState<"抱石" | "难度">("抱石");
  const [windowSize, setWindowSize] = useState(8);
  const [metric, setMetric] = useState<Metric>("minutes");
  const today = zonedDate(preferences.timezone);
  const weeks = climbingWeeks(entries, discipline, windowSize, today, calendarDate(today));
  const {projects} = climbingSummary(entries, discipline, weeks[0].from, today);
  const grades = climbingGradeRates(entries, discipline, weeks[0].from, today);
  const days = weeks.flatMap(week => week.daily).sort((left, right) => right.date.localeCompare(left.date));
  const totalSessions = weeks.reduce((sum, week) => sum + week.sessions, 0);
  const totalLoaded = weeks.reduce((sum, week) => sum + week.loadCount, 0);
  const counts = weeks.reduce((sum, week) => ({
    sent: sum.sent + week.totalSent,
    covered: sum.covered + week.countedSessions,
    ratedSent: sum.ratedSent + week.ratedSent,
    tried: sum.tried + week.ratedTried,
  }), {sent: 0, covered: 0, ratedSent: 0, tried: 0});
  const maximum = Math.max(1, ...weeks.map(week => week[metric]));
  const observedRanks = [...new Map(weeks.flatMap(week => week.bestGrade ? [[week.bestRank, week.bestGrade] as const] : [])).entries()]
    .sort(([left], [right]) => right - left);
  const number = new Intl.NumberFormat(preferences.language, {maximumFractionDigits: 1});
  const dateLabel = (date: string) => new Intl.DateTimeFormat(preferences.language, {month: "short", day: "numeric"}).format(calendarDate(date));
  const unit = metric === "load" ? "AU" : t(metric === "minutes" ? "分钟" : "次");
  const ratio = new Intl.NumberFormat(preferences.language, {style: "percent", maximumFractionDigits: 0});

  return <section className="climbing-trends" aria-label={t("攀岩趋势")}>
    <div className="climbing-trends-heading">
      <h2>{t("攀岩趋势")}</h2>
      <Space wrap>
        <Segmented aria-label={t("项目")} options={[{value: "抱石", label: t("抱石")}, {value: "难度", label: t("难度")}]} value={discipline} onChange={setDiscipline} />
        <Segmented aria-label={t("统计周期")} options={[4, 8, 12].map(value => ({value, label: value + " " + t("周")}))} value={windowSize} onChange={setWindowSize} />
      </Space>
    </div>
    <div className="metadata climbing-coverage">
      <span>{weeks[0].from} {t("至")} {today}</span>
      <Tag>{discipline === "抱石" ? "V Scale" : "YDS"}</Tag>
      {weeks.at(-1)?.partial && <Tag>{t("本周尚未结束")}</Tag>}
    </div>
    <div className="climbing-trends-grid">
    <Card title={t("每周训练趋势")} className="climbing-chart-card">
      <Segmented aria-label={t("训练指标")} options={(Object.keys(metrics) as Metric[]).map(value => ({value, label: t(metrics[value])}))}
        value={metric} onChange={setMetric} />
      {!totalSessions ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("本周期暂无训练日志")} /> :
        <ul className="trend-bars" aria-label={t(metrics[metric])}>
          {weeks.map(week => {
            const missing = metric === "load" ? week.sessions > 0 && !week.loadCount : metric === "minutes" ? week.sessions > 0 && !week.durationCount : false;
            const complete = metric === "load" ? week.loadCount : week.durationCount;
            const partial = metric !== "sessions" && complete > 0 && complete < week.sessions;
            return <li key={week.from} className="trend-bar-row">
              <span>{dateLabel(week.from)}</span>
              <span className="trend-bar-track" aria-hidden="true"><span className={partial ? "partial" : undefined} style={{width: (missing ? 0 : week[metric] / maximum * 100) + "%"}} /></span>
              <strong>{missing ? t("缺数据") : number.format(week[metric]) + " " + unit}
                {(missing || partial) && <small> ({complete}/{week.sessions})</small>}
              </strong>
            </li>;
          })}
        </ul>}
      <p className="chart-note">{t("有效负荷记录")} {totalLoaded}/{totalSessions}</p>
    </Card>
    <Card title={t("每周最高完攀等级")} className="climbing-chart-card">
      {observedRanks.length ? <div className="grade-chart-scroll">
        <table className="grade-chart">
          <thead><tr><th scope="col">{t("等级")}</th>{weeks.map(week => <th scope="col" key={week.from}>{dateLabel(week.from)}</th>)}</tr></thead>
          <tbody>{observedRanks.map(([rank, grade]) => <tr key={rank}>
            <th scope="row">{grade}</th>
            {weeks.map(week => <td key={week.from}>{week.bestRank === rank &&
              <span className="grade-point" role="img" aria-label={grade} title={grade} />}</td>)}
          </tr>)}</tbody>
        </table>
        <p className="chart-note">{t("仅标出有完攀记录的周；等级按顺序排列，间隔不代表等量提升。")}</p>
      </div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无完攀记录")} />}
    </Card>
    <Card title={t("各等级完攀率")} className="climbing-chart-card">
      {grades.length ? <ul className="trend-bars" aria-label={t("各等级完攀率")}>{grades.map(grade => <li key={grade.grade} className="trend-bar-row">
        <span>{grade.grade}</span>
        <span className="trend-bar-track" aria-hidden="true"><span style={{width: grade.sent / grade.logged * 100 + "%"}} /></span>
        <strong>{ratio.format(grade.sent / grade.logged)} <small>({grade.sent}/{grade.logged})</small></strong>
      </li>)}</ul> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无线路尝试")} />}
      <p className="chart-note">{t("按同日同等级合并：完攀数加未完成线路数得到分母。未分等级的完攀总数仅参与按日统计。")}</p>
    </Card>
    <Card title={t("每日完攀率")} className="climbing-chart-card">
      {counts.covered || counts.tried ? <>
        <div className="metadata">
          <span>{t("完攀线路数")} <strong>{number.format(counts.sent)}</strong></span>
          {totalSessions > 0 && <span>{t("记录覆盖")} {counts.covered}/{totalSessions}</span>}
          {counts.tried > 0 && <span>{t("完攀率")} <strong>{ratio.format(counts.ratedSent / counts.tried)}</strong> ({counts.ratedSent}/{counts.tried})</span>}
        </div>
        {counts.tried > 0 ? <ul className="trend-bars daily-send-bars" aria-label={t("每日完攀率")}>
          {days.map(day => <li key={day.date} className="trend-bar-row">
            <time dateTime={day.date}>{dateLabel(day.date)}</time>
            <span className="trend-bar-track" aria-hidden="true"><span style={{width: (day.sent / day.tried * 100) + "%"}} /></span>
            <strong>{ratio.format(day.sent / day.tried)} <small>({day.sent}/{day.tried})</small></strong>
          </li>)}
        </ul> : <p className="chart-note">{t("补填尝试线路数即可计算完攀率")}</p>}
      </> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无训练日志完攀数量")} />}
      <p className="chart-note">{t("同日同项目合并统计。已填尝试总数的训练优先用总数；其余用完攀数加未完成线路估算。")}</p>
    </Card>
    <Card title={t("待攻克线路")}>
      {projects.length ? projects.map(line => <div className="entry" key={line.key}>
        <span>{line.route ? <Button type="link" onClick={() => onOpen(line.route!)}>{line.title}</Button> : line.title} · {line.grade}</span>
        <strong>{line.tries} {t("次尝试")}</strong>
      </div>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("近期没有未完攀的线路")} />}
    </Card>
    </div>
    <details className="climbing-methods">
      <summary>{t("计算方法与参考研究")}</summary>
      <p>{t("单次主观训练负荷 = 全程分钟数 × 整体主观强度（0–10），按周求和。缺少任一项的训练不计入负荷；斜纹表示该周只覆盖部分训练。该指标用于观察个人趋势。")}</p>
      <p>{t("完攀与首攀都计为成功。同一品级内已关联的同一条线路只计一次，未关联线路的尝试分别计数。抱石和难度分开统计。")}</p>
      <ul>
        <li><a href="https://pubmed.ncbi.nlm.nih.gov/11708692/" target="_blank" rel="noreferrer">Foster et al. (2001) · Session RPE</a></li>
        <li><a href="https://doi.org/10.1080/19346182.2015.1107081" target="_blank" rel="noreferrer">Draper et al. (2016) · IRCRA grading statement</a></li>
      </ul>
    </details>
  </section>;
}
