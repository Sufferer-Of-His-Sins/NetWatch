import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { useSyncExternalStore } from "react";
import { z } from "zod";
import {
  device,
  sample,
  alert,
  merge,
  now,
  prefs,
  type Device,
  type EventRow,
  type Sample,
  type Prefs,
} from "./model.ts";
import { demo } from "./demo";
export const native = isTauri();
function preferences(): Prefs {
  try {
    return prefs.parse(JSON.parse(localStorage.netwatch));
  } catch {
    return {
      host: "127.0.0.1",
      port: 9000,
      interval: 10,
      theme: "system",
      motion: true,
      effects: "full",
    };
  }
}
const empty = () => ({
  devices: [] as Device[],
  events: [] as EventRow[],
  cache: new Map<string, Sample>(),
  history: [] as Sample[],
  selected: "",
  updated: 0,
  error: "",
  busy: false,
  unread: 0,
  minutes: 15,
  custom: null as null | [number, number],
  receipt: "",
  pending: false,
});
let state = {
  ...empty(),
  config: preferences(),
  status: "Отключено" as
    "Отключено" | "Подключение" | "Переподключение" | "В сети" | "Деморежим",
};
type State = typeof state;
const listeners = new Set<() => void>();
function patch(values: Partial<State>) {
  state = { ...state, ...values };
  listeners.forEach((f) => f());
}
function subscribe(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}
export function useClient() {
  return useSyncExternalStore(subscribe, () => state);
}
export function save(config: Prefs) {
  localStorage.netwatch = JSON.stringify(config);
  patch({ config });
}
let session = 0,
  timer: number,
  offset = 0,
  fixture: ReturnType<typeof demo> | undefined,
  revision = 0,
  endpoint = "";
export function stop() {
  clearTimeout(timer);
  if (native && !fixture) void invoke("disconnect", { id: session });
  session++;
  const clear = !!fixture;
  fixture = undefined;
  patch({
    ...(clear ? empty() : {}),
    status: "Отключено",
    busy: false,
    error: "",
    pending: false,
    receipt: state.pending
      ? "Связь прервана. Результат неизвестен."
      : clear
        ? ""
        : state.receipt,
  });
}
export function preview() {
  stop();
  fixture = demo();
  const { devices, events, end, history } = fixture;
  patch({
    ...empty(),
    devices,
    events,
    updated: end,
    cache: new Map(devices.map((d, i) => [d.device_id, history(i).at(-1)!])),
    status: "Деморежим",
    selected: devices[0].device_id,
    history: history(0),
  });
}
const response = z.object({
  status: z.string(),
  reason: z.string().optional(),
  data: z.unknown().optional(),
});
function data(raw: unknown) {
  const r = response.parse(raw);
  if (!["ok", "SUCCESS"].includes(r.status)) throw Error(r.reason || r.status);
  return r.data;
}
export function problem(e: unknown) {
  if (e instanceof z.ZodError) return "Неверный формат данных сервера";
  const message = String(e);
  if (/unexpected end|broken pipe|reset by peer|early eof/i.test(message))
    return "Соединение с сервером прервано.";
  if (/connection refused/i.test(message))
    return "Сервер отклонил подключение.";
  if (/timed out|deadline has elapsed/i.test(message))
    return "Сервер не ответил вовремя.";
  if (/lookup address|resolve|nodename/i.test(message))
    return "Адрес сервера не найден.";
  return message;
}
function lost(id: number, e: unknown) {
  if (id !== session) return;
  stop();
  patch({ status: "Переподключение", error: problem(e) });
  timer = window.setTimeout(() => connect(true), 5000);
}
export async function connect(retry = false) {
  stop();
  const id = session,
    { host, port } = state.config;
  if (!native) {
    patch({
      error:
        "Для TCP запустите приложение Tauri. В браузере доступен деморежим.",
    });
    return;
  }
  if (endpoint !== host + ":" + port) patch(empty());
  endpoint = host + ":" + port;
  patch({ status: retry ? "Переподключение" : "Подключение", busy: true });
  const events = new Channel<Record<string, unknown>>();
  events.onmessage = (m) => {
    if (session !== id) return;
    if (m.type === "lost") return lost(id, m.reason);
    const row = alert.safeParse(
      m.type === "Command_result"
        ? { kind: m.type, ts: now(), device_id: m.device_id, details: m }
        : m,
    );
    if (row.success)
      patch({
        events: merge([row.data], state.events),
        unread: state.unread + 1,
      });
    else patch({ error: "Неверный формат события" });
  };
  try {
    const raw = await invoke("connect", { id, host, port, events });
    if (id !== session) return;
    const devices = device.array().parse(data(raw));
    patch({ status: "В сети", busy: false });
    void refresh(devices);
  } catch (e) {
    lost(id, e);
  }
}
async function query(query: string, params = {}) {
  const id = session;
  const raw = await invoke("request", {
    id,
    q: { type: "Query", query, ...params },
  });
  if (id !== session) throw Error("Сеанс завершён");
  return data(raw);
}
export function choose(
  selected: string,
  minutes = state.minutes,
  custom = state.custom,
) {
  revision++;
  patch({
    selected,
    minutes,
    custom,
    history: [],
    receipt: selected === state.selected ? state.receipt : "",
  });
  if (fixture) {
    const i = state.devices.findIndex((d) => d.device_id === selected);
    const [a, b] = custom ?? [fixture.end - minutes * 60, fixture.end];
    patch({
      history:
        i < 0 ? [] : fixture.history(i).filter((s) => s.ts >= a && s.ts <= b),
    });
  } else if (!state.busy) void refresh();
}
export async function refresh(initial?: Device[]) {
  if (state.busy || state.status !== "В сети") return;
  clearTimeout(timer);
  const id = session,
    version = revision;
  patch({ busy: true });
  try {
    const devices =
      initial ?? device.array().parse(await query("list_devices"));
    const keys = new Set(devices.map((d) => d.device_id));
    const selected = keys.has(state.selected)
      ? state.selected
      : devices[0]?.device_id || "";
    const cache = new Map([...state.cache].filter(([k]) => keys.has(k)));
    patch({
      devices,
      selected,
      cache,
      updated: now(),
      history: selected === state.selected ? state.history : [],
    });
    const events = alert.array().parse(await query("alerts"));
    patch({ events: merge(events, state.events) });
    const errors: string[] = [];
    if (selected) {
      const [from, to] = state.custom ?? [now() - state.minutes * 60, now()];
      try {
        const history = sample
          .array()
          .max(100)
          .parse(
            await query("metrics_history", {
              device_id: selected,
              from,
              to,
              limit: 100,
            }),
          );
        if (
          version === revision &&
          JSON.stringify(history) !== JSON.stringify(state.history)
        )
          patch({ history });
      } catch (e) {
        errors.push(problem(e));
      }
      const ids = new Set([selected]);
      for (let i = 0; i < Math.min(4, devices.length); i++)
        ids.add(devices[offset++ % devices.length].device_id);
      for (const device_id of ids) {
        if (session !== id || version !== revision) break;
        try {
          const item = sample
            .extend({ device_id: z.literal(device_id) })
            .parse(await query("device_details", { device_id }));
          cache.set(device_id, item);
        } catch (e) {
          if (String(e) === "Error: No data") cache.delete(device_id);
          else errors.push(problem(e));
        }
      }
    }
    if (id === session)
      patch({ cache: new Map(cache), error: errors.join(" · ") });
  } catch (e) {
    if (id === session) patch({ error: problem(e) });
  } finally {
    if (session === id) {
      patch({ busy: false });
      timer = window.setTimeout(
        () => refresh(),
        version === revision ? state.config.interval * 1000 : 0,
      );
    }
  }
}
export function read() {
  patch({ unread: 0 });
}
export async function command(command: string, interval?: number) {
  const id = session,
    device_id = state.selected;
  if (state.status !== "В сети" || state.pending) return;
  patch({ pending: true, receipt: "Ожидание ответа сервера…" });
  let receipt = "";
  try {
    const raw = await invoke("request", {
      id,
      q: { type: "Command_request", device_id, command, interval },
    });
    const r = response.parse(raw);
    receipt =
      command +
      " · " +
      (r.status === "SUCCESS"
        ? "Передано агенту. Выполнение не подтверждено."
        : "Отклонено сервером · " + r.reason);
  } catch (e) {
    receipt = problem(e);
  }
  if (id === session)
    patch({
      pending: false,
      receipt: device_id === state.selected ? receipt : "",
    });
}
