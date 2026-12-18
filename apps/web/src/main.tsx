import { Alert, Button, Calendar, Card, Empty, Form, Input, Modal, Progress, Select, Space, Spin, Tabs, Tag, message } from "antd";
import { ConfirmDelete } from "./confirm-delete";
import { ReviewSections, reviewSections } from "./planning-review";
import { YearOverview } from "./year-overview";
import { FormattedInput, FormattedInputGroup, FormattedText, plainText } from "./formatted-text";
import { SortableCards } from "./sortable-cards";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { catalog, groups } from "./catalog";
import { Reports } from "./reports";
import { ClimbingTrends } from "./climbing";
import { TrainingAnalysis } from "./training-analysis";
import { ClimbCalendar, ClimbFolders } from "./climb-records";
import { attachmentAccept, ClimbMedia, supportsClimbMedia, uploadRecordAttachment } from "./climb-media";
import { VocabularyTable } from "./vocabulary";
import { ReviewTableBody, ReviewTableInput, reviewBodyText, vocabularyBody } from "./review-table";
import { GradeCountsField, GradeCountTags } from "./grade-counts";
import { PeopleSearch, ProfileEditor, PublicSpace, type ImageSlot, type ProfileImages } from "./people";
import { gradedSendTotal, weekRange, type Entry } from "./activity";
import { defaultPreferences, PreferencesProvider, RegionalSettings, ThemePicker, usePreferences, type Preferences } from "./preferences";
import { addDays, calendarDate, wallTime, wallToInstant, zonedDate } from "./timezone";
import "./style.css";

const api = "/api/v1";
const learningCategoryKinds = new Set(["resource", "note", "card"]);
const isVocabulary = (entry: Entry) => entry.kind === "card" && entry.properties.cardType === "单词卡";
const usesVocabularyTemplate = (entry: Entry) => isVocabulary(entry) && entry.properties.cardTemplate === "vocabulary";
const vocabularyExportURL = (id: string) => api + "/records/" + encodeURIComponent(id) + "/vocabulary.docx";
const linkedKinds: Record<string, string> = {
  "goal.parent": "goal", "task.goal": "goal", "skill.parent": "skill",
  "note.project": "project", "study.project": "project", "look.makeup": "makeup_look",
  "wear.look": "look", "beauty_use.product": "beauty_product",
  "look.items": "garment", "makeup_look.items": "beauty_product",
  "task.source": "inspiration", "event.goal": "goal", "event.task": "task",
  "climb_session.goal": "goal", "climb_session.event": "event", "climb_session.task": "task",
  "climb_route.session": "climb_session", "climb_attempt.route": "climb_route", "climb_attempt.session": "climb_session",
  "study.goal": "goal", "study.event": "event", "study.task": "task",
  "journal.goal": "goal", "journal.session": "climb_session", "journal.study": "study",
  "journal.inspirations": "inspiration", "inspiration.journals": "journal",
};

async function request<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(api + path, {
    method,
    headers: data === undefined ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message ?? "操作失败，请重试");
  }
  return response.status === 204 ? undefined as T : response.json();
}

function occursOn(entry: Entry, day: string, timezone: string) {
  const { start, end, allDay, repeat } = entry.properties;
  const startDay = allDay === "是" ? start : zonedDate(timezone, new Date(start));
  const endDay = allDay === "是" ? end : zonedDate(timezone, new Date(new Date(end).getTime() - 1));
  if (day < startDay) return false;
  if (allDay === "是" ? day < endDay : day <= endDay) return true;
  const elapsedDays = (Date.parse(day) - Date.parse(startDay)) / 86_400_000;
  switch (repeat) {
    case "每日": return true;
    case "每周": return elapsedDays % 7 === 0;
    case "每月": return day.slice(-2) === startDay.slice(-2);
    default: return false;
  }
}

type DateFilter = {preset: "3" | "7" | "month" | "custom"; from?: string; to?: string};

function filterDates(filter: DateFilter, today: string) {
  if (filter.preset === "custom") return [filter.from ?? "", filter.to ?? ""] as const;
  if (filter.preset !== "month") return [addDays(today, 1 - Number(filter.preset)), today] as const;
  const anchor = new Date(today + "T00:00:00Z");
  const day = anchor.getUTCDate();
  anchor.setUTCDate(1);
  anchor.setUTCMonth(anchor.getUTCMonth() - 1);
  const lastDay = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)).getUTCDate();
  anchor.setUTCDate(Math.min(day, lastDay));
  return [anchor.toISOString().slice(0, 10), today] as const;
}

function eventInRange(entry: Entry, from: string, to: string, timezone: string) {
  const {allDay, start, repeat} = entry.properties;
  const startDay = allDay === "是" ? start : zonedDate(timezone, new Date(start));
  if (!startDay || !from || from > to || startDay > to) return "";
  const first = from > startDay ? from : startDay;
  if (occursOn(entry, first, timezone)) return first;
  if (repeat === "每周") {
    const elapsed = (Date.parse(first) - Date.parse(startDay)) / 86_400_000;
    const next = addDays(first, (7 - elapsed % 7) % 7);
    return next <= to ? next : "";
  }
  if (repeat === "每月") {
    const month = new Date(first.slice(0, 7) + "-01T00:00:00Z");
    const day = startDay.slice(-2);
    while (month.toISOString().slice(0, 10) <= to) {
      const prefix = month.toISOString().slice(0, 7);
      const next = prefix + "-" + day;
      if (next >= first && next <= to && new Date(next + "T00:00:00Z").getUTCDate() === Number(day)) return next;
      month.setUTCMonth(month.getUTCMonth() + 1);
    }
  }
  return "";
}

function App() {
  const {preferences, apply, t} = usePreferences();
  const {timezone, language} = preferences;
  const [user, setUser] = useState<string | null | undefined>();
  const [googleCalendar, setGoogleCalendar] = useState<{enabled: boolean; connected: boolean}>();
  const [googlePending, setGooglePending] = useState<string>();
  const [profileImages, setProfileImages] = useState<Partial<Record<ImageSlot, string>>>({});
  const [attachmentsEnabled, setAttachmentsEnabled] = useState(false);
  const [signup, setSignup] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [page, setPage] = useState("today");
  const [kind, setKind] = useState("goal");
  const [search, setSearch] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [trash, setTrash] = useState<Entry[]>([]);
  const [editing, setEditing] = useState<Entry>();
  const [pendingNoteFiles, setPendingNoteFiles] = useState<File[]>([]);
  const [detailId, setDetailId] = useState<string>();
  const [scheduling, setScheduling] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feed, setFeed] = useState("");
  const [includeTitles, setIncludeTitles] = useState(false);
  const [planningDates, setPlanningDates] = useState<Record<"event" | "task", DateFilter>>({event: {preset: "3"}, task: {preset: "3"}});
  const [goalPeriods, setGoalPeriods] = useState<string[]>([]);
  const [timerStarted, setTimerStarted] = useState<number>();
  const [timerNow, setTimerNow] = useState(Date.now);
  const [notice, holder] = message.useMessage();
  const [form] = Form.useForm<Entry>();

  useEffect(() => {
    let active = true;
    request<{attachments: boolean}>("/capabilities").then(config => {
      if (active) setAttachmentsEnabled(config.attachments);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(api + "/auth/me", { signal: controller.signal })
      .then(async response => setUser(response.ok ? (await response.json()).id : null))
      .catch(err => { if (err.name !== "AbortError") setUser(null); });
    return () => controller.abort();
  }, []);

  async function refresh() {
    const [active, deleted] = await Promise.all([request<Entry[]>("/records"), request<Entry[]>("/records?trash=true")]);
    setEntries(active);
    setTrash(deleted);
    setError("");
  }
  useEffect(() => {
    if (user) void refresh().catch(err => setError(err.message));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    request<Preferences | null>("/preferences").then(value => {
      if (active && value) apply(value);
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [apply, user]);

  async function savePreferences(value: Preferences) {
    const saved = await request<Preferences>("/preferences", "PUT", value);
    apply(saved);
  }

  useEffect(() => {
    if (!user) return;
    let active = true;
    request<ProfileImages>("/profile/images").then(images => {
      if (active) setProfileImages({
        avatar: images.avatar ? api + "/profile/images/avatar" : undefined,
        cover: images.cover ? api + "/profile/images/cover" : undefined,
      });
    }).catch(() => {});
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (timerStarted === undefined) return;
    const ticker = window.setInterval(() => setTimerNow(Date.now()), 1000);
    return () => window.clearInterval(ticker);
  }, [timerStarted]);

  async function signIn(values: {email: string; password: string}) {
    setAuthBusy(true);
    try {
      if (signup) await request("/auth/register", "POST", values);
      const account = await request<{id: string}>("/auth/login", "POST", values);
      setUser(account.id);
      setError("");
    } catch (err) { setError((err as Error).message); }
    finally { setAuthBusy(false); }
  }

  async function action(operation: () => Promise<unknown>) {
    try { await operation(); } catch (err) { notice.error((err as Error).message); }
  }

  useEffect(() => {
    setGoogleCalendar(undefined);
    if (!user) return;
    let active = true;
    const url = new URL(location.href);
    const outcome = url.searchParams.get("google-calendar");
    if (outcome) {
      setPage("settings");
      url.searchParams.delete("google-calendar");
      history.replaceState(history.state, "", url);
      if (outcome === "connected") notice.success(t("Google 日历已绑定"));
      else notice.error(t("Google 日历授权失败"));
    }
    request<{enabled: boolean; connected: boolean}>("/google-calendar").then(value => {
      if (active) setGoogleCalendar(value);
    }).catch(() => {
      if (active) setGoogleCalendar({enabled: false, connected: false});
    });
    return () => {active = false;};
  }, [user]);

  async function importGoogleEvent(id: string) {
    setGooglePending(id);
    await action(async () => {
      const result = await request<{alreadyImported: boolean}>("/records/" + encodeURIComponent(id) + "/google-calendar", "POST");
      notice.success(t(result.alreadyImported ? "此日程已导入 Google 日历" : "已导入 Google 日历"));
    });
    setGooglePending(undefined);
  }

  async function upload(entry: Entry, files: File[]) {
    const failures: string[] = [];
    for (const file of files) {
      try {
        if (file.size > 20 * 1024 * 1024) throw new Error("附件不能超过 20 MB");
        const data = new FormData();
        data.append("file", file);
        const response = await fetch(api + "/records/" + entry.id + "/attachments", {method: "POST", body: data});
        if (!response.ok) throw new Error((await response.json().catch(() => null))?.message ?? "上传失败");
      } catch (err) {
        failures.push(file.name + " · " + t((err as Error).message));
      }
    }
    await refresh();
    if (failures.length) throw new Error(failures.join("\n"));
  }

  async function updateProperty(entry: Entry, key: string, value: string) {
    await request("/records/" + entry.id, "PUT", {...entry, properties: {...entry.properties, [key]: value}});
    await refresh();
  }

  function openEditor(type: string, existing?: Entry) {
    const entry = existing ? structuredClone(existing) : {kind: type, title: "", body: "", date: zonedDate(timezone), properties: {}, version: 0};
    if (type === "review" && !existing) entry.properties.period = "周";
    if (type === "event") {
      const selected = planningDates.event;
      const date = existing?.date || (selected.preset === "custom" && selected.from === selected.to ? selected.from : "") || zonedDate(timezone);
      entry.date = date;
      if (!existing) entry.properties = { allDay: "否", start: date + "T09:00", end: date + "T10:00", shared: "否" };
      else if (entry.properties.allDay !== "是") {
        for (const key of ["start", "end"]) {
          const value = new Date(entry.properties[key]);
          if (!Number.isNaN(value.getTime())) entry.properties[key] = wallTime(value, timezone);
        }
      }
    }
    form.resetFields();
    form.setFieldsValue(entry);
    setPendingNoteFiles([]);
    setEditing(entry);
  }

  async function save(values: Entry) {
    if (!editing || saving) return;
    setSaving(true);
    try {
      const entry = {...editing, ...values, properties: {...editing.properties, ...values.properties}};
      if (entry.kind === "year_plan") {
        if (!entry.date || (entry.properties.until && entry.properties.until < entry.date)) throw new Error(t("请检查日期范围"));
        entry.properties.until ||= entry.date;
        entry.properties.highlight ||= "#ded1fa";
      }
      if (isVocabulary(entry)) entry.body = vocabularyBody(entry.body);
      if (entry.kind === "task" || entry.kind === "goal") {
        if (entry.properties.status === "已完成") entry.properties.completedOn ||= zonedDate(timezone);
        else delete entry.properties.completedOn;
      }
      if (entry.kind === "review" && entry.properties.period === "周" && entry.date) {
        entry.date = weekRange(0, calendarDate(entry.date))[0];
      }
      if (entry.kind === "event") {
        if (entry.properties.allDay === "是") {
          entry.properties.start = entry.properties.start.slice(0, 10);
          entry.properties.end = entry.properties.end.slice(0, 10);
        }
        entry.date = entry.properties.start.slice(0, 10);
        if (entry.properties.allDay !== "是") {
          const previous = entries.find(item => item.id === entry.id);
          for (const key of ["start", "end"]) {
            const wall = entry.properties[key];
            const old = previous?.properties[key];
            const instant = old && previous?.properties.allDay !== "是" && wallTime(new Date(old), timezone) === wall
              ? old : wallToInstant(wall, timezone);
            if (!instant) throw new Error(t("该时区下的日期或时间无效"));
            entry.properties[key] = instant;
          }
        }
      }
      const saved = await request<Entry>(editing.id ? "/records/" + editing.id : "/records", editing.id ? "PUT" : "POST", entry);
      if (entry.kind === "note" && saved.id && pendingNoteFiles.length) {
        setEditing(saved);
        const failedFiles: File[] = [];
        const failures: string[] = [];
        for (const file of pendingNoteFiles) {
          try {
            await uploadRecordAttachment(saved.id, file);
          } catch (error) {
            failedFiles.push(file);
            failures.push(file.name + " · " + t((error as Error).message));
          }
        }
        setPendingNoteFiles(failedFiles);
        if (failures.length) {
          await refresh().catch(() => {});
          throw new Error(failures.join("\n"));
        }
      }
      setEditing(undefined);
      await refresh();
    } catch (err) { notice.error(t((err as Error).message)); }
    finally { setSaving(false); }
  }

  if (user === undefined) return <div className="center"><Spin size="large" /></div>;
  if (!user) return <main className="login-frame">
    {holder}
    <section className="login-intro"><div className="brand-mark">✦</div><h1>{t("个人空间")}</h1><p>{t("安排日程，记录成长，也留一点地方给灵感。")}</p></section>
    <Card className="login-card" title={t(signup ? "创建账户" : "登录")}>
      {error && <Alert type="error" message={t(error)} showIcon />}
      <Form layout="vertical" requiredMark={false} onFinish={signIn}>
        <Form.Item name="email" label={t("邮箱")} rules={[{required: true, type: "email"}]}><Input autoComplete="email" /></Form.Item>
        <Form.Item name="password" label={t("密码")} rules={[{required: true, min: 12, message: "至少输入 12 个字符"}]}><Input.Password autoComplete={signup ? "new-password" : "current-password"} /></Form.Item>
        <Button type="primary" htmlType="submit" block loading={authBusy}>{t(signup ? "注册并登录" : "登录")}</Button>
      </Form>
      <Button type="link" onClick={() => {setSignup(!signup); setError("");}}>{t(signup ? "已有账户？登录" : "新用户？注册")}</Button>
    </Card>
  </main>;

  const today = zonedDate(timezone);
  const group = groups.find(group => group.id === page) ?? groups[0];
  const matches = entries.filter(entry => [entry.title, entry.kind === "card" ? reviewBodyText(entry.body) : entry.body,
    ...Object.values(entry.properties)].some(value => plainText(value).toLowerCase().includes(search.trim().toLowerCase())));
  const todayEntries = entries.filter(entry => entry.date === today);
  const taskEntries = entries.filter(entry => entry.kind === "task" ? entry.date === today : entry.kind === "event" && occursOn(entry, today, timezone));
  const todayTasks = taskEntries.filter(entry => entry.kind === "task").sort((a, b) =>
    Number(a.properties.status === "已完成") - Number(b.properties.status === "已完成") ||
    ["紧急", "重要", "一般", undefined].indexOf(a.properties.priority || undefined) - ["紧急", "重要", "一般", undefined].indexOf(b.properties.priority || undefined));
  const todayEvents = taskEntries.filter(entry => entry.kind === "event").sort((a, b) =>
    Number(b.properties.allDay === "是") - Number(a.properties.allDay === "是") ||
    new Date(a.properties.start).getTime() - new Date(b.properties.start).getTime());
  const dueCards = entries.filter(entry => entry.kind === "card" && entry.properties.due && entry.properties.due <= today);
  const overdueTasks = entries.filter(entry => entry.kind === "task" && entry.date && entry.date < today && entry.properties.status !== "已完成");
  const weekEntries = entries.filter(entry => entry.date >= addDays(today, -6) && entry.date <= today);
  const stats = [
    {label: t("今日任务"), value: todayEntries.filter(entry => entry.kind === "task").length, note: t("项")},
    {label: t("近 7 天攀岩"), value: weekEntries.filter(entry => entry.kind === "climb_session").length, note: t("次")},
    {label: t("近 7 天学习"), value: weekEntries.filter(entry => entry.kind === "study").reduce((sum, entry) => sum + (Number(entry.properties.minutes) || 0), 0), note: t("分钟")},
  ];
  const wardrobeTabs = kind.startsWith("beauty") || kind === "makeup_look" ? group.kinds.slice(3) : group.kinds.slice(0, 3);
  const entriesById = new Map(entries.map(entry => [entry.id, entry]));
  const scheduledByTask = new Map(entries.filter(entry => entry.kind === "event" && entry.properties.task).map(entry => [entry.properties.task, entry]));
  const detail = entriesById.get(detailId);
  const isLinked = (entry: Entry, target: Entry) => Object.entries(entry.properties).some(([key, value]) =>
    linkedKinds[entry.kind + "." + key] === target.kind && Boolean(target.id && value.split(",").includes(target.id)));
  const direct = detail ? entries.filter(entry => isLinked(entry, detail) || isLinked(detail, entry)) : [];
  const contributors = detail?.kind === "goal" ? goalContributors(detail).filter(entry => !direct.includes(entry)) : [];

  function goalContributors(goal: Entry) {
    const targets = [goal];
    const visited = new Set(targets);
    for (const target of targets) {
      for (const entry of entries) {
        if (!visited.has(entry) && isLinked(entry, target)) {
          visited.add(entry);
          targets.push(entry);
        }
      }
    }
    return targets.slice(1);
  }

  function openReview(date: string, existing?: Entry) {
    openEditor("review", existing ?? {
      kind: "review", title: date + " " + t("周复盘"), date, body: "", version: 0, properties: {period: "周"},
    });
  }

  function logActivity(source: Entry, type: "climb_session" | "study") {
    const goal = source.properties.goal ?? "";
    openEditor(type, {kind: type, title: source.title, date: today, body: "", version: 0,
      properties: {[source.kind]: source.id ?? "", goal: goal.includes(",") ? "" : goal},
    });
  }

  function logAttempt(source: Entry) {
    openEditor("climb_attempt", {kind: "climb_attempt", title: "",
      date: source.date || today, body: "", version: 0, properties: {
        session: source.id ?? "",
        discipline: source.properties.discipline ?? "", grade: source.properties.grade ?? "", tries: "1",
      }});
  }

  async function addTaskToSchedule(task: Entry) {
    if (!task.id || scheduling) return;
    const existing = scheduledByTask.get(task.id);
    if (existing) { setDetailId(existing.id); return; }
    setScheduling(task.id);
    try {
      const event = await request<{id: string}>("/tasks/" + task.id + "/schedule", "POST", {today});
      await refresh();
      setDetailId(event.id);
      notice.success(t("已加入日程"));
    } catch (err) { notice.error((err as Error).message); }
    finally { setScheduling(undefined); }
  }

  function renderEntries(items: Entry[], layout: "list" | "event" | "goal" | "task" | "learning" | "climbing" | "review" = "list", collection = kind) {
    if (items.length === 0) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无记录")} />;
    const calendarCards = layout === "event";
    const goalCards = layout === "goal";
    const taskCards = layout === "task";
    const reviewCards = layout === "review";
    const cards = layout !== "list";
    const climbingCards = layout === "climbing";
    const scope = JSON.stringify([user, page, collection]);
    const listClass = climbingCards ? "schedule-grid climbing-records" : reviewCards ? "schedule-grid planning-review-records" : layout === "learning" && kind === "study" ? "schedule-grid study-records" : calendarCards || goalCards || taskCards ? "schedule-grid planning-records" : cards ? "schedule-grid" : "entry-list";
    return <SortableCards key={scope} scope={scope} items={items} className={listClass} render={(entry, handle) => {
      const start = entry.properties.allDay === "是" ? entry.properties.start : zonedDate(timezone, new Date(entry.properties.start));
      const shownDate = calendarCards ? eventDates.get(entry.id) || start || entry.date : entry.date;
      const tone = shownDate === today ? "current" : shownDate < today ? "past" : "future";
      const rawProgress = goalCards ? entry.properties.progress?.trim() : undefined;
      const numericProgress = rawProgress ? Number(rawProgress) : NaN;
      const progress = Number.isFinite(numericProgress) ? Math.min(100, Math.max(0, numericProgress)) : null;
      const taskStatus = entry.properties.status || "待开始";
      const taskTone = taskStatus === "已完成" ? "done" : taskStatus === "进行中" ? "active" : taskStatus === "暂停" ? "paused" : "pending";
      const cardStyle = calendarCards ? "schedule-" + tone : taskCards ? "task-" + taskTone : climbingCards ? "climbing-record" : layout === "learning" ? "learning-record" : "goal-card";
      const gradeTotal = entry.kind === "climb_session" ? gradedSendTotal(entry) : null;
      const attemptCard = entry.kind === "climb_attempt" || entry.kind === "climb_route";
      const attemptResult = attemptCard ? entry.properties.result : "";
      return <article className={cards ? "entry schedule-card " + cardStyle : "entry"}>
      <div className="entry-content">
        {calendarCards && <div className="schedule-card-header">
          <span className="schedule-badge">{t(tone === "current" ? "今天" : tone === "past" ? "已过去" : "未来")}</span>
          {shownDate && <time dateTime={shownDate}>{new Intl.DateTimeFormat(language, {dateStyle: "medium", timeZone: "UTC"}).format(new Date(shownDate + "T00:00:00Z"))}</time>}
        </div>}
        {(goalCards || reviewCards) && <div className="schedule-card-header">
          <span className="schedule-badge">{t(entry.properties.period || (reviewCards ? "复盘" : "目标"))}</span>
          {entry.date && <time dateTime={entry.date}>{entry.date}</time>}
        </div>}
        {taskCards && <div className="schedule-card-header">
          <span className="schedule-badge">{t(taskStatus)}</span>
          {entry.date && <time dateTime={entry.date}>{entry.date}</time>}
        </div>}
        {layout === "learning" && entry.date && <div className="schedule-card-header">
          <time dateTime={entry.date}>{entry.date}</time>
        </div>}
        {climbingCards && <div className="schedule-card-header">
          <span className="schedule-badge">{t(attemptCard ? "线路尝试" : catalog[entry.kind].label)}</span>
          {entry.date && <time dateTime={entry.date}>{entry.date}</time>}
        </div>}
        {cards ? <h3>{entry.title}</h3> : <strong>{entry.title}</strong>}
        {climbingCards && attemptCard && <Tag color={attemptResult === "首攀" || attemptResult === "完攀" ? "green" : undefined}>
          {t(attemptResult || "待补录结果")}
        </Tag>}
        <div className="metadata">{!cards && <><Tag>{t(catalog[entry.kind]?.label ?? "记录")}</Tag>{entry.date}</>}{!taskCards && entry.properties.status && <Tag>{t(entry.properties.status)}</Tag>}{entry.properties.visibility === "public" && <Tag>{t("已标记公开")}</Tag>}</div>
        {entry.kind === "review" ? <ReviewSections entry={entry} /> : entry.body && (usesVocabularyTemplate(entry)
          ? <VocabularyTable value={plainText(entry.body)} /> : entry.kind === "card" && !isVocabulary(entry)
            ? <ReviewTableBody value={entry.body} /> : <p className="record-body"><FormattedText value={entry.body} /></p>)}
        {entry.kind === "climb_session" && <GradeCountTags value={entry.properties.routesByGrade} />}
        {gradeTotal !== null && <div className="metadata">{t("完攀总数")} · {gradeTotal}</div>}
        {goalCards && <div className="goal-progress">
          <span>{t("进度（%）")}</span>
          {progress === null ? <span className="metadata">{t("未填写进度")}</span> :
            <Progress percent={progress} aria-label={t("进度（%）")} />}
        </div>}
        <div className="metadata">{catalog[entry.kind]?.fields.filter(field => field.key !== "status" && !(climbingCards && attemptCard && field.key === "result") && !(goalCards && ["period", "progress"].includes(field.key)) && !(reviewCards && field.key === "period") && !(gradeTotal !== null && field.key === "routesSent") && entry.properties[field.key]).map(field => {
          const value = entry.properties[field.key];
          const relation = linkedKinds[entry.kind + "." + field.key];
          const displayed = entry.kind === "event" && (field.key === "start" || field.key === "end") && entry.properties.allDay !== "是"
            ? new Intl.DateTimeFormat(language, {dateStyle: "short", timeStyle: "short", timeZone: timezone}).format(new Date(value))
            : field.options?.includes(value) ? t(value) : value;
          return <span key={field.key}>{t(field.label)} · {relation ? value.split(",").map((id, index) => {
            const target = entriesById.get(id);
            return target?.kind === relation ? <Button key={id + index} type="link" size="small" onClick={() => setDetailId(id)}>{target.title}</Button> : <Tag key={id + index}>{t("记录不可用")}</Tag>;
          }) : displayed}</span>;
        })}</div>
        {entry.attachments?.map(file => <div key={file.id}><a href={api + "/attachments/" + file.id}>{file.filename}</a></div>)}
        {entry.id && supportsClimbMedia(entry.kind) && <ClimbMedia id={entry.id} files={entry.climbAttachments} refresh={refresh} allowDrawing={entry.kind !== "note"} />}
      </div>
      <Space wrap className={cards ? "schedule-card-actions" : undefined}>
        {handle}
        {entry.kind === "event" && entry.id && googleCalendar?.connected &&
          <Button size="small" loading={googlePending === entry.id} disabled={!!googlePending} onClick={() => void importGoogleEvent(entry.id!)}>{t("导入 Google 日历")}</Button>}
        {attachmentsEnabled && !supportsClimbMedia(entry.kind) && <label className="upload">{t("添加附件")}<input type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,application/pdf" onChange={event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (files.length) void action(() => upload(entry, files));
        }} /></label>}
        {entry.kind === "task" && entry.properties.status !== "已完成" && <Button size="small" onClick={() => void action(async () => {
          await request("/records/" + entry.id, "PUT", {...entry, properties: {...entry.properties, status: "已完成", completedOn: today}});
          await refresh();
        })}>{t("完成")}</Button>}
        {entry.kind === "task" && entry.properties.status !== "已完成" && <Button size="small" onClick={() => void action(async () => {
          await request("/records/" + entry.id, "PUT", {...entry, date: addDays(today, 1), properties: {...entry.properties, deferred: String((Number(entry.properties.deferred) || 0) + 1)}});
          await refresh();
        })}>{t("移到明天")}</Button>}
        {entry.kind === "task" && entry.id && <Button size="small" loading={scheduling === entry.id} onClick={() => void addTaskToSchedule(entry)}>
          {t(scheduledByTask.has(entry.id) ? "查看日程" : "加入日程")}
        </Button>}
        {entry.kind === "habit" && <Button size="small" onClick={() => void action(() => updateProperty(entry, "done", String((Number(entry.properties.done) || 0) + 1)))}>{t("打卡")}</Button>}
        {entry.kind === "card" && <Button size="small" onClick={() => void action(() => {
          return updateProperty(entry, "due", addDays(today, 3));
        })}>{t("已复习")}</Button>}
        {entry.kind === "inspiration" && <Button size="small" onClick={() => openEditor("task", {
          kind: "task", title: entry.title, body: entry.body, date: today, version: 0, properties: {source: entry.id ?? ""},
        })}>{t("转为任务")}</Button>}
        {entry.kind === "inspiration" && <Button size="small" onClick={() => openEditor("journal", {
          kind: "journal", title: entry.title, body: entry.body, date: today, version: 0, properties: {inspirations: entry.id ?? ""},
        })}>{t("写成日记")}</Button>}
        {(entry.kind === "task" || entry.kind === "event") && <>
          <Button size="small" onClick={() => logActivity(entry, "climb_session")}>{t("记训练")}</Button>
          <Button size="small" onClick={() => logActivity(entry, "study")}>{t("记学习")}</Button>
        </>}
        {entry.kind === "climb_session" && <Button size="small" onClick={() => logAttempt(entry)}>{t("记尝试")}</Button>}
        {(entry.kind === "study" || entry.kind === "climb_session") && <Button size="small" onClick={() => openEditor("journal", {
          kind: "journal", title: entry.title, date: today, body: "", version: 0,
          properties: {[entry.kind === "study" ? "study" : "session"]: entry.id ?? "", goal: entry.properties.goal ?? ""},
        })}>{t("记日记")}</Button>}
        {entry.id && isVocabulary(entry) && <Button size="small" href={vocabularyExportURL(entry.id)} download>{t("导出 Word")}</Button>}
        <Button size="small" onClick={() => setDetailId(entry.id)}>{t("查看关联")}</Button>
        <Button size="small" onClick={() => openEditor(entry.kind, entry)}>{t("编辑")}</Button>
        <ConfirmDelete title="移到回收站？" description={entry.title} onConfirm={() => action(async () => { await request("/records/" + entry.id, "DELETE"); await refresh(); })}><Button size="small" danger>{t("删除")}</Button></ConfirmDelete>
      </Space>
    </article>;
    }} />;
  }

  function renderLearningGroups(items: Entry[], groupType = kind) {
    if (!items.length) return renderEntries(items);
    const groups = new Map<string, {label: string; entries: Entry[]}>();
    for (const entry of items) {
      const category = entry.properties.category?.trim();
      const [key, label] = category ? ["category:" + category, category] : ["uncategorized", t("未分类")];
      const group = groups.get(key) ?? {label, entries: []};
      group.entries.push(entry);
      groups.set(key, group);
    }
    const sorted = [...groups].sort(([a, left], [b, right]) =>
      Number(a === "uncategorized") - Number(b === "uncategorized") || left.label.localeCompare(right.label, language));
    return <div className="learning-groups">{sorted.map(([key, group]) => kind === "note" || kind === "card" ?
      <details key={key} open className={kind === "note" ? "learning-group note-group" : "learning-group review-group"}>
        <summary><span>{group.label}</span> <Tag>{group.entries.length}</Tag></summary>
        {renderEntries(group.entries, "learning", JSON.stringify([groupType, key]))}
      </details> :
      <section key={key} className="learning-group resource-group">
        <h3>{group.label} <Tag>{group.entries.length}</Tag></h3>
        {renderEntries(group.entries, "learning", JSON.stringify([groupType, key]))}
      </section>)}</div>;
  }

  function renderReviewCardTypes(items: Entry[]) {
    if (!items.length) return renderEntries(items);
    const types = [
      {label: "单词卡", entries: items.filter(isVocabulary)},
      {label: "普通复习卡", entries: items.filter(entry => !isVocabulary(entry))},
    ];
    return <div className="review-types">{types.map(type => <section key={type.label} className="review-type">
      <h3>{t(type.label)} <Tag>{type.entries.length}</Tag></h3>
      {renderLearningGroups(type.entries, type.label)}
    </section>)}</div>;
  }

  const dateKind = kind === "event" || kind === "task" ? kind : undefined;
  const dateFilter = dateKind ? planningDates[dateKind] : undefined;
  const [rangeFrom, rangeTo] = filterDates(dateFilter ?? {preset: "3"}, today);
  const validRange = !!rangeFrom && !!rangeTo && rangeFrom <= rangeTo;
  const eventDates = new Map(kind === "event" && validRange ? entries.filter(entry => entry.kind === "event").map(entry => [
    entry.id, rangeFrom <= today && today <= rangeTo && occursOn(entry, today, timezone) ? today : eventInRange(entry, rangeFrom, rangeTo, timezone),
  ]) : []);
  function setPlanningDate(kind: "event" | "task", filter: DateFilter) {
    setPlanningDates(current => ({...current, [kind]: filter}));
  }
  const visibleEntries = entries.filter(entry =>
    entry.kind === kind && (kind !== "goal" || !goalPeriods.length || goalPeriods.includes(entry.properties.period)) &&
    (kind !== "event" || !!eventDates.get(entry.id)) &&
    (kind !== "task" || (validRange && entry.date >= rangeFrom && entry.date <= rangeTo)));
  const learningCategories = editing && learningCategoryKinds.has(editing.kind)
    ? [...new Set(entries.filter(entry => learningCategoryKinds.has(entry.kind))
        .map(entry => entry.properties.category?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, language))
    : [];

  return <div className="shell">
    {holder}
    <aside className="sidebar">
      <button type="button" className="brand brand-button" onClick={() => {setPage("profile"); setSearch("");}} aria-label={t("个人空间，编辑头像")}>
        <span className="brand-mark">{profileImages.avatar ? <img src={profileImages.avatar} alt="" /> : "✦"}</span><span>{t("个人空间")}</span>
      </button>
      <nav aria-label={t("主导航")}>{groups.map(item => <button type="button" key={item.id} className={page === item.id ? "active" : ""} aria-current={page === item.id ? "page" : undefined} onClick={() => {
        setPage(item.id);
        setSearch("");
        setPlanningDates({event: {preset: "3"}, task: {preset: "3"}});
        setGoalPeriods([]);
        if (item.kinds[0]) setKind(item.kinds[0]);
      }}><span aria-hidden="true">{item.icon}</span>{t(item.label)}</button>)}</nav>
      <Button className="logout" onClick={() => void action(async () => {
        await request("/auth/logout", "POST");
        apply(defaultPreferences());
        setUser(null); setEntries([]); setTrash([]); setFeed(""); setSearch(""); setPage("today"); setEditing(undefined); setDetailId(undefined); setTimerStarted(undefined); setProfileImages({});
      })}>{t("退出登录")}</Button>
    </aside>
    <main className="workspace">
      <header className="toolbar"><Input.Search allowClear aria-label={t("搜索记录")} placeholder={t("搜索记录")} value={search} onChange={event => setSearch(event.target.value)} />
        <Button type="primary" onClick={() => openEditor(kind === "climb_analysis" ? "climb_session" : group.kinds.length ? kind : "task")}>{t("＋ 新建")}</Button></header>
      {error && <Alert showIcon type="error" message={t(error)} action={<Button onClick={() => void action(refresh)}>{t("重试")}</Button>} />}
      {search.trim() ? <Card title={t("搜索结果")}>{renderEntries(matches, "list", "search")}</Card> : <>
        <div className="page-heading"><h1>{t(group.label)}</h1>{page === "today" && <p>{new Intl.DateTimeFormat(language, { dateStyle: "full", timeZone: timezone }).format(new Date())}</p>}</div>
        {page === "today" && <div className="stats">{stats.map(stat => <Card key={stat.label} className="stat"><span>{stat.label}</span><div>{stat.value}<small>{stat.note}</small></div></Card>)}</div>}
        {page === "today" && overdueTasks.length > 0 && <Card className="attention" title={t("逾期任务")}>{renderEntries(overdueTasks, "list", "overdue-tasks")}</Card>}
        {page === "today" && <div className="today-grid">
          <Card className="today-agenda" title={t("今日日程")} extra={<Button onClick={() => openEditor("event")}>{t("添加日程")}</Button>}>{renderEntries(todayEvents, "list", "events")}</Card>
          <Card className="today-tasks" title={`${t("今日任务")} (${todayTasks.filter(task => task.properties.status === "已完成").length}/${todayTasks.length})`} extra={<Button onClick={() => openEditor("task")}>{t("添加任务")}</Button>}>{renderEntries(todayTasks, "list", "tasks")}</Card>
          <Card title={t("到期复习")}>{renderEntries(dueCards, "list", "due-cards")}</Card>
          <Card title={t("快速记录")}><div className="quick">{["inspiration", "journal", "climb_session", "study"].map(type => <Button key={type} onClick={() => openEditor(type)}>{t(catalog[type].label)}</Button>)}</div></Card>
        </div>}
        {page === "reports" && <Reports entries={entries} reviewOrderScope={JSON.stringify([user, "planning", "review"])} onReview={openReview} onOpen={entry => setDetailId(entry.id)} />}
        {group.kinds.length > 0 && <Card>
          {page === "wardrobe" && <Tabs activeKey={wardrobeTabs[0]} onChange={setKind} items={[{key: "garment", label: t("穿搭")}, {key: "beauty_product", label: t("美妆")}]} />}
          <Tabs activeKey={kind} onChange={setKind} items={(page === "wardrobe" ? wardrobeTabs : group.kinds).map(type => ({key: type, label: t(catalog[type].label)}))} />
          {kind === "study" && <Space wrap>
            {timerStarted === undefined ? <Button onClick={() => {const now = Date.now(); setTimerNow(now); setTimerStarted(now);}}>{t("开始学习计时")}</Button> : <>
              <span>{Math.floor((timerNow - timerStarted) / 1000)} {t("秒")}</span>
              <Button onClick={() => {
                openEditor("study", {kind:"study", title:"", body:"", date:today, version:0, properties:{minutes:String(Math.max(1, Math.round((Date.now() - timerStarted) / 60_000)))}});
                setTimerStarted(undefined);
              }}>{t("结束并填写记录")}</Button>
              <Button onClick={() => setTimerStarted(undefined)}>{t("取消计时")}</Button>
            </>}
          </Space>}
          {kind === "goal" && <Select mode="multiple" allowClear className="goal-period-filter" aria-label={t("按周期筛选目标")}
            placeholder={t("全部周期")} value={goalPeriods} onChange={setGoalPeriods}
            options={["年度", "季度", "月度", "周", "日"].map(value => ({value, label: t(value)}))} />}
          {kind === "event" && <Calendar fullscreen={false} onSelect={(date, info) => {
            if (info.source === "date") {
              const day = date.format("YYYY-MM-DD");
              setPlanningDate("event", {preset: "custom", from: day, to: day});
            }
          }} />}
          {dateKind && dateFilter && <Space wrap>
            <Select aria-label={t("日期范围")} value={dateFilter.preset}
              options={[{value: "3", label: t("近3天")}, {value: "7", label: t("近7天")}, {value: "month", label: t("近1个月")}, {value: "custom", label: t("自定义范围")}]}
              onChange={preset => setPlanningDate(dateKind, {preset, from: rangeFrom || today, to: rangeTo || today})} />
            {dateFilter.preset === "custom" ? <>
              <Input type="date" aria-label={t("开始日期")} max={rangeTo || undefined} value={rangeFrom}
                onChange={event => setPlanningDate(dateKind, {...dateFilter, from: event.target.value})} />
              <Input type="date" aria-label={t("结束日期")} min={rangeFrom || undefined} value={rangeTo}
                onChange={event => setPlanningDate(dateKind, {...dateFilter, to: event.target.value})} />
            </> : <Tag>{rangeFrom} {t("至")} {rangeTo}</Tag>}
          </Space>}
          {kind === "climb_analysis" ? <TrainingAnalysis entries={entries} />
            : kind === "year_plan" ? <YearOverview today={today} entries={visibleEntries} edit={entry => openEditor("year_plan", entry)}
            remove={entry => action(async () => {await request("/records/" + entry.id, "DELETE"); await refresh();})} />
            : page === "climbing" && kind === "climb_session"
            ? <ClimbCalendar sessions={visibleEntries} today={today} render={(items, collection) => renderEntries(items, "climbing", collection)} />
            : page === "climbing" && kind === "climb_attempt"
            ? <ClimbFolders entries={entries} render={(items, collection) => renderEntries(items, "climbing", collection)} />
            : page === "learning" && kind === "card" ? renderReviewCardTypes(visibleEntries)
            : page === "learning" && learningCategoryKinds.has(kind) ? renderLearningGroups(visibleEntries)
            : renderEntries(visibleEntries, page === "climbing" ? "climbing" : kind === "study" ? "learning" : kind === "event" || kind === "goal" || kind === "task" || kind === "review" ? kind : "list")}
        </Card>}
        {page === "climbing" && kind === "climb_analysis" && <ClimbingTrends entries={entries} onOpen={entry => setDetailId(entry.id)} />}
        {page === "people" && <PeopleSearch request={request} />}
        {page === "profile" && <div className="profile-page dashboard-stack"><ThemePicker save={savePreferences} /><ProfileEditor request={request} images={profileImages}
          onImageChange={(slot, present) => setProfileImages(current => ({
            ...current, [slot]: present ? api + "/profile/images/" + slot + "?v=" + Date.now() : undefined,
          }))} /></div>}
        {page === "settings" && <div className="settings-grid">
          <RegionalSettings save={savePreferences} />
          <Card title="Google 日历">
            {!googleCalendar ? <Spin size="small" /> : !googleCalendar.enabled ? <p>{t("Google 日历尚未配置")}</p>
              : <Space wrap>
                <span>{t(googleCalendar.connected ? "Google 日历已绑定" : "Google 日历未绑定")}</span>
                <Button onClick={() => void action(async () => {
                  const result = await request<{url: string}>("/google-calendar/connect", "POST");
                  location.assign(result.url);
                })}>{t(googleCalendar.connected ? "重新授权" : "授权绑定")}</Button>
                {googleCalendar.connected && <ConfirmDelete title="解除 Google 日历绑定？" onConfirm={() => action(async () => {
                  await request("/google-calendar", "DELETE");
                  setGoogleCalendar({enabled: true, connected: false});
                })}><Button danger>{t("解除绑定")}</Button></ConfirmDelete>}
              </Space>}
          </Card>
          <Card title={t("数据与订阅")}><Space wrap><Button href={api + "/export"}>{t("导出 JSON")}</Button><Button href={api + "/calendar/export.ics"}>{t("下载 ICS")}</Button></Space>
            <p>{t("JSON 导入为新增副本。")} {t(attachmentsEnabled ? "文件附件随服务器备份单独保存。" : "当前部署未启用通用附件上传。")}</p>
            <label className="upload">{t("导入 JSON")}<input type="file" accept=".json,application/json" onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void action(async () => {
                if (file.size > 8 * 1024 * 1024) throw new Error("导入文件不能超过 8 MB");
                const result = await request<{imported: number}>("/import", "POST", JSON.parse(await file.text()));
                await refresh();
                notice.success("已导入 " + result.imported + " 条记录");
              });
            }} /></label>
            <p>{t("只读订阅只包含标记为允许订阅的日程。")}</p>
            <label><input type="checkbox" checked={includeTitles} onChange={event => setIncludeTitles(event.target.checked)} />{t("在订阅中显示日程标题")}</label>
            <div className="actions"><Button onClick={() => void action(async () => {
              const result = await request<{path: string}>("/calendar/subscription", "POST", {includeTitles});
              setFeed(location.origin + result.path);
            })}>{t("生成或更新链接")}</Button><ConfirmDelete title="撤销日历订阅？" onConfirm={() => action(async () => {
              await request("/calendar/subscription", "DELETE"); setFeed(""); notice.success(t("订阅已撤销"));
            })}><Button danger>{t("撤销订阅")}</Button></ConfirmDelete></div>
            {feed && <Input aria-label={t("日历订阅链接")} readOnly value={feed} onFocus={event => event.target.select()} />}
          </Card>
          <Card title={t("回收站")}>{trash.length ? trash.map(entry => <div className="entry" key={entry.id}>
            <span>{entry.title}</span>
            <Space wrap>
              <Button onClick={() => void action(async () => { await request("/records/" + entry.id + "/restore", "POST"); await refresh(); })}>{t("恢复")}</Button>
              <ConfirmDelete title="永久删除这条记录？" description={t("删除后无法恢复。") + " " + entry.title}
                onConfirm={() => action(async () => {
                  await request("/records/" + entry.id + "/trash", "DELETE");
                  await refresh();
                })}>
                <Button danger>{t("永久删除")}</Button>
              </ConfirmDelete>
            </Space>
          </div>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("回收站为空")} />}</Card>
        </div>}
      </>}
    </main>
    <Modal title={detail?.title} open={!!detail} onCancel={() => setDetailId(undefined)} footer={null}>
      {detail && <>
        <div className="metadata"><Tag>{t(catalog[detail.kind]?.label ?? "记录")}</Tag>{detail.date}</div>
        {detail.kind === "review" ? <ReviewSections entry={detail} /> : detail.body && (usesVocabularyTemplate(detail)
          ? <VocabularyTable value={plainText(detail.body)} /> : detail.kind === "card" && !isVocabulary(detail)
            ? <ReviewTableBody value={detail.body} /> : <p className="record-body"><FormattedText value={detail.body} /></p>)}
        {detail.kind === "climb_session" && <GradeCountTags value={detail.properties.routesByGrade} />}
        {detail.id && supportsClimbMedia(detail.kind) && <ClimbMedia key={detail.id} id={detail.id} files={detail.climbAttachments} refresh={refresh} allowDrawing={detail.kind !== "note"} />}
        <Space wrap className="actions">
          <Button onClick={() => {setDetailId(undefined); openEditor(detail.kind, detail);}}>{t("编辑记录")}</Button>
          {detail.id && isVocabulary(detail) && <Button href={vocabularyExportURL(detail.id)} download>{t("导出 Word")}</Button>}
          {detail.kind === "goal" && <Button type="primary" onClick={() => {
            setDetailId(undefined);
            openEditor("task", {kind: "task", title: "", date: today, body: "", version: 0, properties: {goal: detail.id ?? ""}});
          }}>{t("添加关联任务")}</Button>}
          {detail.kind === "climb_session" &&
            <Button type="primary" onClick={() => {setDetailId(undefined); logAttempt(detail);}}>{t("记尝试")}</Button>}
        </Space>
        <h3>{t("关联记录")}</h3>
        {direct.length || contributors.length ? [...direct, ...contributors].map(entry => <div className="entry" key={entry.id}>
          <Button type="link" onClick={() => setDetailId(entry.id)}>{entry.title}</Button>
          <div className="metadata"><Tag>{t(catalog[entry.kind]?.label ?? "记录")}</Tag>{entry.date}
            {entry.kind === "climb_attempt" && <span>{entry.properties.tries || "1"} {t("次尝试")} · {t(entry.properties.result || "")}</span>}</div>
        </div>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无关联记录")} />}
      </>}
    </Modal>
    <Modal forceRender title={editing ? t(editing.id ? "编辑" : "新建") + " " + t(catalog[editing.kind].label) : ""} open={!!editing} onCancel={() => {if (!saving) setEditing(undefined);}} onOk={() => form.submit()} okText={t("保存")} cancelText={t("取消")} confirmLoading={saving}>
      <Form form={form} layout="vertical" onFinish={save} requiredMark={false}>
        {editing?.kind === "note" && <section aria-label={t("附件")}>
          {editing.id ? <ClimbMedia key={editing.id} id={editing.id}
            files={entriesById.get(editing.id)?.climbAttachments ?? editing.climbAttachments}
            refresh={refresh} allowDrawing={false} /> : <label className="upload">{t("添加附件")}
            <input type="file" multiple accept={attachmentAccept} disabled={saving} onChange={event => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              setPendingNoteFiles(current => [...current, ...files]);
            }} />
          </label>}
          {!!pendingNoteFiles.length && <ul>{pendingNoteFiles.map((file, index) => <li key={index}>
            {file.name} <Button size="small" disabled={saving} onClick={() => setPendingNoteFiles(files => files.filter((_, i) => i !== index))}>{t("移除")}</Button>
          </li>)}</ul>}
        </section>}
        <Form.Item name="title" label={t("标题")} rules={[{required:true, whitespace:true}]}><Input maxLength={200} /></Form.Item>
        {editing?.kind !== "event" && <Form.Item name="date" label={t("日期")}><Input type="date" /></Form.Item>}
        {editing && catalog[editing.kind].fields.filter(field =>
          !(editing.kind === "event" && field.key === "task") && !(editing.kind === "climb_attempt" && field.key === "route")).map(field => {
          if (field.key === "start" || field.key === "end") return <Form.Item key={field.key} noStyle shouldUpdate>
            {({getFieldValue}) => <Form.Item name={["properties", field.key]} label={t(field.label)} rules={[{required: true}]}><Input type={getFieldValue(["properties", "allDay"]) === "是" ? "date" : "datetime-local"} /></Form.Item>}
          </Form.Item>;
          const relation = linkedKinds[editing.kind + "." + field.key];
          if (relation) {
            const multiple = ["items", "journals", "inspirations"].includes(field.key) || (editing.kind === "event" && field.key === "goal");
            const options = entries.filter(entry => entry.kind === relation && entry.id !== editing.id).map(entry => ({ value: entry.id!, label: entry.title }));
            return <Form.Item key={field.key} name={["properties", field.key]} label={t(field.label)}
              getValueProps={multiple ? (value?: string) => ({value: value ? value.split(",") : []}) : undefined}
              getValueFromEvent={multiple ? (values: string[]) => values.join(",") : undefined}>
              <Select allowClear showSearch optionFilterProp="label" mode={multiple ? "multiple" : undefined} maxCount={multiple ? 30 : undefined} options={options} />
            </Form.Item>;
          }
          if (field.key === "category" && learningCategoryKinds.has(editing.kind)) {
            return <Form.Item key={field.key} name={["properties", "category"]} label={t("品类")}
              normalize={(value: string) => value.trimStart()}>
              <Input list="learning-category-suggestions" placeholder={t("例如：攀岩、日语学习")} />
            </Form.Item>;
          }
          if (editing.kind === "climb_session" && field.key === "routesSent") {
            return <Form.Item key={field.key} noStyle shouldUpdate={(before, after) =>
              before.properties?.routesByGrade !== after.properties?.routesByGrade ||
              before.properties?.discipline !== after.properties?.discipline}>
              {({getFieldValue}) => {
                const total = gradedSendTotal({...editing, properties: getFieldValue("properties") ?? {}});
                return total !== null
                  ? <Form.Item label={t("完攀总数")}><span aria-live="polite">{total}</span></Form.Item>
                  : <Form.Item name={["properties", "routesSent"]} label={t("完攀线路数")}><Input type="number" min={0} step={1} /></Form.Item>;
              }}
            </Form.Item>;
          }
          const climbCount = editing.kind === "climb_session" && field.key === "routesTried";
          const trainingMaximum = editing.kind === "climb_session" ? ({rpe: 10, sleepHours: 24, fatigue: 10, pain: 10} as Record<string, number>)[field.key] : undefined;
          if (editing.kind === "climb_attempt" && field.key === "result") {
            return <Form.Item key={field.key} name={["properties", field.key]} label={t(field.label)} rules={[{required: true}]}>
              <Select options={field.options?.map(value => ({value, label: t(value)}))} />
            </Form.Item>;
          }
          return <Form.Item key={field.key} name={["properties", field.key]} label={t(field.label)}
            rules={trainingMaximum === undefined ? undefined : [{validator: async (_, value?: string) => {
              if (value?.trim() && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > trainingMaximum)) throw new Error("0 – " + trainingMaximum);
            }}]}
            extra={climbCount && field.key === "routesTried" ? t("同一条线路多次尝试只计一条") : undefined}>{field.options
            ? <Select allowClear options={field.options.map(value => ({value, label: t(value)}))} />
            : <Input type={field.type || "text"} min={climbCount || trainingMaximum !== undefined ? 0 : undefined} max={trainingMaximum} step={climbCount ? 1 : trainingMaximum !== undefined ? "any" : undefined} />}</Form.Item>;
        })}
        <datalist id="learning-category-suggestions">
          {editing?.kind === "note" && !learningCategories.includes("自定义笔记") && <option value="自定义笔记">{t("自定义笔记")}</option>}
          {learningCategories.map(category => <option key={category} value={category} />)}
        </datalist>
        {editing?.kind === "climb_session" && <Form.Item name={["properties", "routesByGrade"]} label={t("按等级记录完攀数")}
          extra={t("填写等级明细后，完攀总数自动加总。")}>
          <GradeCountsField />
        </Form.Item>}
        {editing?.kind === "card" ? <Form.Item noStyle shouldUpdate={(before, after) =>
          before.properties?.cardType !== after.properties?.cardType || before.properties?.cardTemplate !== after.properties?.cardTemplate}>
          {({getFieldValue}) => {
            const vocabulary = getFieldValue(["properties", "cardType"]) === "单词卡";
            const table = vocabulary && getFieldValue(["properties", "cardTemplate"]) === "vocabulary";
            return <>
              {vocabulary && <Form.Item name={["properties", "cardTemplate"]} label={t("内容模板")}>
                <Select allowClear placeholder={t("普通文本")} options={[{value: "vocabulary", label: t("单词卡模板")}]} />
              </Form.Item>}
              <Form.Item name="body" label={t("内容")}
                getValueProps={vocabulary ? (value?: string) => ({value: vocabularyBody(value)}) : undefined}
                rules={[{validator: async (_, value?: string) => {
                  if (new TextEncoder().encode(value ?? "").length > 60000) throw new Error(t("正文和表格内容过长"));
                }}]}>
                {table ? <VocabularyTable /> : vocabulary ? <FormattedInput /> : <ReviewTableInput />}
              </Form.Item>
            </>;
          }}
        </Form.Item> : editing?.kind === "review" ? <Form.Item noStyle shouldUpdate={(before, after) =>
          before.properties?.period !== after.properties?.period}>
          {({getFieldValue}) => <FormattedInputGroup>{reviewSections(getFieldValue(["properties", "period"])).map(({key, label}) =>
            <Form.Item key={key} name={key === "body" ? "body" : ["properties", key]} label={t(label)}>
              <FormattedInput rows={3} maxLength={key === "body" ? 15000 : 2000} />
            </Form.Item>)}</FormattedInputGroup>}
        </Form.Item> : <Form.Item name="body" label={t("内容")}><FormattedInput /></Form.Item>}
        <Form.Item name={["properties", "visibility"]} label={t("记录可见性")}
          getValueProps={(value?: string) => ({value: value === "public" ? "public" : "private"})}
          extra={t("公开后，开启公开主页时，任何访客都能看到这条记录的标题、日期和正文。关联记录、附件和其他字段保持私密。")}>
          <Select options={[{label: t("仅自己可见"), value: "private"}, {label: t("在公开主页展示"), value: "public"}]} />
        </Form.Item>
      </Form>
    </Modal>
  </div>;
}

const publicHandle = /^\/u\/([a-z0-9_-]+)\/?$/.exec(location.pathname)?.[1];
createRoot(document.getElementById("root")!).render(<PreferencesProvider>
  {publicHandle ? <PublicSpace request={request} handle={publicHandle} /> : <App />}
</PreferencesProvider>);
