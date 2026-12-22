import { Connection, Notifications, notify } from "./Notifications";
import { SegmentedControl, IconButton, SearchField } from "./Controls";
import "./style.css";
import { GlassSurface } from "./Glass";
import "./materials.css";
import "./spatial.css";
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
  Bell,
  Moon,
  Sun,
  RefreshCw,
  ArrowRight,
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
  problem,
} from "./client";
import { prefs, time } from "./model.ts";
import { Overview, Machine, Journal } from "./Overview";
import { Catalog, Detail, History, matches } from "./Devices";
import "@fontsource-variable/inter";

const pages = ["Обзор", "Устройства", "Метрики", "События", "Настройки"];
const icons = [LayoutDashboard, Server, ChartSpline, Radio, Settings2];
function Settings({ home }: { home: () => void }) {
  const { config, status } = useClient();
  const [host, H] = useState(config.host),
    [port, P] = useState(String(config.port)),
    [interval, I] = useState(String(config.interval)),
    [checking, check] = useState(false);
  function showResult(text: string) {
    check(text === "Проверка…");
    if (text && text !== "Проверка…")
      notify(
        text,
        ["Сохранено", "TCP-порт доступен"].includes(text) ? "success" : "error",
      );
  }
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
            if (!v.success) return showResult("Проверьте параметры");
            save(v.data);
            showResult("");
            if (!active) {
              void connect();
              home();
            } else showResult("Сохранено");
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
            {!active && (
              <button
                type="button"
                onClick={() => {
                  const v = values();
                  if (!v.success) return showResult("Проверьте параметры");
                  save(v.data);
                  showResult("Сохранено");
                }}
              >
                Сохранить
              </button>
            )}
            {active ? (
              <button
                type="button"
                onClick={() => {
                  stop();
                  showResult("");
                }}
              >
                {status === "Деморежим" ? "Выйти из деморежима" : "Отключиться"}
              </button>
            ) : (
              <button
                type="button"
                disabled={checking}
                onClick={async () => {
                  if (!native)
                    return showResult("Проверка TCP доступна в Tauri");
                  const v = values();
                  if (!v.success) return showResult("Проверьте параметры");
                  showResult("Проверка…");
                  try {
                    await invoke("probe", {
                      host: v.data.host,
                      port: v.data.port,
                    });
                    showResult("TCP-порт доступен");
                  } catch (e) {
                    showResult(problem(e));
                  }
                }}
              >
                {checking ? "Проверка…" : "Проверить TCP"}
              </button>
            )}
          </div>
        </form>
      </section>
      <section>
        <h2>Оформление</h2>
        <SegmentedControl
          label="Эффекты"
          value={config.effects}
          options={[
            ["full", "Полные"],
            ["balanced", "Умеренные"],
            ["minimal", "Минимальные"],
          ]}
          onSelect={(effects) => save(prefs.parse({ ...config, effects }))}
        />
        <SegmentedControl
          label="Тема"
          value={config.theme}
          options={[
            ["light", "Светлая"],
            ["dark", "Тёмная"],
            ["system", "Системная"],
          ]}
          onSelect={(theme) => save(prefs.parse({ ...config, theme }))}
        />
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
    <GlassSurface level="float" className="start">
      <div>
        <img src="/symbol.webp" width="82" alt="NetWatch" />
        <h2>{waiting ? status + "…" : "Сервер NetWatch"}</h2>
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
    </GlassSurface>
  );
}
function App() {
  const {
    config,
    status,
    devices,
    updated,
    error,
    unread,
    busy,
    selected: current,
  } = useClient();
  const savedScroll = useRef(0);
  const [page, Page] = useState(0),
    [detail, DetailId] = useState(""),
    [mini, M] = useState(false),
    [search, Q] = useState(""),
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

    if (p === 3) read();
    window.scrollTo(0, 0);
  };
  const open = (id: string) => {
    Q("");
    if (!devices.some((d) => d.device_id === id))
      return notify(id + " отсутствует в каталоге");

    savedScroll.current = window.scrollY;
    const transition =
      typeof document.startViewTransition === "function" &&
      config.motion &&
      config.effects !== "minimal" &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (transition) {
      document.startViewTransition(() => {
        choose(id);
        DetailId(id);
        window.scrollTo(0, 0);
      });
      return;
    }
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
  const theme = (
    <IconButton label="Сменить тему" onClick={toggle}>
      {dark ? <Sun /> : <Moon />}
    </IconButton>
  );
  const hits = devices.filter((d) => matches(d, search)).slice(0, 8);
  return (
    <div
      className={
        "app " +
        config.effects +
        " " +
        (dark ? "dark " : "") +
        (mini ? "mini " : "") +
        (config.motion && config.effects !== "minimal" ? "" : "still")
      }
    >
      <GlassSurface as="aside" level="float">
        <div className="brand">
          <img src="/symbol.webp" width="36" alt="NetWatch" />
          <span>NetWatch</span>
          <button aria-label="Навигация" onClick={() => M(!mini)}>
            <PanelLeft />
          </button>
        </div>
        <nav>
          <div
            className="track"
            style={{ transform: "translateY(" + page * 100 + "%)" }}
          />
          {pages.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                key={i}
                title={name}
                aria-label={name}
                aria-current={page === i ? "page" : undefined}
                onClick={() => go(i)}
              >
                <Icon />
                <span>{name}</span>
              </button>
            );
          })}
        </nav>
      </GlassSurface>
      <main>
        <GlassSurface as="header" level="float">
          <h1>{detail ? "Устройство" : pages[page]}</h1>
          <SearchField
            ref={ref}
            aria-label="Глобальный поиск"
            placeholder="Поиск устройств"
            value={search}
            onKeyDown={(e) => {
              if (e.key === "Enter" && hits[0]) open(hits[0].device_id);
            }}
            onChange={(e) => Q(e.target.value)}
            onLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) Q("");
            }}
          >
            <kbd>{navigator.platform.includes("Mac") ? "⌘ K" : "Ctrl K"}</kbd>
            {search && (
              <section className="glass lens">
                {hits.map((d) => (
                  <button key={d.device_id} onClick={() => open(d.device_id)}>
                    <Machine d={d} />
                  </button>
                ))}
                {!hits.length && "Ничего не найдено"}
              </section>
            )}
          </SearchField>
          {!demo && <Connection />}
          {theme}
          <button
            aria-label="Уведомления"
            className="bell"
            onClick={() => go(3)}
          >
            <Bell />
            {unread > 0 && <em>{unread}</em>}
          </button>
        </GlassSurface>
        <Notifications />
        <article key={page} className={!updated && page !== 4 ? "welcome" : ""}>
          {page === 4 ? (
            <Settings home={() => go(0)} />
          ) : !updated ? (
            <>
              <Start settings={() => go(4)} />
              <div className="trial">
                <button
                  onClick={() => {
                    preview();
                    go(0);
                  }}
                >
                  Открыть деморежим <ArrowRight />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="toolbar">
                <span
                  className={(!live && !demo) || error ? "warn" : ""}
                  title={error}
                >
                  {demo
                    ? "Демоданные · "
                    : !live
                      ? "Данные устарели · "
                      : error
                        ? "Ошибка обновления · "
                        : "Обновлено · "}
                  {time(updated)}
                </span>
                {live && (
                  <IconButton
                    label="Обновить"
                    disabled={busy}
                    onClick={() => refresh()}
                  >
                    <RefreshCw />
                  </IconButton>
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
                  <Detail
                    key={detail}
                    back={() => {
                      DetailId("");
                      requestAnimationFrame(() =>
                        window.scrollTo(0, savedScroll.current),
                      );
                    }}
                  />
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
