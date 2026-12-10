import { Calendar, Card, Popover } from "antd";
import { type ReactNode, useState } from "react";
import { gradedSendTotal, type Entry } from "./activity";
import { FormattedText } from "./formatted-text";
import { usePreferences } from "./preferences";

type RenderCards = (entries: Entry[], collection: string) => ReactNode;

function byDate(entries: Entry[]) {
  const days = new Map<string, Entry[]>();
  for (const entry of entries) {
    const day = days.get(entry.date) ?? [];
    day.push(entry);
    days.set(entry.date, day);
  }
  return days;
}

export function ClimbCalendar({sessions, today, render}: {sessions: Entry[]; today: string; render: RenderCards}) {
  const {t} = usePreferences();
  const [selected, setSelected] = useState(today);
  const days = byDate(sessions);
  return <>
    <Calendar fullscreen={false} mode="month" className="climb-calendar"
      onSelect={(date, info) => { if (info.source === "date") setSelected(date.format("YYYY-MM-DD")); }}
      cellRender={(date, info) => {
        if (info.type !== "date") return null;
        const key = date.format("YYYY-MM-DD");
        const records = days.get(key);
        if (!records?.length) return null;
        return <Popover trigger={["hover", "focus"]} title={key} content={<div className="climb-calendar-preview">
          {records.map(entry => {
            const sent = gradedSendTotal(entry) ?? entry.properties.routesSent;
            return <Card key={entry.id} size="small" title={entry.title}>
              <div className="metadata">{[entry.properties.venue, t(entry.properties.discipline || ""),
                entry.properties.minutes && entry.properties.minutes + " " + t("分钟"),
                sent !== undefined && sent !== "" && t("完攀总数") + " " + sent].filter(Boolean).join(" · ")}</div>
              {entry.body && <div className="record-body climb-preview-body"><FormattedText value={entry.body} /></div>}
            </Card>;
          })}
        </div>}>
          <button type="button" className="climb-calendar-marker" aria-label={key + " · " + t("查看训练日志") + " (" + records.length + ")"}
            onClick={event => { event.stopPropagation(); setSelected(key); }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 20h18l-4-7-2 3-4-8zM8 14l3 2 2-2" /><path d="M16 4v4m-2-2h4" />
            </svg>
          </button>
        </Popover>;
      }} />
    <section className="climb-calendar-day" aria-label={selected}>
      <h3><time dateTime={selected}>{selected}</time></h3>
      {render(days.get(selected) ?? [], "training-calendar")}
    </section>
    {!!days.get("")?.length && <details className="climb-folder">
      <summary>{t("未填写日期")}</summary>
      {render(days.get("") ?? [], "training-calendar-undated")}
    </details>}
  </>;
}

export function ClimbFolders({entries, render}: {entries: Entry[]; render: RenderCards}) {
  const {t} = usePreferences();
  const sessions = entries.filter(entry => entry.kind === "climb_session" && entry.id);
  const ids = new Set(sessions.map(session => session.id));
  const days = byDate(sessions);
  const routes = entries.filter(entry => entry.kind === "climb_route");
  const attempts = entries.filter(entry => entry.kind === "climb_attempt");
  const folders = new Map<string, {routes: Set<Entry>; attempts: Entry[]}>();
  const routesById = new Map(routes.map(route => [route.id, route]));
  const linkedRoutes = new Set<Entry>();
  const folder = (id: string) => {
    const existing = folders.get(id);
    if (existing) return existing;
    const created = {routes: new Set<Entry>(), attempts: [] as Entry[]};
    folders.set(id, created);
    return created;
  };
  function sessionFor(entry: Entry) {
    const explicit = entry.properties.session;
    if (explicit) return ids.has(explicit) ? explicit : undefined;
    const matches = entry.date ? days.get(entry.date) : undefined;
    return matches?.length === 1 ? matches[0].id : undefined;
  }
  for (const attempt of attempts) {
    const session = sessionFor(attempt);
    const group = folder(session ?? "");
    group.attempts.push(attempt);
    const route = routesById.get(attempt.properties.route);
    if (route) {
      group.routes.add(route);
      linkedRoutes.add(route);
    }
  }
  for (const route of routes) {
    const session = sessionFor(route);
    if (!linkedRoutes.has(route)) folder(session ?? "").routes.add(route);
  }
  const ordered = [...sessions].sort((a, b) => b.date.localeCompare(a.date));
  const cards = [...ordered, null].flatMap(session => {
    const key = session?.id ?? "";
    const group = folders.get(key);
    if (!group) return [];
    return [<details className="climb-folder" key={key}>
      <summary>
        <svg className="climb-folder-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M3 6h7l2 3h9v11H3z" /></svg>
        <strong>{session?.title ?? t("未关联训练场次")}</strong>
        <span className="metadata">{[session?.date, session?.properties.venue].filter(Boolean).join(" · ")}</span>
        <span className="metadata">{t("线路尝试")} {group.attempts.length}{group.routes.size > 0 && " · " + t("历史线路") + " " + group.routes.size}</span>
      </summary>
      {group.attempts.length > 0 && <section><h3>{t("线路尝试")}</h3>{render(group.attempts, JSON.stringify(["attempts", key]))}</section>}
      {group.routes.size > 0 && <details className="climb-folder climb-history">
        <summary>{t("历史线路")} ({group.routes.size})</summary>
        <section>{render([...group.routes], JSON.stringify(["routes", key]))}</section>
      </details>}
    </details>];
  });
  return cards.length ? <div className="climb-folders">{cards}</div> : <>{render([], "training-folders")}</>;
}
