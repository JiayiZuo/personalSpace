import { Alert, Button, Card, ConfigProvider, Form, Select, Space } from "antd";
import enUS from "antd/locale/en_US";
import frFR from "antd/locale/fr_FR";
import jaJP from "antd/locale/ja_JP";
import zhCN from "antd/locale/zh_CN";
import zhTW from "antd/locale/zh_TW";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { translate } from "./translations";

const palettes = {
  purple: ["#6750a4", "#f7f5fc", "#eee7fb", "#e4dfee", "#b9a7e6", "#503688"],
  blue: ["#2e6090", "#f2f8fd", "#e2effc", "#d7e5f2", "#a5c8ed", "#1f507b"],
  yellow: ["#775b16", "#fff9ea", "#fbefce", "#ede2c6", "#e9ce83", "#63480c"],
  green: ["#2e6c50", "#f0f8f3", "#dff2e5", "#d1e6d9", "#a2d4b5", "#22553e"],
} as const;
type Theme = keyof typeof palettes;
const locales = {"zh-CN": zhCN, "zh-TW": zhTW, en: enUS, fr: frFR, ja: jaJP};
export type Language = keyof typeof locales;
export type Preferences = {theme: Theme; timezone: string; language: Language};
const languageOptions = [
  {value: "zh-CN", label: "简体中文"}, {value: "zh-TW", label: "繁體中文"},
  {value: "en", label: "English"}, {value: "fr", label: "Français"}, {value: "ja", label: "日本語"},
];
const themeLabels = {purple: "淡紫色", blue: "淡蓝色", yellow: "淡黄色", green: "淡绿色"};
export function defaultPreferences(): Preferences {
  return {theme: "purple", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", language: "zh-CN"};
}

const PreferencesContext = createContext({
  preferences: defaultPreferences(), apply: (_: Preferences) => {},
  t: (value: string) => value,
});
export const usePreferences = () => useContext(PreferencesContext);

export function PreferencesProvider({children}: {children: ReactNode}) {
  const [preferences, apply] = useState(defaultPreferences);
  const [primary, background, soft, border, accent, strong] = palettes[preferences.theme];
  useEffect(() => {
    const root = document.documentElement;
    root.lang = preferences.language;
    for (const [name, value] of Object.entries({primary, background, soft, border, accent, strong})) {
      root.style.setProperty("--theme-" + name, value);
    }
  }, [preferences.language, primary, background, soft, border, accent, strong]);
  const t = (value: string) => translate(preferences.language, value);
  return <PreferencesContext.Provider value={{preferences, apply, t}}>
    <ConfigProvider locale={locales[preferences.language]} theme={{token: {
      colorPrimary: primary, colorInfo: primary, colorBgLayout: background, colorBorder: border,
      colorText: "#272433", borderRadius: 10, fontSize: 16,
      fontFamily: "Inter, PingFang SC, Microsoft YaHei, system-ui, sans-serif",
    }}}>{children}</ConfigProvider>
  </PreferencesContext.Provider>;
}

type Save = (value: Preferences) => Promise<void>;

export function ThemePicker({save}: {save: Save}) {
  const {preferences, t} = usePreferences();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return <Card title={t("主题色")} className="theme-card">
    {error && <Alert type="error" message={error} showIcon />}
    <Space wrap>{(Object.keys(palettes) as Theme[]).map(theme =>
      <Button key={theme} disabled={pending} aria-pressed={preferences.theme === theme}
        type={preferences.theme === theme ? "primary" : "default"}
        onClick={() => {
          setPending(true); setError("");
          void save({...preferences, theme}).catch(err => setError(t(err.message))).finally(() => setPending(false));
        }}><span className="theme-swatch" style={{background: palettes[theme][2]}} />{t(themeLabels[theme])}</Button>
    )}</Space>
  </Card>;
}

export function RegionalSettings({save}: {save: Save}) {
  const {preferences, t} = usePreferences();
  const [form] = Form.useForm<Pick<Preferences, "timezone" | "language">>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => form.setFieldsValue({timezone: preferences.timezone, language: preferences.language}), [form, preferences.timezone, preferences.language]);
  const zones = [...new Set(["UTC", preferences.timezone, ...Intl.supportedValuesOf("timeZone")])];
  return <Card title={t("时区与语言")}>
    {error && <Alert type="error" message={error} showIcon />}
    {saved && <Alert type="success" message={t("偏好设置已保存")} showIcon />}
    <Form form={form} layout="vertical" onFinish={value => {
      setError(""); setPending(true); setSaved(false);
      void save({...preferences, ...value}).then(() => setSaved(true)).catch(err => setError(t(err.message))).finally(() => setPending(false));
    }}>
      <Form.Item name="timezone" label={t("时区")} rules={[{required: true}]}>
        <Select showSearch options={zones.map(value => ({value, label: value}))} />
      </Form.Item>
      <Form.Item name="language" label={t("语言")} rules={[{required: true}]}>
        <Select options={languageOptions} />
      </Form.Item>
      <Button type="primary" htmlType="submit" loading={pending}>{t("保存设置")}</Button>
    </Form>
  </Card>;
}
