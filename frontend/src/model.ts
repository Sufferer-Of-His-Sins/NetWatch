import { z } from "zod";
const timestamp = z.number().int().nonnegative();
export const device = z.object({
  device_id: z.string().min(1),
  type: z.string(),
  firmware: z.string(),
  last_seen: timestamp,
  online: z.boolean(),
});
export const sample = z.object({
  ts: timestamp,
  cpu: z.number(),
  ram: z.number(),
  uptime: timestamp,
  ports: z.array(
    z.object({
      id: z.number().int(),
      state: z.string(),
      rx: z.number(),
      tx: z.number(),
    }),
  ),
});
export const alert = z.object({
  ts: timestamp,
  kind: z.string(),
  device_id: z.string(),
  details: z.record(z.string(), z.unknown()),
});
export const prefs = z.object({
  host: z.string().trim().min(1),
  port: z.number().int().min(1).max(65535),
  interval: z.number().int().min(3).max(3600),
  theme: z.enum(["system", "light", "dark"]),
  motion: z.boolean(),
  effects: z.enum(["full", "balanced", "minimal"]).default("full"),
});
export type Device = z.infer<typeof device>;
export type Sample = z.infer<typeof sample>;
export type EventRow = z.infer<typeof alert>;
export type Prefs = z.infer<typeof prefs>;
export function merge(...sets: EventRow[][]) {
  return [
    ...new Map(
      sets
        .flat()
        .map((e) => [
          JSON.stringify([e.ts, e.kind, e.device_id, e.details]),
          e,
        ]),
    ).values(),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 200);
}
export const now = () => Math.floor(Date.now() / 1000);
export const time = (ts: number) =>
  ts ? new Date(ts * 1000).toLocaleTimeString("ru") : "—";
export const date = (ts: number) =>
  ts ? new Date(ts * 1000).toLocaleString("ru") : "—";
export const pct = (n?: number) =>
  n == null ? "—" : Number(n.toFixed(1)) + "%";
export const kinds: Record<string, string> = {
  device_down: "Устройство недоступно",
  device_up: "Связь восстановлена",
  cpu_high: "Высокая нагрузка CPU",
  port_down: "Порт отключён",
  ram_high: "Высокая нагрузка RAM",
  Command_result: "Ответ агента",
};
export const types: Record<string, string> = {
  ont: "ONT",
  switch: "Коммутатор",
  router: "Маршрутизатор",
  firewall: "Межсетевой экран",
  ap: "Точка доступа",
};
export const label = (s: string) => (Object.hasOwn(types, s) ? types[s] : s);

// Break the trace across missing reporting intervals. No synthetic measurements.
export function chartRows(samples: Sample[]) {
  const steps = samples
    .slice(1)
    .map((v, i) => v.ts - samples[i].ts)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  const cadence = steps[Math.floor((steps.length - 1) / 2)];
  const rows: (Sample | { ts: number; cpu: null; ram: null })[] = [];
  samples.forEach((v, i) => {
    const previous = samples[i - 1];
    if (previous && v.ts - previous.ts > cadence * 1.5)
      rows.push({ ts: (previous.ts + v.ts) / 2, cpu: null, ram: null });
    rows.push(v);
  });
  return rows;
}
