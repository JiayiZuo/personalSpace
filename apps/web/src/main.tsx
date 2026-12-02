import { Alert, Button, Calendar, Card, ConfigProvider, Empty, Form, Input, Modal, Popconfirm, Select, Space, Spin, Tabs, Tag, message } from "antd";
import zhCN from "antd/locale/zh_CN";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { catalog, groups } from "./catalog";
import { Reports } from "./reports";
import { ClimbingTrends } from "./climbing";
import { PeopleSearch, ProfileEditor, PublicSpace, type ImageSlot, type ProfileImages } from "./people";
import { localDate, weekRange, type Entry } from "./activity";
import "./style.css";

const api = "/api/v1";
const linkedKinds: Record<string, string> = {
  "goal.parent": "goal", "task.goal": "goal", "skill.parent": "skill",
  "note.project": "project", "study.project": "project", "look.makeup": "makeup_look",
  "wear.look": "look", "beauty_use.product": "beauty_product",
  "look.items": "garment", "makeup_look.items": "beauty_product",
  "task.source": "inspiration", "event.goal": "goal", "event.task": "task",
  "climb_session.goal": "goal", "climb_session.event": "event", "climb_session.task": "task",
  "climb_attempt.route": "climb_route", "climb_attempt.session": "climb_session",
  "study.goal": "goal", "study.event": "event", "study.task": "task",
  "journal.goal": "goal", "journal.session": "climb_session", "journal.study": "study",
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

function occursOn(entry: Entry, day: string) {
  const { start, end, allDay, repeat } = entry.properties;
  const startDay = allDay === "是" ? start : localDate(new Date(start));
  const endDay = allDay === "是" ? end : localDate(new Date(end));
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

function App() {
  const [user, setUser] = useState<string | null | undefined>();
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
  const [detailId, setDetailId] = useState<string>();
  const [scheduling, setScheduling] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feed, setFeed] = useState("");
  const [includeTitles, setIncludeTitles] = useState(false);
  const [eventDate, setEventDate] = useState("");
  const [period, setPeriod] = useState("全部");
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

  async function upload(entry: Entry, file: File) {
    if (file.size > 20 * 1024 * 1024) throw new Error("附件不能超过 20 MB");
    const data = new FormData();
    data.append("file", file);
    const response = await fetch(api + "/records/" + entry.id + "/attachments", {method: "POST", body: data});
    if (!response.ok) throw new Error((await response.json().catch(() => null))?.message ?? "上传失败");
    await refresh();
  }

  async function updateProperty(entry: Entry, key: string, value: string) {
    await request("/records/" + entry.id, "PUT", {...entry, properties: {...entry.properties, [key]: value}});
    await refresh();
  }

  function openEditor(type: string, existing?: Entry) {
    const entry = existing ? structuredClone(existing) : {kind: type, title: "", body: "", date: localDate(), properties: {}, version: 0};
    if (type === "event") {
      const date = existing?.date || eventDate || localDate();
      entry.date = date;
      if (!existing) entry.properties = { allDay: "否", start: date + "T09:00", end: date + "T10:00", shared: "否" };
      else if (entry.properties.allDay !== "是") {
        for (const key of ["start", "end"]) {
          const value = new Date(entry.properties[key]);
          if (!Number.isNaN(value.getTime())) entry.properties[key] = localDate(value) + "T" + value.toTimeString().slice(0, 5);
        }
      }
    }
    form.resetFields();
    form.setFieldsValue(entry);
    setEditing(entry);
  }

  async function save(values: Entry) {
    if (!editing) return;
    setSaving(true);
    try {
      const entry = {...editing, ...values, properties: {...editing.properties, ...values.properties}};
      if (entry.kind === "task" || entry.kind === "goal") {
        if (entry.properties.status === "已完成") entry.properties.completedOn ||= localDate();
        else delete entry.properties.completedOn;
      }
      if (entry.kind === "review" && entry.properties.period === "周" && entry.date) {
        entry.date = weekRange(0, new Date(entry.date + "T12:00:00"))[0];
      }
      if (entry.kind === "event") {
        if (entry.properties.allDay === "是") {
          entry.properties.start = entry.properties.start.slice(0, 10);
          entry.properties.end = entry.properties.end.slice(0, 10);
        }
        entry.date = entry.properties.start.slice(0, 10);
        if (entry.properties.allDay !== "是") {
          entry.properties.start = new Date(entry.properties.start).toISOString();
          entry.properties.end = new Date(entry.properties.end).toISOString();
        }
      }
      await request(editing.id ? "/records/" + editing.id : "/records", editing.id ? "PUT" : "POST", entry);
      setEditing(undefined);
      await refresh();
    } catch (err) { notice.error((err as Error).message); }
    finally { setSaving(false); }
  }

  if (user === undefined) return <div className="center"><Spin size="large" /></div>;
  if (!user) return <main className="login-frame">
    {holder}
    <section className="login-intro"><div className="brand-mark">✦</div><h1>个人空间</h1><p>安排日程，记录成长，也留一点地方给灵感。</p></section>
    <Card className="login-card" title={signup ? "创建账户" : "登录"}>
      {error && <Alert type="error" message={error} showIcon />}
      <Form layout="vertical" requiredMark={false} onFinish={signIn}>
        <Form.Item name="email" label="邮箱" rules={[{required: true, type: "email"}]}><Input autoComplete="email" /></Form.Item>
        <Form.Item name="password" label="密码" rules={[{required: true, min: 12, message: "至少输入 12 个字符"}]}><Input.Password autoComplete={signup ? "new-password" : "current-password"} /></Form.Item>
        <Button type="primary" htmlType="submit" block loading={authBusy}>{signup ? "注册并登录" : "登录"}</Button>
      </Form>
      <Button type="link" onClick={() => {setSignup(!signup); setError("");}}>{signup ? "已有账户？登录" : "新用户？注册"}</Button>
    </Card>
  </main>;

  const today = localDate();
  const group = groups.find(group => group.id === page) ?? groups[0];
  const matches = entries.filter(entry => [entry.title, entry.body, ...Object.values(entry.properties)].some(value => value.toLowerCase().includes(search.trim().toLowerCase())));
  const todayEntries = entries.filter(entry => entry.date === today);
  const taskEntries = entries.filter(entry => entry.kind === "task" ? entry.date === today : entry.kind === "event" && occursOn(entry, today));
  const todayTasks = taskEntries.filter(entry => entry.kind === "task").sort((a, b) =>
    Number(a.properties.status === "已完成") - Number(b.properties.status === "已完成") ||
    ["紧急", "重要", "一般", undefined].indexOf(a.properties.priority || undefined) - ["紧急", "重要", "一般", undefined].indexOf(b.properties.priority || undefined));
  const todayEvents = taskEntries.filter(entry => entry.kind === "event").sort((a, b) =>
    Number(b.properties.allDay === "是") - Number(a.properties.allDay === "是") ||
    new Date(a.properties.start).getTime() - new Date(b.properties.start).getTime());
  const dueCards = entries.filter(entry => entry.kind === "card" && entry.properties.due && entry.properties.due <= today);
  const overdueTasks = entries.filter(entry => entry.kind === "task" && entry.date && entry.date < today && entry.properties.status !== "已完成");
  const dateWindow = new Date();
  dateWindow.setDate(dateWindow.getDate() - 6);
  const weekEntries = entries.filter(entry => entry.date >= localDate(dateWindow) && entry.date <= today);
  const stats = [
    {label: "今日任务", value: todayEntries.filter(entry => entry.kind === "task").length, note: "项"},
    {label: "近 7 天攀岩", value: weekEntries.filter(entry => entry.kind === "climb_session").length, note: "次"},
    {label: "近 7 天学习", value: weekEntries.filter(entry => entry.kind === "study").reduce((sum, entry) => sum + (Number(entry.properties.minutes) || 0), 0), note: "分钟"},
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
      kind: "review", title: date + " 周复盘", date, body: "", version: 0, properties: {period: "周"},
    });
  }

  function logActivity(source: Entry, type: "climb_session" | "study") {
    const goal = source.properties.goal ?? "";
    openEditor(type, {kind: type, title: source.title, date: today, body: "", version: 0,
      properties: {[source.kind]: source.id ?? "", goal: goal.includes(",") ? "" : goal},
    });
  }

  function logAttempt(source: Entry) {
    openEditor("climb_attempt", {kind: "climb_attempt", title: source.kind === "climb_route" ? source.title : "",
      date: source.kind === "climb_session" ? source.date : today, body: "", version: 0, properties: {
        [source.kind === "climb_route" ? "route" : "session"]: source.id ?? "",
        discipline: source.properties.discipline ?? "", grade: source.properties.grade ?? "", tries: "1", result: "未完成",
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
      notice.success("已加入日程");
    } catch (err) { notice.error((err as Error).message); }
    finally { setScheduling(undefined); }
  }

  function renderEntries(items: Entry[]) {
    if (items.length === 0) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无记录" />;
    return <div className="entry-list">{items.map(entry => <article className="entry" key={entry.id}>
      <div><strong>{entry.title}</strong><div className="metadata"><Tag>{catalog[entry.kind]?.label}</Tag>{entry.date} {entry.properties.status && <Tag>{entry.properties.status}</Tag>}{entry.properties.visibility === "public" && <Tag color="purple">已标记公开</Tag>}</div>
        {entry.body && <p>{entry.body}</p>}
        <div className="metadata">{catalog[entry.kind]?.fields.filter(field => field.key !== "status" && entry.properties[field.key]).map(field => {
          const value = entry.properties[field.key];
          const relation = linkedKinds[entry.kind + "." + field.key];
          return <span key={field.key}>{field.label} · {relation ? value.split(",").map((id, index) => {
            const target = entriesById.get(id);
            return target?.kind === relation ? <Button key={id + index} type="link" size="small" onClick={() => setDetailId(id)}>{target.title}</Button> : <Tag key={id + index}>记录不可用</Tag>;
          }) : value}</span>;
        })}</div>
        {entry.attachments?.map(file => <div key={file.id}><a href={api + "/attachments/" + file.id}>{file.filename}</a></div>)}
      </div>
      <Space wrap>
        {attachmentsEnabled && <label className="upload">添加附件<input type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,application/pdf" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void action(() => upload(entry, file));
        }} /></label>}
        {entry.kind === "task" && entry.properties.status !== "已完成" && <Button size="small" onClick={() => void action(async () => {
          await request("/records/" + entry.id, "PUT", {...entry, properties: {...entry.properties, status: "已完成", completedOn: today}});
          await refresh();
        })}>完成</Button>}
        {entry.kind === "task" && entry.properties.status !== "已完成" && <Button size="small" onClick={() => void action(async () => {
          const tomorrow = new Date();
          tomorrow.setDate(tomorrow.getDate() + 1);
          await request("/records/" + entry.id, "PUT", {...entry, date: localDate(tomorrow), properties: {...entry.properties, deferred: String((Number(entry.properties.deferred) || 0) + 1)}});
          await refresh();
        })}>移到明天</Button>}
        {entry.kind === "task" && entry.id && <Button size="small" loading={scheduling === entry.id} onClick={() => void addTaskToSchedule(entry)}>
          {scheduledByTask.has(entry.id) ? "查看日程" : "加入日程"}
        </Button>}
        {entry.kind === "habit" && <Button size="small" onClick={() => void action(() => updateProperty(entry, "done", String((Number(entry.properties.done) || 0) + 1)))}>打卡</Button>}
        {entry.kind === "card" && <Button size="small" onClick={() => void action(() => {
          const next = new Date();
          next.setDate(next.getDate() + 3);
          return updateProperty(entry, "due", localDate(next));
        })}>已复习</Button>}
        {entry.kind === "inspiration" && <Button size="small" onClick={() => openEditor("task", {
          kind: "task", title: entry.title, body: entry.body, date: today, version: 0, properties: {source: entry.id ?? ""},
        })}>转为任务</Button>}
        {(entry.kind === "task" || entry.kind === "event") && <>
          <Button size="small" onClick={() => logActivity(entry, "climb_session")}>记训练</Button>
          <Button size="small" onClick={() => logActivity(entry, "study")}>记学习</Button>
        </>}
        {(entry.kind === "climb_session" || entry.kind === "climb_route") && <Button size="small" onClick={() => logAttempt(entry)}>记尝试</Button>}
        {(entry.kind === "study" || entry.kind === "climb_session") && <Button size="small" onClick={() => openEditor("journal", {
          kind: "journal", title: entry.title, date: today, body: "", version: 0,
          properties: {[entry.kind === "study" ? "study" : "session"]: entry.id ?? "", goal: entry.properties.goal ?? ""},
        })}>记日记</Button>}
        <Button size="small" onClick={() => setDetailId(entry.id)}>查看关联</Button>
        <Button size="small" onClick={() => openEditor(entry.kind, entry)}>编辑</Button>
        <Popconfirm title="移到回收站？" onConfirm={() => action(async () => { await request("/records/" + entry.id, "DELETE"); await refresh(); })}><Button size="small" danger>删除</Button></Popconfirm>
      </Space>
    </article>)}</div>;
  }

  return <div className="shell">
    {holder}
    <aside className="sidebar">
      <button type="button" className="brand brand-button" onClick={() => {setPage("profile"); setSearch("");}} aria-label="个人空间，编辑头像">
        <span className="brand-mark">{profileImages.avatar ? <img src={profileImages.avatar} alt="" /> : "✦"}</span><span>个人空间</span>
      </button>
      <nav aria-label="主导航">{groups.map(item => <button type="button" key={item.id} className={page === item.id ? "active" : ""} aria-current={page === item.id ? "page" : undefined} onClick={() => {
        setPage(item.id);
        setSearch("");
        setEventDate("");
        setPeriod("全部");
        if (item.kinds[0]) setKind(item.kinds[0]);
      }}><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}</nav>
      <Button className="logout" onClick={() => void action(async () => {
        await request("/auth/logout", "POST");
        setUser(null); setEntries([]); setTrash([]); setFeed(""); setSearch(""); setPage("today"); setEditing(undefined); setDetailId(undefined); setTimerStarted(undefined); setProfileImages({});
      })}>退出登录</Button>
    </aside>
    <main className="workspace">
      <header className="toolbar"><Input.Search allowClear aria-label="搜索记录" placeholder="搜索记录" value={search} onChange={event => setSearch(event.target.value)} />
        <Button type="primary" onClick={() => openEditor(group.kinds.length ? kind : "task")}>＋ 新建</Button></header>
      {error && <Alert showIcon type="error" message={error} action={<Button onClick={() => void action(refresh)}>重试</Button>} />}
      {search.trim() ? <Card title="搜索结果">{renderEntries(matches)}</Card> : <>
        <div className="page-heading"><h1>{group.label}</h1>{page === "today" && <p>{new Intl.DateTimeFormat("zh-CN", { dateStyle: "full" }).format(new Date())}</p>}</div>
        {page === "today" && <div className="stats">{stats.map(stat => <Card key={stat.label} className="stat"><span>{stat.label}</span><div>{stat.value}<small>{stat.note}</small></div></Card>)}</div>}
        {page === "today" && overdueTasks.length > 0 && <Card className="attention" title="逾期任务">{renderEntries(overdueTasks)}</Card>}
        {page === "today" && <div className="today-grid">
          <div className="dashboard-stack">
            <Card title="今日日程" extra={<Button onClick={() => openEditor("event")}>添加日程</Button>}>{renderEntries(todayEvents)}</Card>
            <Card title={`今日任务（${todayTasks.filter(task => task.properties.status === "已完成").length}/${todayTasks.length}）`} extra={<Button onClick={() => openEditor("task")}>添加任务</Button>}>{renderEntries(todayTasks)}</Card>
          </div>
          <div className="dashboard-stack">
            <Card title="快速记录"><div className="quick">{["inspiration", "journal", "climb_session", "study"].map(type => <Button key={type} onClick={() => openEditor(type)}>{catalog[type].label}</Button>)}</div></Card>
            <Card title="到期复习">{renderEntries(dueCards)}</Card>
          </div>
        </div>}
        {page === "reports" && <Reports entries={entries} onReview={openReview} onOpen={entry => setDetailId(entry.id)} />}
        {page === "climbing" && <ClimbingTrends entries={entries} onOpen={entry => setDetailId(entry.id)} />}
        {group.kinds.length > 0 && <Card>
          {page === "wardrobe" && <Tabs activeKey={wardrobeTabs[0]} onChange={setKind} items={[{key: "garment", label: "穿搭"}, {key: "beauty_product", label: "美妆"}]} />}
          <Tabs activeKey={kind} onChange={setKind} items={(page === "wardrobe" ? wardrobeTabs : group.kinds).map(type => ({key: type, label: catalog[type].label}))} />
          {kind === "study" && <Space wrap>
            {timerStarted === undefined ? <Button onClick={() => {const now = Date.now(); setTimerNow(now); setTimerStarted(now);}}>开始学习计时</Button> : <>
              <span>{Math.floor((timerNow - timerStarted) / 1000)} 秒</span>
              <Button onClick={() => {
                openEditor("study", {kind:"study", title:"", body:"", date:today, version:0, properties:{minutes:String(Math.max(1, Math.round((Date.now() - timerStarted) / 60_000)))}});
                setTimerStarted(undefined);
              }}>结束并填写记录</Button>
              <Button onClick={() => setTimerStarted(undefined)}>取消计时</Button>
            </>}
          </Space>}
          {kind === "goal" && <Select value={period} onChange={setPeriod} options={["全部", "年度", "季度", "月度", "周", "日"].map(value => ({value, label:value}))} />}
          {kind === "event" && <><Calendar fullscreen={false} onSelect={date => setEventDate(date.format("YYYY-MM-DD"))} /><Space><Tag>{eventDate || "全部日期"}</Tag><Button onClick={() => setEventDate("")}>查看全部</Button></Space></>}
          {renderEntries(entries.filter(entry => entry.kind === kind && (kind !== "goal" || period === "全部" || entry.properties.period === period) && (kind !== "event" || !eventDate || occursOn(entry, eventDate))))}
        </Card>}
        {page === "people" && <PeopleSearch request={request} />}
        {page === "profile" && <div className="profile-page"><ProfileEditor request={request} images={profileImages}
          onImageChange={(slot, present) => setProfileImages(current => ({
            ...current, [slot]: present ? api + "/profile/images/" + slot + "?v=" + Date.now() : undefined,
          }))} /></div>}
        {page === "settings" && <div className="settings-grid">
          <Card title="数据与订阅"><Space wrap><Button href={api + "/export"}>导出 JSON</Button><Button href={api + "/calendar/export.ics"}>下载 ICS</Button></Space>
            <p>JSON 导入为新增副本。{attachmentsEnabled ? "文件附件随服务器备份单独保存。" : "当前部署未启用附件上传。"}</p>
            <label className="upload">导入 JSON<input type="file" accept=".json,application/json" onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void action(async () => {
                if (file.size > 8 * 1024 * 1024) throw new Error("导入文件不能超过 8 MB");
                const result = await request<{imported: number}>("/import", "POST", JSON.parse(await file.text()));
                await refresh();
                notice.success("已导入 " + result.imported + " 条记录");
              });
            }} /></label>
            <p>只读订阅只包含标记为允许订阅的日程。</p>
            <label><input type="checkbox" checked={includeTitles} onChange={event => setIncludeTitles(event.target.checked)} /> 在订阅中显示日程标题</label>
            <div className="actions"><Button onClick={() => void action(async () => {
              const result = await request<{path: string}>("/calendar/subscription", "POST", {includeTitles});
              setFeed(location.origin + result.path);
            })}>生成或更新链接</Button><Button danger onClick={() => void action(async () => {
              await request("/calendar/subscription", "DELETE"); setFeed(""); notice.success("订阅已撤销");
            })}>撤销订阅</Button></div>
            {feed && <Input aria-label="日历订阅链接" readOnly value={feed} onFocus={event => event.target.select()} />}
          </Card>
          <Card title="回收站">{trash.length ? trash.map(entry => <div className="entry" key={entry.id}><span>{entry.title}</span><Button onClick={() => void action(async () => { await request("/records/" + entry.id + "/restore", "POST"); await refresh(); })}>恢复</Button></div>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="回收站为空" />}</Card>
        </div>}
      </>}
    </main>
    <Modal title={detail?.title} open={!!detail} onCancel={() => setDetailId(undefined)} footer={null}>
      {detail && <>
        <div className="metadata"><Tag>{catalog[detail.kind]?.label}</Tag>{detail.date}</div>
        {detail.body && <p className="record-body">{detail.body}</p>}
        <Space wrap className="actions">
          <Button onClick={() => {setDetailId(undefined); openEditor(detail.kind, detail);}}>编辑记录</Button>
          {detail.kind === "goal" && <Button type="primary" onClick={() => {
            setDetailId(undefined);
            openEditor("task", {kind: "task", title: "", date: today, body: "", version: 0, properties: {goal: detail.id ?? ""}});
          }}>添加关联任务</Button>}
          {(detail.kind === "climb_route" || detail.kind === "climb_session") &&
            <Button type="primary" onClick={() => {setDetailId(undefined); logAttempt(detail);}}>记尝试</Button>}
        </Space>
        <h3>关联记录</h3>
        {direct.length || contributors.length ? [...direct, ...contributors].map(entry => <div className="entry" key={entry.id}>
          <Button type="link" onClick={() => setDetailId(entry.id)}>{entry.title}</Button>
          <div className="metadata"><Tag>{catalog[entry.kind]?.label}</Tag>{entry.date}
            {entry.kind === "climb_attempt" && <span>{entry.properties.tries || "1"} 次 · {entry.properties.result}</span>}</div>
        </div>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无关联记录" />}
      </>}
    </Modal>
    <Modal forceRender title={editing ? (editing.id ? "编辑" : "新建") + catalog[editing.kind].label : ""} open={!!editing} onCancel={() => setEditing(undefined)} onOk={() => form.submit()} okText="保存" cancelText="取消" confirmLoading={saving}>
      <Form form={form} layout="vertical" onFinish={save} requiredMark={false}>
        <Form.Item name="title" label="标题" rules={[{required:true, whitespace:true}]}><Input maxLength={200} /></Form.Item>
        {editing?.kind !== "event" && <Form.Item name="date" label="日期"><Input type="date" /></Form.Item>}
        {editing && catalog[editing.kind].fields.filter(field => !(editing.kind === "event" && field.key === "task")).map(field => {
          if (field.key === "start" || field.key === "end") return <Form.Item key={field.key} noStyle shouldUpdate>
            {({getFieldValue}) => <Form.Item name={["properties", field.key]} label={field.label} rules={[{required: true}]}><Input type={getFieldValue(["properties", "allDay"]) === "是" ? "date" : "datetime-local"} /></Form.Item>}
          </Form.Item>;
          const relation = linkedKinds[editing.kind + "." + field.key];
          if (relation) {
            const multiple = field.key === "items" || (editing.kind === "event" && field.key === "goal");
            const options = entries.filter(entry => entry.kind === relation && entry.id !== editing.id).map(entry => ({ value: entry.id!, label: entry.title }));
            return <Form.Item key={field.key} name={["properties", field.key]} label={field.label}
              getValueProps={multiple ? (value?: string) => ({value: value ? value.split(",") : []}) : undefined}
              getValueFromEvent={multiple ? (values: string[]) => values.join(",") : undefined}>
              <Select allowClear showSearch optionFilterProp="label" mode={multiple ? "multiple" : undefined} maxCount={multiple ? 30 : undefined} options={options} onChange={(id: string | undefined) => {
                if (editing.kind !== "climb_attempt" || field.key !== "route" || !id) return;
                const route = entriesById.get(id);
                if (!route) return;
                if (!form.getFieldValue("title")) form.setFieldValue("title", route.title);
                form.setFieldValue(["properties", "discipline"], route.properties.discipline);
                form.setFieldValue(["properties", "grade"], route.properties.grade);
              }} />
            </Form.Item>;
          }
          return <Form.Item key={field.key} name={["properties", field.key]} label={field.label}>{field.options
            ? <Select allowClear options={field.options.map(value => ({value, label: value}))} />
            : <Input type={field.type || "text"} />}</Form.Item>;
        })}
        <Form.Item name="body" label={editing?.kind === "review" ? "本周发现" : "内容"}><Input.TextArea rows={4} maxLength={15000} /></Form.Item>
        <Form.Item name={["properties", "visibility"]} label="记录可见性"
          getValueProps={(value?: string) => ({value: value === "public" ? "public" : "private"})}
          extra="公开后，开启公开主页时，任何访客都能看到这条记录的标题、日期和正文。关联记录、附件和其他字段保持私密。">
          <Select options={[{label: "仅自己可见", value: "private"}, {label: "在公开主页展示", value: "public"}]} />
        </Form.Item>
      </Form>
    </Modal>
  </div>;
}

const publicHandle = /^\/u\/([a-z0-9_-]+)\/?$/.exec(location.pathname)?.[1];
createRoot(document.getElementById("root")!).render(<ConfigProvider locale={zhCN} theme={{
  token: {colorPrimary:"#6750a4", colorInfo:"#6750a4", colorText:"#272433", colorBgLayout:"#f7f5fc", colorBorder:"#e4dfee", borderRadius:10, fontSize:16, fontFamily:"Inter, PingFang SC, Microsoft YaHei, system-ui, sans-serif"},
}}>{publicHandle ? <PublicSpace request={request} handle={publicHandle} /> : <App />}</ConfigProvider>);
