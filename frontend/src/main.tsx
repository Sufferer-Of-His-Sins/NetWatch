import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import {
  LayoutDashboard,
  Server,
  ChartSpline,
  Radio,
  Settings2,
  PanelLeft,
  Search,
  Bell,
  Moon,
  Sun,
  RefreshCw,
  ArrowRight,
  Monitor,
  Plug,
} from "lucide-react";
import {
  useClient,
  stop,
  connect,
  save,
  preview,
  read,
  refresh,
  choose,
  native,
} from "./client";
import { prefs, time } from "./model.ts";
import { Overview, Machine, Journal } from "./Overview";
import { Catalog, Detail, History, matches } from "./Devices";
import "@fontsource-variable/inter";
import "./style.css";
const pages = ["Обзор", "Устройства", "Метрики", "События", "Настройки"];
const icons = [LayoutDashboard, Server, ChartSpline, Radio, Settings2];
function Settings({ home }: { home: () => void }) {
  const { config, status } = useClient();
  const [host, H] = useState(config.host),
    [port, P] = useState(String(config.port)),
    [interval, I] = useState(String(config.interval)),
    [note, N] = useState("");
  const active = status !== "Отключено";
  const values = () =>
    prefs.safeParse({ ...config, host, port: +port, interval: +interval });
  return (
    <div className="settings">
      <section>
        <h2>Подключение к серверу</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = values();
            if (!v.success) return N("Проверьте параметры");
            save(v.data);
            N("");
            if (!active) {
              void connect();
              home();
            } else N("Сохранено");
          }}
        >
          <fieldset disabled={active}>
            <label>
              Адрес сервера
              <input
                required
                value={host}
                onChange={(e) => H(e.target.value)}
              />
            </label>
            <label>
              Порт
              <input
                type="number"
                min={1}
                max={65535}
                required
                value={port}
                onChange={(e) => P(e.target.value)}
              />
            </label>
          </fieldset>
          <label>
            Интервал обновления, с
            <input
              required
              type="number"
              min={3}
              max={3600}
              value={interval}
              onChange={(e) => I(e.target.value)}
            />
          </label>
          <div className="controls">
            <button className="primary">
              {active ? "Сохранить" : "Подключиться"}
            </button>
            {active ? (
              <button
                type="button"
                onClick={() => {
                  stop();
                  N("");
                }}
              >
                {status === "Деморежим" ? "Выйти из деморежима" : "Отключиться"}
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  if (!native) return N("Проверка TCP доступна в Tauri");
                  const v = values();
                  if (!v.success) return N("Проверьте параметры");
                  N("Проверка…");
                  try {
                    await invoke("probe", {
                      host: v.data.host,
                      port: v.data.port,
                    });
                    N("TCP-порт доступен");
                  } catch (e) {
                    N(String(e));
                  }
                }}
              >
                Проверить TCP
              </button>
            )}
          </div>
          <p role="status">{note}</p>
        </form>
      </section>
      <section>
        <h2>Оформление</h2>
        <label>
          Тема
          <select
            value={config.theme}
            onChange={(e) =>
              save(prefs.parse({ ...config, theme: e.target.value }))
            }
          >
            <option value="light">Светлая</option>
            <option value="dark">Тёмная</option>
            <option value="system">Системная</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={config.motion}
            onChange={(e) => save({ ...config, motion: e.target.checked })}
          />{" "}
          Анимации интерфейса
        </label>
      </section>
    </div>
  );
}
function Start({ settings }: { settings: () => void }) {
  const { config, status } = useClient(),
    waiting = status !== "Отключено";
  return (
    <section className="start">
      <svg viewBox="0 0 520 340" aria-hidden>
        {Array.from({ length: 31 }, (_, i) => (
          <path
            key={i}
            d={
              "M0 " +
              (195 + i * 5) +
              " C165 " +
              (180 - i * 5) +
              " 195 " +
              (35 + i * 10) +
              " 310 " +
              (120 + i * 4) +
              " S440 " +
              (350 - i * 10) +
              " 545 " +
              (95 - i * 3)
            }
            fill="none"
            stroke="#c2e98c"
            strokeOpacity=".64"
          />
        ))}
      </svg>
      <div>
        <Plug />
        <h2>{waiting ? status + "…" : "Подключите сервер"}</h2>
        <p>
          {config.host} · порт {config.port}
        </p>
        <div className="controls">
          <button
            className="primary"
            onClick={() => (waiting ? stop() : void connect())}
          >
            {waiting ? "Отменить" : "Подключиться"}
            <ArrowRight />
          </button>
          <button onClick={settings}>Настройки</button>
        </div>
      </div>
    </section>
  );
}
function App() {
  const { config, status, devices, updated, error, unread, busy } = useClient();
  const current = useClient().selected;
  const [page, Page] = useState(0),
    [detail, DetailId] = useState(""),
    [mini, M] = useState(false),
    [search, Q] = useState(""),
    [message, Msg] = useState(""),
    [system, Sys] = useState(
      matchMedia("(prefers-color-scheme: dark)").matches,
    );
  const ref = useRef<HTMLInputElement>(null),
    dark = config.theme === "dark" || (config.theme === "system" && system);
  const toggle = () => save({ ...config, theme: dark ? "light" : "dark" });
  const go = (p: number) => {
    Page(p);
    DetailId("");
    Q("");
    Msg("");
    if (p === 3) read();
    window.scrollTo(0, 0);
  };
  const open = (id: string) => {
    Q("");
    if (!devices.some((d) => d.device_id === id))
      return Msg(id + " отсутствует в каталоге");
    Msg("");
    choose(id);
    DetailId(id);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const m = matchMedia("(prefers-color-scheme: dark)"),
      change = () => Sys(m.matches);
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
      if (e.key === "Escape") Q("");
    };
    m.addEventListener("change", change);
    window.addEventListener("keydown", key);
    return () => {
      m.removeEventListener("change", change);
      window.removeEventListener("keydown", key);
    };
  }, []);
  const live = status === "В сети",
    demo = status === "Деморежим";
  const indicator = (
    <button
      className={"indicator " + (live ? "good" : demo ? "warn" : "")}
      onClick={() => go(4)}
      title={status}
    >
      <i />
      <span>{status}</span>
    </button>
  );
  const theme = (
    <button title="Сменить тему" aria-label="Сменить тему" onClick={toggle}>
      {dark ? <Sun /> : <Moon />}
    </button>
  );
  const hits = devices.filter((d) => matches(d, search)).slice(0, 8);
  return (
    <div
      className={
        "app " +
        (dark ? "dark " : "") +
        (mini ? "mini " : "") +
        (config.motion ? "" : "still")
      }
    >
      <aside>
        <div className="brand">
          <img src="/mark.svg" width="36" alt="NetWatch" />
          <span>NetWatch</span>
          <button aria-label="Навигация" onClick={() => M(!mini)}>
            <PanelLeft />
          </button>
        </div>
        <nav>
          {pages.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                key={i}
                title={name}
                aria-current={page === i ? "page" : undefined}
                onClick={() => go(i)}
              >
                <Icon />
                <span>{name}</span>
              </button>
            );
          })}
        </nav>
        <footer>
          {indicator}
          <div>
            {theme}
            <button
              title="Системная тема"
              onClick={() => save({ ...config, theme: "system" })}
            >
              <Monitor />
            </button>
          </div>
        </footer>
      </aside>
      <main>
        <header>
          <h1>{detail ? "Устройство" : pages[page]}</h1>
          <div
            className="search"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) Q("");
            }}
          >
            <Search />
            <input
              ref={ref}
              aria-label="Глобальный поиск"
              placeholder="Поиск устройств"
              value={search}
              onKeyDown={(e) => {
                if (e.key === "Enter" && hits[0]) open(hits[0].device_id);
              }}
              onChange={(e) => Q(e.target.value)}
            />
            <kbd>⌘ K</kbd>
            {search && (
              <section>
                {hits.map((d) => (
                  <button key={d.device_id} onClick={() => open(d.device_id)}>
                    <Machine d={d} />
                  </button>
                ))}
                {!hits.length && "Ничего не найдено"}
              </section>
            )}
          </div>
          {indicator}
          {theme}
          <button
            aria-label="Уведомления"
            className="bell"
            onClick={() => go(3)}
          >
            <Bell />
            {unread > 0 && <em>{unread}</em>}
          </button>
        </header>
        {!!(message || error || (updated && !live && !demo)) && (
          <p role="alert" className="notice">
            {message || error}{" "}
            {updated && !live && !demo
              ? "Данные могут быть устаревшими. Последняя связь " +
                time(updated)
              : ""}
          </p>
        )}
        <article key={page}>
          {page === 4 ? (
            <Settings home={() => go(0)} />
          ) : !updated ? (
            <>
              <Start settings={() => go(4)} />
              <section className="trial">
                <Monitor />
                <div>
                  <h2>Демонстрационный режим</h2>Изучите интерфейс на примере
                  изолированной сети без подключения к серверу.
                </div>
                <button
                  onClick={() => {
                    preview();
                    go(0);
                  }}
                >
                  Открыть деморежим <ArrowRight />
                </button>
              </section>
            </>
          ) : (
            <>
              <div className="toolbar">
                {demo ? "Демоданные на " : "Обновлено в "}
                {time(updated)}
                {live && (
                  <button
                    aria-label="Обновить"
                    disabled={busy}
                    onClick={() => refresh()}
                  >
                    <RefreshCw />
                  </button>
                )}
              </div>
              <div hidden={!!detail}>
                {detail && (page === 0 || page === 2) ? null : page === 0 ? (
                  <Overview go={go} open={open} />
                ) : page === 1 ? (
                  <Catalog open={open} />
                ) : page === 2 ? (
                  <History />
                ) : (
                  <Journal open={open} />
                )}
              </div>
              {detail &&
                (devices.some((d) => d.device_id === detail) &&
                detail === current ? (
                  <Detail key={detail} back={() => DetailId("")} />
                ) : (
                  <button onClick={() => DetailId("")}>
                    Устройство отсутствует · Назад
                  </button>
                ))}
            </>
          )}
        </article>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
