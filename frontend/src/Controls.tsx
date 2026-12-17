import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type ComponentProps,
} from "react";
import { Check, ChevronDown, Search, Ellipsis } from "lucide-react";

export function Tooltip({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <span className="tip">
      {children}
      <span role="tooltip">{label}</span>
    </span>
  );
}
export function IconButton({
  label,
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <Tooltip label={label}>
      <button type="button" className="icon" aria-label={label} {...props} />
    </Tooltip>
  );
}
export function SearchField({
  children,
  onLeave,
  ...props
}: ComponentProps<"input"> & { onLeave?: ComponentProps<"div">["onBlur"] }) {
  return (
    <div className="search glass lens" onBlur={onLeave}>
      <Search />
      <input {...props} />
      {children}
    </div>
  );
}
export function Dialog({
  ref,
  title,
  children,
}: {
  ref: Ref<HTMLDialogElement>;
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <dialog ref={ref} aria-labelledby={id} className="glass lens">
      <h2 id={id}>{title}</h2>
      <form method="dialog" className="controls">
        <button>Отмена</button>
        {children}
      </form>
    </dialog>
  );
}
type Choice = [string, string];
type Picker = {
  label: string;
  value: string;
  options: Choice[];
  onSelect: (key: string) => void;
};
export function SegmentedControl({ label, value, options, onSelect }: Picker) {
  return (
    <fieldset className="segments">
      <legend>{label}</legend>
      <div>
        {options.map(([id, text]) => (
          <label key={id}>
            <input
              type="radio"
              name={label}
              checked={value === id}
              onChange={() => onSelect(id)}
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export function Popover({
  content,
  label,
  children,
  className = "",
  menu = false,
}: {
  label: string;
  content: ReactNode;
  children: ReactNode;
  className?: string;
  menu?: boolean;
}) {
  const id = useId(),
    popup = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const hide = () => popup.current?.hidePopover();
    window.addEventListener("resize", hide);
    document.addEventListener("scroll", hide);
    return () => {
      window.removeEventListener("resize", hide);
      document.removeEventListener("scroll", hide);
    };
  }, [open]);
  function focusMenu() {
    place();
    const box = popup.current!;
    if (box.contains(document.activeElement)) return;
    (
      box.querySelector<HTMLElement>("[aria-selected=true]") ??
      box.querySelector("button")
    )?.focus({ preventScroll: true });
    box
      .querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }
  function place() {
    const box = popup.current!,
      rect = trigger.current!.getBoundingClientRect();
    box.style.left =
      Math.max(
        8,
        Math.min(
          innerWidth - box.offsetWidth - 8,
          rect.right - box.offsetWidth,
        ),
      ) + "px";
    const below = innerHeight - rect.bottom;
    box.style.top =
      (below < box.offsetHeight + 12 && rect.top > below
        ? Math.max(8, rect.top - box.offsetHeight - 6)
        : rect.bottom + 6) + "px";
  }
  return (
    <div className={"picker " + className}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup={menu ? "listbox" : "dialog"}
        aria-expanded={open}
        aria-controls={id}
        ref={trigger}
        popoverTarget={id}
        onKeyDown={(e) => {
          if (menu && ["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            popup.current?.showPopover();
            focusMenu();
          }
        }}
      >
        {content}
        <ChevronDown />
      </button>
      <div
        id={id}
        ref={popup}
        popover="auto"
        role={menu ? "listbox" : "dialog"}
        aria-label={label}
        className="glass lens popup"
        onToggle={(e) => {
          const shown = e.currentTarget.matches(":popover-open");
          setOpen(shown);
          if (shown) {
            focusMenu();
          }
        }}
        onBlur={(e) => {
          if (
            e.relatedTarget &&
            !e.currentTarget.contains(e.relatedTarget) &&
            e.relatedTarget !== trigger.current
          )
            e.currentTarget.hidePopover();
        }}
        onClick={(e) => {
          if ((e.target as Element).closest("button")) {
            e.currentTarget.hidePopover();
            trigger.current?.focus({ preventScroll: true });
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.currentTarget.hidePopover();
            trigger.current?.focus();
            return;
          }
          if (!menu) return;
          const items = Array.from(e.currentTarget.querySelectorAll("button")),
            i = items.indexOf(document.activeElement as HTMLButtonElement);
          const next =
            (
              {
                ArrowDown: i + 1,
                ArrowUp: i - 1,
                Home: 0,
                End: items.length - 1,
              } as Record<string, number>
            )[e.key] ??
            (e.key.length === 1 && e.key !== " "
              ? items.findIndex((b) =>
                  b.textContent?.toLowerCase().startsWith(e.key.toLowerCase()),
                )
              : undefined);
          if (next !== undefined) {
            e.preventDefault();
            items.at(next % items.length)?.focus();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
export function Dropdown({ label, value, options, onSelect }: Picker) {
  return (
    <Popover
      label={label}
      menu
      content={
        <span>{options.find(([id]) => id === value)?.[1] ?? value}</span>
      }
    >
      {options.map(([id, text]) => (
        <button
          key={id}
          role="option"
          aria-selected={value === id}
          tabIndex={-1}
          type="button"
          onClick={() => onSelect(id)}
        >
          {text}
          {value === id && <Check />}
        </button>
      ))}
    </Popover>
  );
}
export function Select(props: Picker) {
  return props.options.length ? (
    <Dropdown {...props} />
  ) : (
    <small>Нет устройств</small>
  );
}
export function ContextMenu({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <Popover label={label} content={<Ellipsis />} className="context">
      {children}
    </Popover>
  );
}
