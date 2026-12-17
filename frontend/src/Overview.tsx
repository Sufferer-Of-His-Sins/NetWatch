import { useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Server,
  Router,
  Wifi,
  Shield,
  TriangleAlert,
  Check,
  Unplug,
  Activity,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";
import { useClient, choose } from "./client";
import {
  label,
  pct,
  kinds,
  time,
  date,
  type EventRow,
  type Device,
} from "./model.ts";
export type Open = (id: string) => void;
export function Status({ d }: { d: Device }) {
  return (
    <span className={"pill " + (d.online ? "good" : "bad")}>
      <i />
      {d.online ? "Доступно" : "Недоступно"}
    </span>
  );
}
export function Machine({ d }: { d: Device }) {
  const Icon =
    d.type === "router"
      ? Router
      : d.type === "ap"
        ? Wifi
        : d.type === "firewall"
          ? Shield
          : Server;
  return (
    <span className="machine">
      <b>
        <Icon />
      </b>
      <strong>
        {d.device_id}
        <small>{label(d.type)}</small>
      </strong>
    </span>
  );
}
export function Events({
  rows,
  open,
  short = false,
}: {
  rows: EventRow[];
  open: Open;
  short?: boolean;
}) {
  return (
    <>
      {!rows.length && <p>Нет событий</p>}
      {rows.map((e, i) => {
        const down = e.kind === "device_down",
          ok = e.kind === "device_up",
          Icon = down
            ? Unplug
            : ok
              ? Check
              : e.kind === "Command_result"
                ? Activity
                : TriangleAlert;
        return (
          <button className="line" key={i} onClick={() => open(e.device_id)}>
            <b className={down ? "bad" : ok ? "good" : "warn"}>
              <Icon />
            </b>
            <strong>
              {Object.hasOwn(kinds, e.kind) ? kinds[e.kind] : e.kind}
              <small>
                {e.device_id}
                {!short && Object.keys(e.details).length > 0
                  ? " · " + JSON.stringify(e.details)
                  : ""}
              </small>
            </strong>
            <small>{short ? time(e.ts) : date(e.ts)}</small>
          </button>
        );
      })}
    </>
  );
}
export function MetricsChart({ fixed = false }: { fixed?: boolean } = {}) {
  const { devices, selected, history, busy, minutes, custom } = useClient();
  const last = history.at(-1);
  return (
    <section className="chart">
      <h2>
        Загрузка устройства
        <select
          disabled={fixed}
          aria-label="Устройство"
          value={selected}
          onChange={(e) => choose(e.target.value)}
        >
          {devices.map((d) => (
            <option key={d.device_id}>{d.device_id}</option>
          ))}
        </select>
      </h2>
      <div className="controls">
        <span className="legend">
          <i />
          CPU <strong>{pct(last?.cpu)}</strong>
        </span>
        <span className="legend">
          <i style={{ background: "var(--purple)" }} />
          RAM <strong>{pct(last?.ram)}</strong>
        </span>
        <select
          aria-label="Период"
          value={custom ? 0 : minutes}
          onChange={(e) => choose(selected, +e.target.value, null)}
        >
          {custom && <option value={0}>Свой период</option>}
          {[5, 15, 60, 360, 1440].map((m) => (
            <option key={m} value={m}>
              {m < 60 ? m + " мин" : m / 60 + " ч"}
            </option>
          ))}
        </select>
      </div>
      {history.length === 100 && (
        <p className="warn">
          Получено 100 записей. История может быть неполной.
        </p>
      )}
      <div className="graph">
        {!last ? (
          <p className={busy ? "loading" : ""}>
            {busy ? "Загрузка…" : "Нет замеров за период"}
          </p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={history}
              margin={{ top: 10, right: 24, left: 0, bottom: 0 }}
            >
              <defs>
                {["cpu", "ram"].map((k, i) => (
                  <linearGradient key={k} id={k} x1="0" x2="0" y1="0" y2="1">
                    <stop
                      stopColor={i ? "var(--purple)" : "var(--green)"}
                      stopOpacity=".24"
                    />
                    <stop
                      offset="1"
                      stopColor={i ? "var(--purple)" : "var(--green)"}
                      stopOpacity="0"
                    />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="4 5"
              />
              <XAxis
                type="number"
                domain={["dataMin", "dataMax"]}
                dataKey="ts"
                tickFormatter={time}
                axisLine={false}
                tickLine={false}
                minTickGap={30}
                tickMargin={10}
              />
              <YAxis
                width={47}
                domain={[0, 100]}
                unit="%"
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                labelFormatter={(v) => date(Number(v))}
                contentStyle={{
                  background: "var(--paper)",
                  borderRadius: 12,
                  borderColor: "var(--border)",
                }}
              />
              {["ram", "cpu"].map((k, i) => (
                <Area
                  key={k}
                  name={k.toUpperCase()}
                  unit="%"
                  type="linear"
                  dataKey={k}
                  stroke={i ? "var(--green)" : "var(--purple)"}
                  strokeWidth={2.2}
                  dot={{
                    r: 1.6,
                    strokeWidth: 0,
                    fill: i ? "var(--green)" : "var(--purple)",
                  }}
                  fill={"url(#" + k + ")"}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
function Gauge({ online, total }: { online: number; total: number }) {
  return (
    <div className="gauge">
      <svg viewBox="0 0 160 160" aria-hidden>
        {Array.from({ length: 80 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + 4.5 * i + " 80 80)"}
            d="M80 5V21"
            stroke={
              i < Math.round((80 * online) / total) ? "#c2e98c" : "#565a53"
            }
            strokeWidth="3"
          />
        ))}
      </svg>
      <div>
        <strong>
          {total
            ? ((online * 100) / total).toLocaleString("ru", {
                maximumFractionDigits: 1,
              }) + "%"
            : "—"}
        </strong>
        доступно
      </div>
    </div>
  );
}
export function Overview({
  open,
  go,
}: {
  open: Open;
  go: (page: number) => void;
}) {
  const { devices, events } = useClient(),
    down = devices.filter((d) => !d.online),
    n = devices.length;
  const groups = Array.from(new Set(devices.map((d) => d.type)))
    .map((t) => [t, devices.filter((d) => d.type === t).length] as const)
    .sort((a, b) => b[1] - a[1]);
  const colors = ["#aedc74", "#aa9de1", "#f6c580", "#78bdb2", "#a3acb9"];
  let angle = 0;
  const gradient = groups
    .map(
      ([, v], i) =>
        colors[i % 5] + " " + angle + "deg " + (angle += (360 * v) / n) + "deg",
    )
    .join(",");
  return (
    <div className="overview">
      <section className="health">
        <h2>
          Состояние сети
          <button aria-label="Все устройства" onClick={() => go(1)}>
            <ArrowUpRight />
          </button>
        </h2>
        <div className="split">
          <div>
            <strong className="total" key={n}>
              {n}
            </strong>
            Всего устройств
            <p>
              <i />
              Доступно <strong>{n - down.length}</strong>
            </p>
            <p>
              <i />
              Недоступно <strong>{down.length}</strong>
            </p>
          </div>
          <Gauge total={n} online={n - down.length} />
        </div>
      </section>
      <section className="distribution">
        <h2>Типы устройств</h2>
        <div className="split">
          {n ? (
            <>
              <div
                className="donut"
                style={{ background: "conic-gradient(" + gradient + ")" }}
              >
                <strong>{groups.length}</strong>
              </div>
              <div>
                {groups.map(([t, v], i) => (
                  <p key={t}>
                    <i style={{ background: colors[i % 5] }} />
                    {label(t)}
                    <strong>{v}</strong>
                  </p>
                ))}
              </div>
            </>
          ) : (
            <p>Нет устройств</p>
          )}
        </div>
      </section>
      <section className="attention">
        <h2>
          Требуют внимания <em>{down.length}</em>
        </h2>
        {!down.length && <p>Нет недоступных устройств</p>}
        {down.slice(0, 3).map((d) => (
          <button
            key={d.device_id}
            className="line"
            onClick={() => open(d.device_id)}
          >
            <Machine d={d} />
            <span className="bad">
              <i />
              Нет связи
            </span>
            <ChevronRight />
          </button>
        ))}
      </section>
      <MetricsChart />
      <section className="feed">
        <h2>
          Последние события
          <button onClick={() => go(3)}>
            Все <ArrowUpRight />
          </button>
        </h2>
        <Events short rows={events.slice(0, 5)} open={open} />
      </section>
    </div>
  );
}
export function Journal({ open }: { open: Open }) {
  const { events } = useClient(),
    [q, Q] = useState(""),
    [kind, K] = useState("");
  return (
    <section>
      <h2>Журнал событий</h2>
      <div className="controls">
        <input
          aria-label="Поиск событий"
          placeholder="Поиск событий"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <select
          aria-label="Тип события"
          value={kind}
          onChange={(e) => K(e.target.value)}
        >
          <option value="">Все типы</option>
          {[...new Set(events.map((e) => e.kind))].map((k) => (
            <option key={k} value={k}>
              {Object.hasOwn(kinds, k) ? kinds[k] : k}
            </option>
          ))}
        </select>
      </div>
      <Events
        open={open}
        rows={events.filter(
          (e) =>
            (!kind || kind === e.kind) &&
            JSON.stringify(e).toLowerCase().includes(q.toLowerCase()),
        )}
      />
    </section>
  );
}
