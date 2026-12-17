import { Button, Card, Empty, InputNumber, Space } from "antd";
import { useState } from "react";
import type { Entry } from "./activity";
import { usePreferences } from "./preferences";
import { addDays } from "./timezone";
import { ConfirmDelete } from "./confirm-delete";
import { FormattedText } from "./formatted-text";

export function YearOverview({today, entries, edit, remove}: {
  today: string; entries: Entry[]; edit: (entry: Entry) => void; remove: (entry: Entry) => Promise<void>;
}) {
  const {t, preferences} = usePreferences();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [range, setRange] = useState(false);
  const [anchor, setAnchor] = useState("");
  const first = year + "-01-01";
  const last = year + "-12-31";
  const plans = entries.filter(entry => entry.kind === "year_plan" && entry.date <= last &&
    (entry.properties.until || entry.date) >= first).sort((a, b) => a.date.localeCompare(b.date));
  const monthLabel = new Intl.DateTimeFormat(preferences.language, {month: "long", timeZone: "UTC"});
  const listedPlans = plans.filter(plan => plan.properties.planType !== "法定假期");
  const dayLabel = new Intl.DateTimeFormat(preferences.language, {weekday: "short", timeZone: "UTC"});
  function select(day: string) {
    if (range && !anchor) { setAnchor(day); return; }
    if (!range) {
      const existing = plans.find(plan => plan.date === day && (plan.properties.until || day) === day)
        ?? plans.find(plan => plan.properties.planType === "法定假期" && plan.date <= day && day <= (plan.properties.until || plan.date));
      if (existing) { edit(existing); return; }
    }
    const [from, to] = range ? [anchor, day].sort() : [day, day];
    setAnchor("");
    setRange(false);
    edit({kind: "year_plan", title: "", body: "", version: 0, date: from,
      properties: {until: to, planType: range ? "休假方案" : "日期明细", highlight: range ? "#b9e4cf" : "#ded1fa"}});
  }
  return <>
    <Space wrap className="year-controls">
      <label>{t("年份")} <InputNumber min={1900} max={9998} precision={0} value={year} onChange={value => {
        if (value && value >= 1900 && value <= 9998) setYear(value);
      }} /></label>
      <Button type={range ? "primary" : "default"} aria-pressed={range} onClick={() => {setRange(!range); setAnchor("");}}>{t("选择连续日期")}</Button>
      {range && <span>{anchor ? anchor + " · " + t("选择结束日期") : t("选择开始日期")}</span>}
    </Space>
    <div className="year-months">
      {Array.from({length: 12}, (_, month) => {
        const start = new Date(Date.UTC(year, month, 1));
        const offset = (start.getUTCDay() + 6) % 7;
        const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
        const base = start.toISOString().slice(0, 10);
        return <Card key={month} size="small" title={monthLabel.format(start)}>
          <div className="year-days">
            {Array.from({length: 7}, (_, i) => <span key={i}>{dayLabel.format(new Date(Date.UTC(2024, 0, i + 1)))}</span>)}
            {Array.from({length: offset}, (_, i) => <span key={"blank" + i} />)}
            {Array.from({length: count}, (_, i) => {
              const day = addDays(base, i);
              const matches = plans.filter(plan => plan.date <= day && day <= (plan.properties.until || plan.date));
              const colors = matches.map(plan => /^#[\da-f]{6}$/i.test(plan.properties.highlight) ? plan.properties.highlight : "#ded1fa");
              const background = colors.length > 1 ? "linear-gradient(135deg," +
                colors.map((color, n) => color + " " + (n * 100 / colors.length) + "% " + ((n + 1) * 100 / colors.length) + "%").join(",") + ")" : colors[0];
              return <button type="button" style={{background, color: background ? "#151515" : undefined}}
                className={day === anchor || day === today ? "year-marked-day" : undefined} key={day}
                title={matches.map(plan => plan.title).join(" · ")} aria-label={[day, ...matches.map(plan => plan.title)].join(" · ")}
                onClick={() => select(day)}>{i + 1}</button>;
            })}
          </div>
        </Card>;
      })}
    </div>
    <Card size="small" title={t("休假方案与日期明细")}>
      {listedPlans.length ? <div className="year-plans">{listedPlans.map(plan => <Card size="small" className="year-plan" key={plan.id}>
        <div><strong>{plan.title}</strong> <span>{t(plan.properties.planType || "日期明细")}</span>
          <div>{plan.date}{plan.properties.until && plan.properties.until !== plan.date && " – " + plan.properties.until}</div>
          {plan.body && <p className="record-body"><FormattedText value={plan.body} /></p>}
        </div>
        <Space wrap><Button size="small" onClick={() => edit(plan)}>{t("编辑")}</Button>
          <ConfirmDelete title="移到回收站？" description={plan.title} onConfirm={() => remove(plan)}><Button size="small" danger>{t("删除")}</Button></ConfirmDelete>
        </Space>
      </Card>)}</div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无记录")} />}
    </Card>
  </>;
}
