import { Select, SearchField } from "./Controls";
import { Equipment, GlassSurface, NumberValue, Empty } from "./Glass";
import { useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  TriangleAlert,
  Check,
  Unplug,
  Activity,
} from "lucide-react";
import { lazy, Suspense } from "react";
const Graph = lazy(() => import("./Graph"));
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
  return (
    <span className="machine">
      <Equipment type={d.type} />{" "}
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
      {!rows.length && <Empty text="Нет событий" />}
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
        Нагрузка
        {!fixed && (
          <Select
            label="Устройство"
            value={selected}
            onSelect={(id) => choose(id)}
            options={devices.map((d) => [d.device_id, d.device_id])}
          />
        )}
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
        {history.length === 100 && (
          <small
            className="warn limit"
            title="Получены первые 100 замеров за период"
          >
            Лимит 100 · история может быть неполной
          </small>
        )}
        <Select
          label="Период"
          value={custom ? "Свой период" : String(minutes)}
          onSelect={(v) => choose(selected, +v, null)}
          options={[5, 15, 60, 360, 1440].map((m) => [
            String(m),
            m < 60 ? m + " мин" : m / 60 + " ч",
          ])}
        />
      </div>
      <div className="graph">
        {!last ? (
          <p className={busy ? "loading" : ""}>
            {busy ? "Загрузка…" : "Нет замеров за период"}
          </p>
        ) : (
          <Suspense fallback={<p className="loading">Загрузка…</p>}>
            <Graph history={history} />
          </Suspense>
        )}
      </div>
    </section>
  );
}
export function DeviceHealthIndicator({
  online,
  total,
}: {
  online: number;
  total: number;
}) {
  return (
    <div className="gauge">
      <svg viewBox="0 0 160 160" aria-hidden>
        <defs>
          <linearGradient
            id="spectrum"
            gradientUnits="userSpaceOnUse"
            x1="80"
            y1="5"
            x2="80"
            y2="21"
          >
            <stop stopColor="#c1fff4" />
            <stop offset="1" stopColor="#72dfca" />
          </linearGradient>
        </defs>
        {Array.from({ length: 80 }, (_, i) => (
          <path
            key={i}
            transform={"rotate(" + 4.5 * i + " 80 80)"}
            d="M80 5V21"
            stroke={
              i < Math.round((80 * online) / total)
                ? "url(#spectrum)"
                : "#ffffff42"
            }
            strokeWidth="3"
          />
        ))}
      </svg>
      <div>
        <strong>
          {total ? (
            <>
              <NumberValue value={(online * 100) / total} digits={1} />%
            </>
          ) : (
            "—"
          )}
        </strong>
        доступно{" "}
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
  const colors = ["#72bfae", "#849bbd", "#b6a4cc", "#d3b382", "#98a4aa"];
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
          <DeviceHealthIndicator online={n - down.length} total={n} />
          <div>
            <strong className="total">
              <NumberValue value={n} />
            </strong>
            Всего устройств
          </div>
        </div>
      </section>
      <div className="counts">
        {[n - down.length, down.length].map((v, i) => (
          <GlassSurface
            key={i}
            level="panel"
            className={i ? "offline" : "online"}
          >
            <div>
              <span className={i ? "bad" : "good"}>
                <i />
              </span>
              {i ? "Не в сети" : "В сети"}
            </div>
            <strong>
              <NumberValue value={v} />
            </strong>
            {i ? <Unplug /> : <Activity />}
          </GlassSurface>
        ))}
      </div>
      <section className="distribution">
        <h2>Типы устройств</h2>
        <div className="split">
          {n ? (
            <>
              <div
                className="donut"
                style={{ background: "conic-gradient(" + gradient + ")" }}
              >
                <strong>
                  {n}
                  <small>всего</small>
                </strong>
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
            <Empty text="Нет устройств" />
          )}
        </div>
      </section>
      {down.length > 0 && (
        <section className="attention">
          <h2>
            Требуют внимания <em>{down.length}</em>
          </h2>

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
      )}
      <MetricsChart />
      <section className="feed">
        <h2>
          Последние события
          <button onClick={() => go(3)}>
            Все <ArrowUpRight />
          </button>
        </h2>
        <Events short rows={events.slice(0, 4)} open={open} />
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
      <div className="controls">
        <SearchField
          aria-label="Поиск событий"
          placeholder="Поиск событий"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <Select
          label="Тип события"
          value={kind}
          onSelect={K}
          options={[
            ["", "Все типы"],
            ...Array.from(
              new Set(events.map((e) => e.kind)),
              (k): [string, string] => [
                k,
                Object.hasOwn(kinds, k) ? kinds[k] : k,
              ],
            ),
          ]}
        />
      </div>
      <Events
        open={open}
        rows={events.filter(
          (e) =>
            (!kind || kind === e.kind) &&
            (
              JSON.stringify(e) +
              (Object.hasOwn(kinds, e.kind) ? kinds[e.kind] : "")
            )
              .toLowerCase()
              .includes(q.toLowerCase()),
        )}
      />
    </section>
  );
}
