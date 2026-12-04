import { Button, Input, Tag } from "antd";
import { ConfirmDelete } from "./confirm-delete";
import { readGradeCounts } from "./activity";
import { usePreferences } from "./preferences";

export function GradeCountsField({value, onChange}: {value?: string; onChange?: (value: string) => void}) {
  const {t} = usePreferences();
  const rows = readGradeCounts(value);
  return <div className="grade-count-fields">
    {rows.map((row, index) => <div className="grade-count-row" key={index}>
      <Input value={row.grade} placeholder="V3 / 5.11a" aria-label={t("等级") + " " + (index + 1)} maxLength={12}
        onChange={event => onChange?.(JSON.stringify(rows.map((item, i) => i === index ? {...item, grade: event.target.value} : item)))} />
      <Input value={row.count} type="number" min={0} step={1} placeholder={t("完攀线路数")} aria-label={t("完攀线路数") + " " + (index + 1)}
        onChange={event => onChange?.(JSON.stringify(rows.map((item, i) => i === index ? {...item, count: event.target.value} : item)))} />
      <ConfirmDelete title="移除这一行？" description={row.grade} onConfirm={() => onChange?.(JSON.stringify(rows.filter((_, i) => i !== index)))}>
        <Button danger>{t("移除")}</Button>
      </ConfirmDelete>
    </div>)}
    <Button size="small" disabled={rows.length >= 100}
      onClick={() => onChange?.(JSON.stringify([...rows, {grade: "", count: ""}]))}>{t("添加等级")}</Button>
  </div>;
}

export function GradeCountTags({value}: {value?: string}) {
  const {t} = usePreferences();
  const rows = readGradeCounts(value).filter(row => row.grade.trim() && row.count.trim());
  if (!rows.length) return null;
  return <div className="metadata"><span>{t("按等级记录完攀数")}</span>{rows.map((row, index) =>
    <Tag key={index}>{row.grade} · {row.count}</Tag>)}</div>;
}
