import { Alert, Button, Card, Checkbox, Empty, Form, Input, Space, Spin, Tag } from "antd";
import { useEffect, useState } from "react";
import { catalog } from "./catalog";
import { usePreferences } from "./preferences";
import { ConfirmDelete } from "./confirm-delete";
import { FormattedInput, FormattedText } from "./formatted-text";
import { ReviewTableBody } from "./review-table";

export type Request = <T>(path: string, method?: string, data?: unknown) => Promise<T>;
type Profile = {handle: string; displayName: string; bio: string; location: string; discoverable: boolean};
export type ImageSlot = "avatar" | "cover";
export type ProfileImages = Record<ImageSlot, boolean>;
type Feed = {profile: Profile; images: ProfileImages; records: {kind: string; title: string; date: string; body: string}[]};
const spacePath = (handle: string) => "/u/" + encodeURIComponent(handle);

type Images = Partial<Record<ImageSlot, string>>;

function ProfileHeader({images}: {images: Images}) {
  const {t} = usePreferences();
  return <div className="profile-header">
    <div className="profile-cover">{images.cover && <img src={images.cover} alt="" />}</div>
    <span className="profile-avatar">{images.avatar ? <img src={images.avatar} alt={t("头像")} /> : <span aria-hidden="true">✦</span>}</span>
  </div>;
}

export function ProfileEditor({request, images, onImageChange}: {
  request: Request; images: Images; onImageChange: (slot: ImageSlot, present: boolean) => void;
}) {
  const {t} = usePreferences();
  const [form] = Form.useForm<Profile>();
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyImage, setBusyImage] = useState<ImageSlot>();
  const [imageError, setImageError] = useState("");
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

  async function changeImage(slot: ImageSlot, file?: File) {
    setImageError("");
    if (file && file.size > (slot === "avatar" ? 512 * 1024 : 2 * 1024 * 1024)) {
      setImageError(slot === "avatar" ? "头像最大 512 KB" : "壁纸最大 2 MB");
      return;
    }
    setBusyImage(slot);
    try {
      const response = await fetch("/api/v1/profile/images/" + slot, {method: file ? "PUT" : "DELETE", body: file});
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.message ?? "图片操作失败");
      onImageChange(slot, !!file);
    } catch (err) { setImageError((err as Error).message); }
    finally { setBusyImage(undefined); }
  }

  return <Card title={t("我的资料")}>
    <ProfileHeader images={images} />
    <div className="profile-image-controls">
      {(["avatar", "cover"] as const).map(slot => {
        const label = slot === "avatar" ? "头像" : "顶部壁纸";
        return <Space key={slot} wrap>
          <label className="upload">{busyImage === slot ? t("处理中…") : t(images[slot] ? "更换" : "上传") + " " + t(label)}
            <input type="file" accept="image/jpeg,image/png" aria-label={t("上传") + " " + t(label)} disabled={!!busyImage} onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void changeImage(slot, file);
            }} />
          </label>
          {images[slot] && <ConfirmDelete title="移除这张图片？" description={t(label)} onConfirm={() => changeImage(slot)}>
            <Button size="small" danger disabled={!!busyImage}>{t("移除")} {t(label)}</Button>
          </ConfirmDelete>}
        </Space>;
      })}
    </div>
    <p className="metadata">{t("支持 JPEG、PNG。头像最大 512 KB，壁纸最大 2 MB。")}</p>
    {imageError && <Alert type="error" showIcon message={t(imageError)} />}
    {error && <Alert type="error" showIcon message={t(error)} />}
    {saved && <Alert type="success" showIcon message={t("个人资料已保存")} />}
    <Form form={form} layout="vertical" onFinish={save} disabled={!profile || saving}>
      <Form.Item name="displayName" label={t("昵称")} rules={[{required: true, whitespace: true}]}><Input maxLength={60} autoComplete="nickname" /></Form.Item>
      <Form.Item name="handle" label={t("用户名")} rules={[{required: true, pattern: /^[a-z0-9][a-z0-9_-]{2,23}$/i, message: t("输入 3–24 位字母、数字、下划线或连字符，以字母或数字开头")}]}>
        <Input maxLength={24} autoComplete="off" />
      </Form.Item>
      <Form.Item name="location" label={t("地区（选填）")}><Input maxLength={80} /></Form.Item>
      <Form.Item name="bio" label={t("个人简介（选填）")}><FormattedInput rows={3} maxLength={500} storedCharacters={500} /></Form.Item>
      <Form.Item name="discoverable" valuePropName="checked"
        extra={t("开启后，个人资料、头像和壁纸会展示在公开主页，用户也能搜索到你。登录邮箱保持私密，已公开的记录也会显示在主页。")}>
        <Checkbox>{t("开启公开主页和用户搜索")}</Checkbox>
      </Form.Item>
      <Space wrap>
        <Button type="primary" htmlType="submit" loading={saving}>{t("保存资料")}</Button>
        {profile?.discoverable && <Button href={spacePath(profile.handle)} target="_blank" rel="noreferrer">{t("查看我的公开主页")}</Button>}
      </Space>
    </Form>
  </Card>;
}

export function PeopleSearch({request}: {request: Request}) {
  const {t} = usePreferences();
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
  return <Card title={t("搜索用户")}>
    <Form layout="inline" onFinish={({query}) => void search(query)}>
      <Form.Item name="query" rules={[{required: true, whitespace: true}]}><Input placeholder={t("昵称或用户名")} aria-label={t("昵称或用户名")} maxLength={60} /></Form.Item>
      <Button type="primary" htmlType="submit" loading={pending}>{t("搜索")}</Button>
    </Form>
    {error && <Alert type="error" showIcon message={t(error)} />}
    {results?.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("没有找到公开资料")} />}
    {results?.map(person => <article className="entry" key={person.handle}>
      <div><strong>{person.displayName}</strong><div className="metadata">@{person.handle}{person.location && <span>{person.location}</span>}</div>{person.bio && <p className="record-body"><FormattedText value={person.bio} /></p>}</div>
      <Button href={spacePath(person.handle)} target="_blank" rel="noreferrer">{t("查看空间")}</Button>
    </article>)}
  </Card>;
}

export function PublicSpace({request, handle}: {request: Request; handle: string}) {
  const {t} = usePreferences();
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
    <Button href="/">{t("个人空间")}</Button>
    {error ? <Alert type="warning" showIcon message={t("此空间未公开或暂时不可访问")} />
      : !feed ? <Spin /> : <>
        <ProfileHeader images={{
          avatar: feed.images?.avatar ? "/api/v1/spaces/" + encodeURIComponent(handle) + "/images/avatar" : undefined,
          cover: feed.images?.cover ? "/api/v1/spaces/" + encodeURIComponent(handle) + "/images/cover" : undefined,
        }} />
        <div className="page-heading">
          <h1>{feed.profile.displayName}</h1>
          <div className="metadata">@{feed.profile.handle}{feed.profile.location && <span>{feed.profile.location}</span>}</div>
          {feed.profile.bio && <p className="record-body"><FormattedText value={feed.profile.bio} /></p>}
        </div>
        <Card title={t("公开记录")}>
          {feed.records.length ? feed.records.map((record, index) => <article className="entry" key={index}>
            <div><strong>{record.title}</strong><div className="metadata"><Tag>{t(catalog[record.kind]?.label ?? "记录")}</Tag>{record.date}</div>
            {record.body && (record.kind === "card" ? <ReviewTableBody value={record.body} /> : <p className="record-body"><FormattedText value={record.body} /></p>)}</div>
          </article>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无公开记录")} />}
        </Card>
      </>}
  </main>;
}
