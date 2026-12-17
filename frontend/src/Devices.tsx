import { Equipment, PortIndicator } from "./Glass";
import { useState, useRef } from "react";
import { ArrowLeft, ArrowUpDown } from "lucide-react";
import { command, useClient, choose } from "./client";
import { date, pct, label, type Device, type Sample } from "./model.ts";
import { MetricsChart, Status, Events, type Open } from "./Overview";
export function Catalog({ open }: { open: Open }) {
  const { devices, cache } = useClient(),
    [query, Q] = useState(""),
    [status, S] = useState(""),
    [type, T] = useState(""),
    [sort, Sort] = useState<keyof Device>("device_id"),
    [dir, D] = useState(1);
  const rows = devices
    .filter(
      (d) =>
        (!status || String(d.online) === status) &&
        (!type || d.type === type) &&
        matches(d, query),
    )
    .sort(
      (a, b) =>
        dir *
        String(a[sort]).localeCompare(String(b[sort]), "ru", { numeric: true }),
    );
  return (
    <section>
      <div className="controls">
        <input
          aria-label="Фильтр каталога"
          placeholder="ID или тип"
          value={query}
          onChange={(e) => Q(e.target.value)}
        />
        <select
          aria-label="Состояние"
          value={status}
          onChange={(e) => S(e.target.value)}
        >
          <option value="">Все состояния</option>
          <option value="true">Доступно</option>
          <option value="false">Недоступно</option>
        </select>
        <select
          aria-label="Тип"
          value={type}
          onChange={(e) => T(e.target.value)}
        >
          <option value="">Все типы</option>
          {[...new Set(devices.map((d) => d.type))].map((t) => (
            <option value={t} key={t}>
              {label(t)}
            </option>
          ))}
        </select>
        <small>
          Показано {rows.length} из {devices.length}
        </small>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {(
                [
                  "device_id",
                  "type",
                  "firmware",
                  "online",
                  "last_seen",
                ] as const
              ).map((k, i) => (
                <th key={k}>
                  <button
                    onClick={() => {
                      D(sort === k ? -dir : 1);
                      Sort(k);
                    }}
                  >
                    {
                      [
                        "Устройство",
                        "Тип",
                        "Прошивка",
                        "Статус",
                        "Последняя связь",
                      ][i]
                    }
                    <ArrowUpDown />
                  </button>
                </th>
              ))}
              <th>CPU / RAM</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const m = cache.get(d.device_id);
              return (
                <tr
                  key={d.device_id}
                  onClick={(e) => {
                    const image =
                      e.currentTarget.querySelector<HTMLElement>(".equipment");
                    if (image) {
                      image.style.viewTransitionName = "equipment";
                      setTimeout(
                        () =>
                          image.style.removeProperty("view-transition-name"),
                        600,
                      );
                    }
                    open(d.device_id);
                  }}
                >
                  <td>
                    <button>
                      <Equipment type={d.type} />
                      {d.device_id}
                    </button>
                  </td>
                  <td>{label(d.type)}</td>
                  <td>{d.firmware}</td>
                  <td>
                    <Status d={d} />
                  </td>
                  <td>{date(d.last_seen)}</td>
                  <td title={m && date(m.ts)}>
                    {pct(m?.cpu)} / {pct(m?.ram)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>Нет устройств</p>}
    </section>
  );
}
export const matches = (d: Device, q: string) =>
  [d.device_id, d.type, label(d.type)]
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
export function History() {
  const { selected, history, minutes } = useClient();
  return (
    <>
      <MetricsChart />
      <section>
        <h2>История замеров</h2>
        <form
          className="controls"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const parse = (key: string) =>
              Math.floor(Date.parse(String(f.get(key))) / 1000);
            if (parse("a") >= parse("b"))
              return window.alert("Начало должно предшествовать концу периода");
            choose(selected, minutes, [parse("a"), parse("b")]);
          }}
        >
          <label>
            С <input required name="a" type="datetime-local" />
          </label>
          <label>
            По <input required name="b" type="datetime-local" />
          </label>
          <button className="primary">Показать</button>
        </form>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Время",
                  "CPU",
                  "RAM",
                  "Uptime, с",
                  "Порты · состояние / RX / TX",
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history
                .slice()
                .reverse()
                .map((s, i) => (
                  <tr key={i}>
                    <td>{date(s.ts)}</td>
                    <td>{s.cpu}%</td>
                    <td>{s.ram}%</td>
                    <td>{s.uptime}</td>
                    <td>
                      {s.ports.length ? (
                        <details>
                          <summary>
                            {s.ports.filter((p) => p.state === "up").length} из{" "}
                            {s.ports.length} активны
                          </summary>
                          {s.ports.map((p) => (
                            <div key={p.id}>
                              №{p.id} · {p.state} / {p.rx} / {p.tx}
                            </div>
                          ))}
                        </details>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
function Ports({ ports }: { ports: Sample["ports"] }) {
  const [id, set] = useState(ports[0]?.id),
    p = ports.find((p) => p.id === id) ?? ports[0];
  return (
    <section>
      <h2>Сетевые порты</h2>
      {p ? (
        <>
          <div className="ports">
            {ports.map((port) => (
              <PortIndicator
                key={port.id}
                active={port === p}
                port={port}
                select={() => set(port.id)}
              />
            ))}
          </div>
          <p>
            Порт {p.id} · {p.state}　 RX {p.rx}　 TX {p.tx}
          </p>
        </>
      ) : (
        <p>Нет данных</p>
      )}
    </section>
  );
}
export function Detail({ back }: { back: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { devices, selected, cache, pending, status, receipt, events } =
    useClient();
  const d = devices.find((d) => d.device_id === selected),
    s = cache.get(selected);
  return (
    <>
      <button onClick={back}>
        <ArrowLeft />
        Назад
      </button>
      {d ? (
        <>
          <section className="deviceHero">
            <div className="product">
              <Equipment type={d.type} />
              {d.type.toLowerCase() === "switch" && s && s.ports.length > 0 && (
                <div className="signals" aria-hidden>
                  {s.ports.map((port) => (
                    <i
                      key={port.id}
                      style={{
                        background:
                          port.state === "up"
                            ? "#77efcb"
                            : port.state === "down"
                              ? "#ff8b89"
                              : "#9095a0",
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
            <h2>
              {selected} <Status d={d} />
            </h2>
            {label(d.type)} · Прошивка {d.firmware} · Последняя связь{" "}
            {date(d.last_seen)}
            {s ? (
              <>
                <div className="stats">
                  {[
                    "CPU " + pct(s.cpu),
                    "RAM " + pct(s.ram),
                    "Uptime " + s.uptime + " с",
                  ].map((t) => (
                    <strong key={t}>{t}</strong>
                  ))}
                </div>
                <small>Данные на {date(s.ts)}</small>
              </>
            ) : (
              <p>Нет текущих замеров</p>
            )}
          </section>
          <Ports ports={s?.ports ?? []} />
          <MetricsChart fixed />
          <section>
            <h2>Управление</h2>
            <fieldset disabled={status !== "В сети" || pending || !d.online}>
              <form
                className="controls"
                onSubmit={(e) => {
                  e.preventDefault();
                  void command(
                    "set_interval",
                    Number(new FormData(e.currentTarget).get("interval")),
                  );
                }}
              >
                <button type="button" onClick={() => command("get_status")}>
                  Запросить статус
                </button>
                <label>
                  Секунды{" "}
                  <input
                    type="number"
                    name="interval"
                    min={1}
                    max={3600}
                    required
                    defaultValue={10}
                  />
                </label>
                <button>Задать интервал</button>
                <button
                  type="button"
                  className="bad"
                  onClick={() => {
                    dialog.current?.showModal();
                  }}
                >
                  Перезагрузить
                </button>
              </form>
              <dialog className="glass lens" ref={dialog}>
                <h2>Перезагрузить {selected}?</h2>
                <form method="dialog" className="controls">
                  <button>Отмена</button>
                  <button className="bad" onClick={() => command("reboot")}>
                    Перезагрузить
                  </button>
                </form>
              </dialog>
            </fieldset>
            <p role="status">{receipt}</p>Ответы агента видны всем операторам.
            Связь с конкретным запросом не гарантирована.
            <Events
              rows={events
                .filter(
                  (e) =>
                    e.device_id === selected && e.kind === "Command_result",
                )
                .slice(0, 3)}
              open={() => window.scrollTo(0, 0)}
            />
          </section>
        </>
      ) : (
        <section>Устройства нет в каталоге</section>
      )}
    </>
  );
}
