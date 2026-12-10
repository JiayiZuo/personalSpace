import { Button, Input, InputNumber, Space } from "antd";
import { useState } from "react";
import { ConfirmDelete } from "./confirm-delete";
import { FormattedInput, FormattedText, plainText } from "./formatted-text";
import { usePreferences } from "./preferences";

const prefix = "@personal-space:tables:1@";
const maxRows = 50;
const maxColumns = 20;
type Table = string[][];
type Body = {text: string; tables: Table[]};

function readBody(value: string): Body {
  if (value.startsWith(prefix)) {
    try {
      const body = JSON.parse(value.slice(prefix.length));
      if (typeof body?.text === "string" && Array.isArray(body.tables) && body.tables.every((table: Table) =>
        Array.isArray(table) && table.length > 0 && table.length <= maxRows && table.every(row =>
          Array.isArray(row) && row.length > 0 && row.length <= maxColumns && row.length === table[0].length &&
          row.every(cell => typeof cell === "string")))) return body;
    } catch { /* Preserve older plain text. */ }
  }
  return {text: value, tables: []};
}

export function reviewBodyText(value: string) {
  const {text, tables} = readBody(value);
  return [plainText(text), ...tables.map(table => table.map(row => row.join("\t")).join("\n"))].join("\n");
}

export function vocabularyBody(value = "") {
  return value.startsWith(prefix) ? reviewBodyText(value) : value;
}

export function ReviewTableBody({value}: {value: string}) {
  const {text, tables} = readBody(value);
  return <div>
    {text && <p className="record-body"><FormattedText value={text} /></p>}
    {tables.map((table, index) => <div className="review-table-scroll" key={index}>
      <table className="review-table"><tbody>{table.map((row, r) => <tr key={r}>{row.map((cell, c) =>
        <td key={c} className="record-body">{cell}</td>)}</tr>)}</tbody></table>
    </div>)}
  </div>;
}

function makeTable(rows: number, columns: number, previous: Table = []): Table {
  return Array.from({length: rows}, (_, row) =>
    Array.from({length: columns}, (_, column) => previous[row]?.[column] ?? ""));
}

function TableEditor({table, update, remove}: {table: Table; update: (table: Table) => void; remove: () => void}) {
  const {t} = usePreferences();
  const [rows, setRows] = useState<number | null>(table.length);
  const [columns, setColumns] = useState<number | null>(table[0].length);
  const canResize = rows !== null && columns !== null && Number.isInteger(rows) && Number.isInteger(columns) &&
    rows >= 1 && rows <= maxRows && columns >= 1 && columns <= maxColumns &&
    (rows !== table.length || columns !== table[0].length);
  const discardsText = canResize && table.some((row, r) => row.some((cell, c) => cell && (r >= rows || c >= columns)));
  const resize = () => { if (canResize) update(makeTable(rows, columns, table)); };
  return <div className="review-table-editor">
    <Space wrap>
      <label>{t("行数")} <InputNumber size="small" min={1} max={maxRows} precision={0} value={rows} onChange={setRows} /></label>
      <label>{t("列数")} <InputNumber size="small" min={1} max={maxColumns} precision={0} value={columns} onChange={setColumns} /></label>
      {discardsText
        ? <ConfirmDelete title="缩小表格会移除部分单元格，继续吗？" onConfirm={resize}><Button size="small">{t("调整表格")}</Button></ConfirmDelete>
        : <Button size="small" disabled={!canResize} onClick={resize}>{t("调整表格")}</Button>}
      <ConfirmDelete title="删除这张表格？" onConfirm={remove}><Button size="small" danger>{t("删除表格")}</Button></ConfirmDelete>
    </Space>
    <div className="review-table-scroll"><table className="review-table"><tbody>{table.map((row, r) =>
      <tr key={r}>{row.map((cell, c) => <td key={c}><Input.TextArea autoSize value={cell}
        aria-label={t("行数") + " " + (r + 1) + ", " + t("列数") + " " + (c + 1)}
        onChange={event => update(table.map((cells, rowIndex) => rowIndex === r
          ? cells.map((value, columnIndex) => columnIndex === c ? event.target.value : value) : cells))} /></td>)}</tr>
    )}</tbody></table></div>
  </div>;
}

export function ReviewTableInput({id, value = "", onChange}: {id?: string; value?: string; onChange?: (value: string) => void}) {
  const {t} = usePreferences();
  const [rows, setRows] = useState<number | null>(2);
  const [columns, setColumns] = useState<number | null>(2);
  const {text, tables} = readBody(value);
  const canInsert = rows !== null && columns !== null && Number.isInteger(rows) && Number.isInteger(columns) &&
    rows >= 1 && rows <= maxRows && columns >= 1 && columns <= maxColumns;
  function change(next: Body) {
    onChange?.(next.tables.length || next.text.startsWith(prefix) ? prefix + JSON.stringify(next) : next.text);
  }
  return <>
    <FormattedInput id={id} value={text} onChange={text => change({text, tables})} />
    <Space wrap className="review-table-editor">
      <label>{t("行数")} <InputNumber size="small" min={1} max={maxRows} precision={0} value={rows} onChange={setRows} /></label>
      <label>{t("列数")} <InputNumber size="small" min={1} max={maxColumns} precision={0} value={columns} onChange={setColumns} /></label>
      <Button size="small" disabled={!canInsert} onClick={() => {
        if (canInsert) change({text, tables: [...tables, makeTable(rows, columns)]});
      }}>{t("插入表格")}</Button>
    </Space>
    {tables.map((table, index) => <TableEditor key={index + ":" + table.length + ":" + table[0].length} table={table}
      update={next => change({text, tables: tables.map((item, i) => i === index ? next : item)})}
      remove={() => change({text, tables: tables.filter((_, i) => i !== index)})} />)}
  </>;
}
