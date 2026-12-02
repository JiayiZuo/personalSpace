import { Alert, Button, Card, Checkbox, Empty, Form, Input, Space, Spin, Tag } from "antd";
import { useEffect, useState } from "react";
import { catalog } from "./catalog";

export type Request = <T>(path: string, method?: string, data?: unknown) => Promise<T>;
type Profile = {handle: string; displayName: string; bio: string; location: string; discoverable: boolean};
type Feed = {profile: Profile; records: {kind: string; title: string; date: string; body: string}[]};
const spacePath = (handle: string) => "/u/" + encodeURIComponent(handle);

export function ProfileEditor({request}: {request: Request}) {
  const [form] = Form.useForm<Profile>();
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    request<Profile>("/profile").then(data => {
      if (active) { form.setFieldsValue(data); setProfile(data); }
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [form, request]);

  async function save(values: Profile) {
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const updated = await request<Profile>("/profile", "PUT", {...values, discoverable: values.discoverable === true});
      form.setFieldsValue(updated);
      setProfile(updated);
      setSaved(true);
    } catch (err) { setError((err as Error).message); }
    finally { setSaving(false); }
  }

  return <Card title="我的资料">
    {error && <Alert type="error" showIcon message={error} />}
    {saved && <Alert type="success" showIcon message="个人资料已保存" />}
    <Form form={form} layout="vertical" onFinish={save} disabled={!profile || saving}>
      <Form.Item name="displayName" label="昵称" rules={[{required: true, whitespace: true}]}><Input maxLength={60} autoComplete="nickname" /></Form.Item>
      <Form.Item name="handle" label="用户名" rules={[{required: true, pattern: /^[a-z0-9][a-z0-9_-]{2,23}$/i, message: "输入 3–24 位字母、数字、下划线或连字符，以字母或数字开头"}]}>
        <Input maxLength={24} autoComplete="off" />
      </Form.Item>
      <Form.Item name="location" label="地区（选填）"><Input maxLength={80} /></Form.Item>
      <Form.Item name="bio" label="个人简介（选填）"><Input.TextArea rows={3} maxLength={500} /></Form.Item>
      <Form.Item name="discoverable" valuePropName="checked"
        extra="开启后，这些资料会出现在用户搜索和公开主页。登录邮箱保持私密，已公开的记录也会显示在主页。">
        <Checkbox>开启公开主页和用户搜索</Checkbox>
      </Form.Item>
      <Space wrap>
        <Button type="primary" htmlType="submit" loading={saving}>保存资料</Button>
        {profile?.discoverable && <Button href={spacePath(profile.handle)} target="_blank" rel="noreferrer">查看我的公开主页</Button>}
      </Space>
    </Form>
  </Card>;
}

export function PeopleSearch({request}: {request: Request}) {
  const [results, setResults] = useState<Profile[]>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function search(query: string) {
    if (pending) return;
    setPending(true);
    setError("");
    setResults(undefined);
    try { setResults(await request<Profile[]>("/people?q=" + encodeURIComponent(query.trim()))); }
    catch (err) { setError((err as Error).message); }
    finally { setPending(false); }
  }
  return <Card title="搜索用户">
    <Form layout="inline" onFinish={({query}) => void search(query)}>
      <Form.Item name="query" rules={[{required: true, whitespace: true}]}><Input placeholder="昵称或用户名" aria-label="昵称或用户名" maxLength={60} /></Form.Item>
      <Button type="primary" htmlType="submit" loading={pending}>搜索</Button>
    </Form>
    {error && <Alert type="error" showIcon message={error} />}
    {results?.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有找到公开资料" />}
    {results?.map(person => <article className="entry" key={person.handle}>
      <div><strong>{person.displayName}</strong><div className="metadata">@{person.handle}{person.location && <span>{person.location}</span>}</div>{person.bio && <p>{person.bio}</p>}</div>
      <Button href={spacePath(person.handle)} target="_blank" rel="noreferrer">查看空间</Button>
    </article>)}
  </Card>;
}

export function PublicSpace({request, handle}: {request: Request; handle: string}) {
  const [feed, setFeed] = useState<Feed>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    request<Feed>("/spaces/" + encodeURIComponent(handle)).then(data => {
      if (active) setFeed(data);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [handle, request]);
  return <main className="workspace public-space">
    <Button href="/">个人空间</Button>
    {error ? <Alert type="warning" showIcon message="此空间未公开或暂时不可访问" />
      : !feed ? <Spin /> : <>
        <div className="page-heading">
          <h1>{feed.profile.displayName}</h1>
          <div className="metadata">@{feed.profile.handle}{feed.profile.location && <span>{feed.profile.location}</span>}</div>
          {feed.profile.bio && <p className="record-body">{feed.profile.bio}</p>}
        </div>
        <Card title="公开记录">
          {feed.records.length ? feed.records.map((record, index) => <article className="entry" key={index}>
            <div><strong>{record.title}</strong><div className="metadata"><Tag>{catalog[record.kind]?.label ?? "记录"}</Tag>{record.date}</div>
            {record.body && <p>{record.body}</p>}</div>
          </article>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无公开记录" />}
        </Card>
      </>}
  </main>;
}
