import { Button, Input, Space } from "antd";
import { createContext, type ReactNode, useContext, useRef, useState } from "react";
import { usePreferences } from "./preferences";

const prefix = "@personal-space:text:1@";
const hexColor = /^#[0-9a-f]{6}$/i;
type Run = {text: string; bold?: boolean; italic?: boolean; color?: string};
type Format = Omit<Run, "text">;
type ApplyFormat = (change: Format | ((selected: Run[]) => Format)) => void;
const SharedToolbar = createContext<((apply: ApplyFormat) => void) | null>(null);

function FormatToolbar({apply, disabled = false}: {apply: ApplyFormat; disabled?: boolean}) {
  const {t} = usePreferences();
  const [color, setColor] = useState("#fff199");
  return <Space wrap className="formatted-toolbar" onMouseDown={event => {
    if (event.target instanceof HTMLElement && event.target.closest("button")) event.preventDefault();
  }}>
    <Button disabled={disabled} size="small" onClick={() => apply(selected => ({bold: selected.every(run => run.bold) ? undefined : true}))}><strong>{t("加粗")}</strong></Button>
    <Button disabled={disabled} size="small" onClick={() => apply(selected => ({italic: selected.every(run => run.italic) ? undefined : true}))}><em>{t("斜体")}</em></Button>
    <input disabled={disabled} type="color" aria-label={t("高亮颜色")} value={color} onChange={event => setColor(event.target.value)} />
    <Button disabled={disabled} size="small" onClick={() => apply({color})}>{t("应用高亮")}</Button>
    <Button disabled={disabled} size="small" onClick={() => apply({bold: undefined, italic: undefined, color: undefined})}>{t("清除格式")}</Button>
  </Space>;
}

export function FormattedInputGroup({children}: {children: ReactNode}) {
  const [active, setActive] = useState<ApplyFormat>();
  return <SharedToolbar.Provider value={apply => setActive(() => apply)}>
    <div className="formatted-input-group">
      <FormatToolbar apply={change => active?.(change)} disabled={!active} />
      {children}
    </div>
  </SharedToolbar.Provider>;
}

function read(value: string): Run[] {
  if (value.startsWith(prefix)) {
    try {
      const runs: unknown = JSON.parse(value.slice(prefix.length));
      if (Array.isArray(runs) && runs.length && runs.every(run => run && typeof run.text === "string")) {
        return runs.map(run => ({
          text: run.text,
          bold: run.bold === true || undefined,
          italic: run.italic === true || undefined,
          color: typeof run.color === "string" && hexColor.test(run.color) ? run.color : undefined,
        }));
      }
    } catch { /* display legacy text literally */ }
  }
  return [{text: value}];
}

function encode(runs: Run[]) {
  const merged: Run[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const last = merged.at(-1);
    if (last && last.bold === run.bold && last.italic === run.italic && last.color === run.color) last.text += run.text;
    else merged.push({...run});
  }
  const text = merged.map(run => run.text).join("");
  return merged.some(run => run.bold || run.italic || run.color) || text.startsWith(prefix)
    ? prefix + JSON.stringify(merged) : text;
}

function slice(runs: Run[], start: number, end: number) {
  let offset = 0;
  return runs.flatMap(run => {
    const part = run.text.slice(Math.max(0, start - offset), Math.max(0, end - offset));
    offset += run.text.length;
    return part ? [{...run, text: part}] : [];
  });
}

export function plainText(value = "") {
  return read(value).map(run => run.text).join("");
}

export function FormattedText({value}: {value: string}) {
  return <>{read(value).map((run, index) => {
    const text = run.bold ? <strong>{run.text}</strong> : run.text;
    return <span key={index} style={run.color ? {
      backgroundColor: run.color,
      color: [0.299, 0.587, 0.114].reduce((sum, weight, channel) =>
        sum + weight * parseInt(run.color!.slice(1 + channel * 2, 3 + channel * 2), 16), 0) >= 150 ? "#111" : "#fff",
    } : undefined}>{run.italic ? <em>{text}</em> : text}</span>;
  })}</>;
}

export function FormattedInput({value = "", onChange, id, rows = 4, maxLength = 15000, storedCharacters}: {
  value?: string; onChange?: (value: string) => void; id?: string; rows?: number; maxLength?: number; storedCharacters?: number;
}) {
  const {t} = usePreferences();
  const setToolbarTarget = useContext(SharedToolbar);
  const selection = useRef({start: 0, end: 0});
  const input = useRef<HTMLTextAreaElement | null>(null);
  const applyLatest = useRef<ApplyFormat>(() => {});
  const toolbarTarget = useRef<ApplyFormat>(change => applyLatest.current(change));
  const [error, setError] = useState("");
  const runs = read(value);
  const text = runs.map(run => run.text).join("");

  function commit(next: Run[]) {
    const stored = encode(next);
    if ((storedCharacters && [...stored].length > storedCharacters) || new TextEncoder().encode(stored).length > 60000) {
      setError(t("内容太长，请缩短文字或减少格式。"));
      return;
    }
    setError("");
    onChange?.(stored);
  }

  applyLatest.current = change => {
    const field = input.current;
    if (!field?.isConnected) return;
    if (document.activeElement === field) {
      selection.current = {start: field.selectionStart, end: field.selectionEnd};
    }
    const {start, end} = selection.current;
    if (start === end) {
      setError(t("请先选中文字。"));
      field.focus({preventScroll: true});
      return;
    }
    const selected = slice(runs, start, end);
    const format = typeof change === "function" ? change(selected) : change;
    commit([...slice(runs, 0, start), ...selected.map(run => ({...run, ...format})), ...slice(runs, end, text.length)]);
    field.focus({preventScroll: true});
    field.setSelectionRange(start, end);
  };

  return <div className="formatted-input">
    {!setToolbarTarget && <FormatToolbar apply={toolbarTarget.current} />}
    <Input.TextArea id={id} rows={rows} maxLength={maxLength} value={text}
      onFocus={event => {
        input.current = event.currentTarget;
        setToolbarTarget?.(toolbarTarget.current);
      }}
      onBlur={event => { selection.current = {start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd}; }}
      onSelect={event => { selection.current = {start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd}; }}
      onChange={event => {
        const next = event.target.value;
        const caret = event.target.selectionStart;
        let start = 0;
        while (start < text.length && start < caret && text[start] === next[start]) start++;
        let oldEnd = text.length;
        let newEnd = next.length;
        while (oldEnd > start && newEnd > Math.max(start, caret) && text[oldEnd - 1] === next[newEnd - 1]) {
          oldEnd--;
          newEnd--;
        }
        const inherited = slice(runs, Math.max(0, start - 1), start)[0];
        commit([...slice(runs, 0, start), {...inherited, text: next.slice(start, newEnd)}, ...slice(runs, oldEnd, text.length)]);
      }} />
    {error && <div className="metadata" role="status">{error}</div>}
    {runs.some(run => run.bold || run.italic || run.color) && <div className="formatted-preview">
      <div className="metadata">{t("格式预览")}</div>
      <div className="record-body"><FormattedText value={value} /></div>
    </div>}
  </div>;
}
