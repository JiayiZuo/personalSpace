import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { usePreferences } from "./preferences";

type Card = {id?: string; title: string};

function loadOrder(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function SortableCards<T extends Card>({scope, items, className, render}: {
  scope: string;
  items: T[];
  className: string;
  render: (item: T, handle: ReactNode) => ReactNode;
}) {
  const {t} = usePreferences();
  const storageKey = "personal-space:card-order:" + scope;
  const [order, setOrder] = useState(() => loadOrder(storageKey));
  const [target, setTarget] = useState<string>();
  const [dragged, setDragged] = useState<string>();
  const active = useRef<{id: string; pointer: number} | undefined>(undefined);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => { setOrder(loadOrder(storageKey)); }, [storageKey]);

  const ranks = new Map(order.map((id, index) => [id, index]));
  const sorted = [...items].sort((a, b) => (ranks.get(a.id ?? "") ?? Infinity) - (ranks.get(b.id ?? "") ?? Infinity));
  const ids = sorted.flatMap(item => item.id ? [item.id] : []);

  function move(from: string, to: string) {
    const source = ids.indexOf(from);
    const destination = ids.indexOf(to);
    if (source < 0 || destination < 0 || source === destination) return;
    const moved = ids.slice();
    moved.splice(source, 1);
    moved.splice(destination, 0, from);
    const visible = new Set(ids);
    const slots = [...order, ...ids.filter(id => !ranks.has(id))];
    let index = 0;
    const next = slots.map(id => visible.has(id) ? moved[index++] : id);
    setOrder(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* keep order for this session */ }
  }

  function targetAt(event: PointerEvent) {
    const card = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-sortable-card]");
    return card?.parentElement === container.current ? card.dataset.sortableCard : undefined;
  }

  function end(event: PointerEvent, drop: boolean) {
    const drag = active.current;
    if (drag?.pointer !== event.pointerId) return;
    const to = drop ? targetAt(event) : undefined;
    if (to) move(drag.id, to);
    active.current = undefined;
    setDragged(undefined);
    setTarget(undefined);
  }

  return <div className={className} ref={container}>{sorted.map((item, index) => {
    const id = item.id;
    const handle = id && ids.length > 1 && <button type="button" className="sort-card-handle"
      aria-label={t("调整卡片顺序") + " · " + item.title} title={t("拖动排序，也可使用方向键")}
      onPointerDown={event => {
        if (event.button !== 0 || active.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        active.current = {id, pointer: event.pointerId};
        setDragged(id);
      }}
      onPointerMove={event => {
        if (active.current?.pointer === event.pointerId) setTarget(targetAt(event));
      }}
      onPointerUp={event => end(event, true)}
      onPointerCancel={event => end(event, false)}
      onLostPointerCapture={event => end(event, false)}
      onKeyDown={event => {
        const direction = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 :
          event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : 0;
        if (!direction) return;
        event.preventDefault();
        const to = ids[ids.indexOf(id) + direction];
        if (to) move(id, to);
      }}>
      <span aria-hidden="true">⠿</span>
    </button>;
    return <div key={id ?? index} data-sortable-card={id} className="sortable-card"
      data-dragging={id && id === dragged ? true : undefined}
      data-drop-target={id && id === target && id !== dragged ? true : undefined}>
      {render(item, handle)}
    </div>;
  })}</div>;
}
