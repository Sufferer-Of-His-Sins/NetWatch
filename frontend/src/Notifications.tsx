import { useEffect, useState, useRef } from "react";
import { Bell, CheckCircle2, TriangleAlert, X, WifiOff } from "lucide-react";
import { connect, stop, useClient } from "./client";
import { date } from "./model";
import { IconButton, Popover } from "./Controls";
type Note = {
  title: string;
  detail?: string;
  kind: "error" | "event" | "offline" | "success";
};
const bus = new EventTarget();
export function notify(
  title: string,
  kind: Note["kind"] = "error",
  detail?: string,
) {
  bus.dispatchEvent(
    new CustomEvent("note", { detail: { title, kind, detail } }),
  );
}
function Toast({ note, remove }: { note: Note; remove: () => void }) {
  const [closing, set] = useState(false);
  useEffect(() => {
    set(false);
    const timer = setTimeout(() => set(true), 4500);
    return () => clearTimeout(timer);
  }, [note]);
  useEffect(() => {
    if (closing) {
      const timer = setTimeout(remove, 160);
      return () => clearTimeout(timer);
    }
  }, [closing, remove]);
  const Icon = {
    error: TriangleAlert,
    event: Bell,
    offline: WifiOff,
    success: CheckCircle2,
  }[note.kind];
  return (
    <div
      role="status"
      className={"glass lens toast " + (closing ? "leaving" : "")}
    >
      <Icon
        className={
          note.kind === "success" ? "good" : note.kind === "event" ? "" : "warn"
        }
      />
      <div>
        {note.title}
        {note.detail && <small>{note.detail}</small>}
      </div>
      <IconButton label="Закрыть" onClick={() => set(true)}>
        <X />
      </IconButton>
    </div>
  );
}
export function Notifications() {
  const { status, error, unread } = useClient();
  const [notes, set] = useState<Note[]>([]);
  const outage = useRef(false);
  useEffect(() => {
    const listener = (e: Event) => {
      const n = (e as CustomEvent<Note>).detail;
      set((old) => [...old.filter((x) => x.kind !== n.kind), n].slice(-3));
    };
    bus.addEventListener("note", listener);
    return () => bus.removeEventListener("note", listener);
  }, []);
  useEffect(() => {
    if (status === "Переподключение") {
      if (!outage.current)
        notify("Нет связи", "offline", "Повторяем подключение");
      outage.current = true;
    } else if (
      status === "В сети" ||
      status === "Деморежим" ||
      status === "Отключено"
    ) {
      if (outage.current) set((old) => old.filter((n) => n.kind !== "offline"));
      outage.current = false;
      if (error) notify("Ошибка запроса", "error", error);
    }
  }, [status, error]);
  useEffect(() => {
    if (unread) notify("Новые события · " + unread, "event");
    else set((old) => old.filter((n) => n.kind !== "event"));
  }, [unread]);
  return (
    <div className="toasts">
      {notes.map((n) => (
        <Toast
          key={n.kind}
          note={n}
          remove={() => set((old) => old.filter((x) => x !== n))}
        />
      ))}
    </div>
  );
}
export function Connection() {
  const { status, updated, error, config } = useClient();
  const live = status === "В сети",
    waiting = status === "Подключение";
  const text = live || waiting ? status : "Нет связи";
  return (
    <Popover
      label={text}
      className="connection"
      content={
        <span className={live ? "good" : waiting ? "warn" : "muted"}>
          <i />
          {text}
        </span>
      }
    >
      <strong>
        {config.host}:{config.port}
      </strong>
      {updated > 0 && <small>Последняя связь · {date(updated)}</small>}
      {error && <small>{error}</small>}
      {status === "Переподключение" && (
        <small>Автоматическое переподключение</small>
      )}
      {!live && !waiting && (
        <button type="button" onClick={() => connect()}>
          Подключиться
        </button>
      )}
      {(live || waiting || status === "Переподключение") && (
        <button type="button" onClick={stop}>
          {live ? "Отключиться" : "Отменить"}
        </button>
      )}
    </Popover>
  );
}
