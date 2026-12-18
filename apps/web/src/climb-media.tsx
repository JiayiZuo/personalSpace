import { Alert, Button, Modal, Space } from "antd";
import { ConfirmDelete } from "./confirm-delete";
import { useRef, useState, type PointerEvent } from "react";
import { usePreferences } from "./preferences";

export type ClimbAttachment = {id: string; filename: string; mediaType: string};
const limit = 2 * 1024 * 1024;
const endpoint = "/api/v1/climbing";
const editableKinds = new Set(["climb_session", "climb_plan", "climb_route", "climb_attempt", "climb_wishlist", "note"]);
export const supportsClimbMedia = (kind: string) => editableKinds.has(kind);

type Point = {x: number; y: number};
type Stroke = {color: string; points: Point[]};
const colors = ["#dd2440", "#216ed9", "#156e47", "#212532"];

function RouteSketch({open, close, save, busy, uploadError}: {
  open: boolean; close: () => void; save: (file: File) => Promise<void>; busy: boolean; uploadError: string;
}) {
  const {t} = usePreferences();
  const canvas = useRef<HTMLCanvasElement>(null);
  const background = useRef<ImageBitmap | null>(null);
  const strokes = useRef<Stroke[]>([]);
  const pointer = useRef<number | null>(null);
  const [color, setColor] = useState(colors[0]);
  const [count, setCount] = useState(0);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [error, setError] = useState("");

  function drawSegment(ctx: CanvasRenderingContext2D, color: string, from: Point, to: Point) {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath();
    if (from.x === to.x && from.y === to.y) {
      ctx.arc(to.x, to.y, 2.5, 0, 2 * Math.PI); ctx.fill();
    } else {
      ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
    }
  }

  function redraw() {
    const surface = canvas.current;
    const ctx = surface?.getContext("2d");
    if (!surface || !ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, surface.width, surface.height);
    const photo = background.current;
    if (photo) {
      const scale = Math.min(surface.width / photo.width, surface.height / photo.height);
      const width = photo.width * scale;
      const height = photo.height * scale;
      ctx.drawImage(photo, (surface.width - width) / 2, (surface.height - height) / 2, width, height);
    }
    for (const stroke of strokes.current) {
      stroke.points.forEach((point, index) => drawSegment(ctx, stroke.color, stroke.points[index - 1] ?? point, point));
    }
  }

  function pointOf(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {x: (event.clientX - rect.left) * event.currentTarget.width / rect.width,
      y: (event.clientY - rect.top) * event.currentTarget.height / rect.height};
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (busy || pointer.current !== null || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = event.pointerId;
    const point = pointOf(event);
    strokes.current.push({color, points: [point]});
    setCount(strokes.current.length);
    const ctx = event.currentTarget.getContext("2d");
    if (ctx) drawSegment(ctx, color, point, point);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (event.pointerId !== pointer.current) return;
    const stroke = strokes.current.at(-1);
    const ctx = event.currentTarget.getContext("2d");
    if (!stroke || !ctx) return;
    const point = pointOf(event);
    drawSegment(ctx, stroke.color, stroke.points[stroke.points.length - 1], point);
    stroke.points.push(point);
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    if (event.pointerId === pointer.current) pointer.current = null;
  }

  async function setPhoto(file: File) {
    try {
      const photo = await createImageBitmap(file);
      if (!canvas.current) { photo.close(); return; }
      background.current?.close();
      background.current = photo;
      setHasPhoto(true); setError(""); redraw();
    } catch { setError(t("无法打开这张图片")); }
  }

  function reset() {
    background.current?.close();
    background.current = null;
    strokes.current = [];
    pointer.current = null;
    setCount(0); setHasPhoto(false); setError("");
  }

  function saveDrawing() {
    if (!canvas.current || busy) return;
    canvas.current.toBlob(blob => {
      if (blob) void save(new File([blob], "climbing-route.jpg", {type: "image/jpeg"}));
      else setError(t("无法生成线路图"));
    }, "image/jpeg", 0.9);
  }

  return <Modal open={open} title={t("手绘线路")} width={780} onCancel={close} afterClose={reset}
    afterOpenChange={visible => { if (visible) redraw(); }} destroyOnHidden onOk={saveDrawing}
    okText={t("保存线路图")} cancelText={t("取消")} confirmLoading={busy} okButtonProps={{disabled: !count && !hasPhoto}}>
    {(error || uploadError) && <Alert type="error" showIcon message={error || uploadError} />}
    <Space wrap className="climb-media-actions">
      <label className="upload">{t("选择照片作为底图")}<input type="file" accept="image/*" disabled={busy} onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void setPhoto(file);
      }} /></label>
      {colors.map((value, index) => <button type="button" key={value} className="climb-ink" style={{background: value}}
        aria-label={t("画笔颜色") + " " + (index + 1)} aria-pressed={color === value} onClick={() => setColor(value)} />)}
      <Button size="small" disabled={!count || busy} onClick={() => {
        strokes.current.pop(); setCount(strokes.current.length); redraw();
      }}>{t("撤销一笔")}</Button>
    </Space>
    <canvas ref={canvas} className="climb-sketch" width={1000} height={620} aria-label={t("线路画布")}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} />
  </Modal>;
}

async function shrinkPhoto(file: File) {
  if (!file.type.startsWith("image/") ||
    (file.size <= limit && ["image/jpeg", "image/png", "image/gif", "image/webp"].includes(file.type))) return file;
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {type: "image/jpeg"}) : file;
  } finally { image.close(); }
}

export const attachmentAccept = "image/jpeg,image/png,image/gif,image/webp,.pdf,.docx,.txt";

export async function uploadRecordAttachment(id: string, file: File) {
  const prepared = await shrinkPhoto(file);
  if (prepared.size > limit) throw new Error("攀岩附件不能超过 2 MB");
  const data = new FormData();
  data.append("file", prepared);
  const response = await fetch(endpoint + "/records/" + encodeURIComponent(id) + "/attachments", {method: "POST", body: data});
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.message ?? "上传失败");
}

export function ClimbMedia({id, files = [], refresh, allowDrawing = true}: {id: string; files?: ClimbAttachment[]; refresh: () => Promise<void>; allowDrawing?: boolean}) {
  const {t} = usePreferences();
  const [drawing, setDrawing] = useState(false);
  const [previewId, setPreviewId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = files.find(file => file.id === previewId);
  const previewURL = preview && endpoint + "/attachments/" + encodeURIComponent(preview.id);
  const images = files.filter(file => file.mediaType.startsWith("image/"));
  const imageIndex = images.findIndex(file => file.id === previewId);

  function showImage(index: number) {
    const file = images[index];
    if (!file || busy) return;
    setError("");
    setPreviewId(file.id);
  }
  async function save(files: File | File[]) {
    setBusy(true); setError("");
    const failures: string[] = [];
    try {
      for (const file of Array.isArray(files) ? files : [files]) {
        try {
          await uploadRecordAttachment(id, file);
        } catch (err) {
          failures.push(file.name + " · " + t((err as Error).message));
        }
      }
      if (!failures.length) setDrawing(false);
      await refresh();
    } catch (err) { failures.push(t((err as Error).message)); }
    finally {
      setError(failures.join("\n"));
      setBusy(false);
    }
  }

  async function remove(file: ClimbAttachment) {
    setBusy(true); setError("");
    try {
      const response = await fetch(endpoint + "/attachments/" + encodeURIComponent(file.id), {method: "DELETE"});
      if (!response.ok) throw new Error("移除图片失败");
      setPreviewId(undefined);
      await refresh();
    } catch (err) { setError(t((err as Error).message)); }
    finally { setBusy(false); }
  }

  return <div className="climb-media">
    <Space wrap className="climb-media-actions">
      {([
        {label: "添加附件", accept: attachmentAccept, camera: false},
        {label: "拍照", accept: "image/*", camera: true},
      ] as const).map(choice => <label className="upload" key={choice.label}>{t(choice.label)}
        <input aria-label={t(choice.label)} type="file" accept={choice.accept} multiple={!choice.camera} capture={choice.camera ? "environment" : undefined} disabled={busy} onChange={event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (files.length) void save(files);
        }} />
      </label>)}
      {allowDrawing && <Button size="small" disabled={busy} onClick={() => {setError(""); setDrawing(true);}}>{t("手绘线路")}</Button>}
    </Space>
    {busy && <span className="metadata">{t("处理中…")}</span>}
    {error && !drawing && !preview && <Alert showIcon type="error" message={error} />}
    {files.length > 0 && <details className="climb-attachments" open>
      <summary>{t("附件")} <span className="metadata">({files.length})</span></summary>
      <div className="climb-thumbnails">{files.map(file => {
      const url = endpoint + "/attachments/" + encodeURIComponent(file.id);
      return <button type="button" className="climb-thumbnail" key={file.id} title={file.filename} aria-label={file.filename}
        onClick={() => {setError(""); setPreviewId(file.id);}}>
        {file.mediaType.startsWith("image/")
          ? <img src={url + "?preview=1"} loading="lazy" alt="" />
          : <span aria-hidden="true">{file.filename.split(".").at(-1)?.slice(0, 5).toUpperCase()}</span>}
      </button>;
      })}</div>
    </details>}
    <Modal open={!!preview} title={preview?.filename} width={820} destroyOnHidden
      onCancel={() => setPreviewId(undefined)} footer={preview && previewURL && <Space wrap>
        <ConfirmDelete title="移除这个附件？" description={preview.filename} onConfirm={() => remove(preview)}>
          <Button danger disabled={busy}>{t("移除")}</Button>
        </ConfirmDelete>
        <Button type="primary" href={previewURL} download>{t("下载附件")}</Button>
      </Space>}>
      {preview && previewURL && <>
        {error && <Alert showIcon type="error" message={error} />}
        {preview.mediaType.startsWith("image/") ? <div className="climb-image-viewer" onKeyDown={event => {
          if (event.key === "ArrowLeft") showImage(imageIndex - 1);
          if (event.key === "ArrowRight") showImage(imageIndex + 1);
        }}>
          <div className="climb-image-navigation">
            <Button shape="circle" disabled={busy || imageIndex <= 0} aria-label={t("上一张图片")}
              onClick={() => showImage(imageIndex - 1)}>‹</Button>
            <img className="climb-attachment-image" src={previewURL + "?preview=1"} alt={preview.filename} />
            <Button shape="circle" disabled={busy || imageIndex >= images.length - 1} aria-label={t("下一张图片")}
              onClick={() => showImage(imageIndex + 1)}>›</Button>
          </div>
          <div className="metadata climb-image-count">{imageIndex + 1} / {images.length}</div>
        </div>
          : preview.mediaType === "application/pdf" ? <iframe className="climb-attachment-document" src={previewURL + "?preview=1"} title={preview.filename} />
          : preview.mediaType.startsWith("text/plain") || preview.mediaType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            ? <iframe className="climb-attachment-document" sandbox="" src={previewURL + "?preview=1"} title={preview.filename} />
          : <p>{t("请下载附件查看完整内容。")}</p>}
      </>}
    </Modal>
    <RouteSketch open={drawing} close={() => {if (!busy) setDrawing(false);}} save={save} busy={busy} uploadError={error} />
  </div>;
}
