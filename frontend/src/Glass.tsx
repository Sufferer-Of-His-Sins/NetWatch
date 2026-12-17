import { useEffect, useRef, useState, type HTMLAttributes } from "react";
import { Server, Wifi, Shield, X, Inbox } from "lucide-react";
import type { Sample } from "./model.ts";
export function GlassSurface({
  as: Tag = "section",
  level = "panel",
  className = "",
  ...props
}: HTMLAttributes<HTMLElement> & {
  as?: "section" | "aside" | "header" | "div";
  level?: "panel" | "float" | "lens" | "dense";
}) {
  return <Tag className={"glass " + level + " " + className} {...props} />;
}
export function RouterVisual() {
  return <img alt="" src="/router.webp" />;
}
export function SwitchVisual() {
  return <img alt="" src="/switch.webp" />;
}
export function ONTVisual() {
  return <img alt="" src="/ont.webp" />;
}
export function Equipment({ type }: { type: string }) {
  const Visual =
    type.toLowerCase() === "router"
      ? RouterVisual
      : type.toLowerCase() === "switch"
        ? SwitchVisual
        : type.toLowerCase() === "ont"
          ? ONTVisual
          : type === "ap"
            ? Wifi
            : type === "firewall"
              ? Shield
              : Server;
  return (
    <span className="equipment">
      <Visual />
    </span>
  );
}
export function PortIndicator({
  port,
  active,
  select,
}: {
  port: Sample["ports"][number];
  active: boolean;
  select: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      onMouseEnter={select}
      onFocus={select}
      onClick={select}
    >
      {port.id}
      <span />
      <i
        style={{
          background:
            port.state === "up"
              ? "#86f2cd"
              : port.state === "down"
                ? "#ff8b79"
                : "gray",
        }}
      />
      {port.state}
    </button>
  );
}
export function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <Inbox />
      {text}
    </div>
  );
}
export function Toast({ text }: { text: string }) {
  const [visible, set] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => set(false), 4500);
    return () => clearTimeout(timer);
  }, []);
  return visible ? (
    <GlassSurface level="lens" className="toast" role="status">
      {text}
      <button aria-label="Скрыть" onClick={() => set(false)}>
        <X />
      </button>
    </GlassSurface>
  ) : null;
}
export function NumberValue({
  value,
  digits = 0,
}: {
  value: number;
  digits?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  const format = (n: number) =>
    n.toLocaleString("ru", { maximumFractionDigits: digits });
  useEffect(() => {
    const node = ref.current,
      from = prev.current;
    prev.current = value;
    if (
      !node ||
      from === value ||
      node.closest(".still,.minimal") ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const start = performance.now();
    let frame = 0;
    function tick(t: number) {
      const p = Math.min(1, Math.max(0, (t - start) / 210));
      if (node)
        node.textContent = format(from + (value - from) * (1 - (1 - p) ** 3));
      if (p < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, digits]);
  return <span ref={ref}>{format(value)}</span>;
}
export function PeriodMenu({
  value,
  onSelect,
}: {
  value: number;
  onSelect: (v: number) => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const format = (m: number) =>
    !m ? "Свой период" : m < 60 ? m + " мин" : m / 60 + " ч";
  useEffect(() => {
    function close(e: Event) {
      if (ref.current && !ref.current.contains(e.target as Node))
        ref.current.open = false;
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  return (
    <details
      ref={ref}
      className="period"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary aria-label={"Период · " + format(value)}>
        {format(value)}
      </summary>
      <GlassSurface as="div" level="lens">
        {[5, 15, 60, 360, 1440].map((m) => (
          <button
            key={m}
            aria-pressed={value === m}
            onClick={() => {
              if (ref.current) {
                ref.current.open = false;
                ref.current.querySelector("summary")?.focus();
              }
              onSelect(m);
            }}
          >
            {format(m)}
          </button>
        ))}
      </GlassSurface>
    </details>
  );
}
