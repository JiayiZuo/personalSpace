import { Button, Input } from "antd";
import { ConfirmDelete } from "./confirm-delete";
import { plainText } from "./formatted-text";
import { usePreferences } from "./preferences";

const columns = ["日语", "罗马音", "意思"] as const;
type Row = [string, string, string];

function readRows(value: string): Row[] {
  return value.split(/\r?\n/).map(line => {
    const [japanese = "", romanization = "", ...meaning] = line.split("\t");
    return [japanese, romanization, meaning.join(" ")];
  });
}

export function VocabularyTable({value = "", onChange}: {value?: string; onChange?: (value: string) => void}) {
  const {t} = usePreferences();
  const rows = readRows(plainText(value));
  const visible = onChange ? rows : rows.filter(row => row.some(value => value.trim()));
  function update(next: Row[]) {
    onChange?.(next.map(row => row.join("\t")).join("\n"));
  }

  if (!visible.length) return null;
  return <div className="vocabulary-table-wrap">
    <table className="vocabulary-table">
      <thead><tr>{columns.map(column => <th key={column} scope="col">{t(column)}</th>)}</tr></thead>
      <tbody>{visible.map((row, index) => <tr key={index}>
        {columns.map((column, cell) => <td key={column}>
          {onChange ? <Input value={row[cell]} aria-label={t(column) + " " + (index + 1)} onChange={event => {
            const updated: Row = [...row];
            updated[cell] = event.target.value.replace(/[\t\r\n]+/g, " ");
            update(rows.map((current, i) => i === index ? updated : current));
          }} /> : row[cell]}
          {onChange && cell === 2 && rows.length > 1 && <ConfirmDelete title="移除这一行？" description={row[0]} onConfirm={() => update(rows.filter((_, i) => i !== index))}>
            <Button size="small" danger className="vocabulary-remove">{t("移除这一行")}</Button>
          </ConfirmDelete>}
        </td>)}
      </tr>)}</tbody>
    </table>
    {onChange && <Button size="small" onClick={() => update([...rows, ["", "", ""]])}>{t("添加一行")}</Button>}
  </div>;
}
