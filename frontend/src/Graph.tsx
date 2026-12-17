import { memo } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";
import { chartRows, date, time, type Sample } from "./model.ts";
function Graph({ history }: { history: Sample[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart
        data={chartRows(history)}
        margin={{ top: 10, right: 38, left: 0, bottom: 0 }}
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
          tick={{ fill: "var(--muted)" }}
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
          tick={{ fill: "var(--muted)" }}
          width={47}
          domain={[0, 100]}
          unit="%"
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          wrapperClassName="glassTip"
          cursor={{ stroke: "var(--muted)", strokeDasharray: "3 4" }}
          labelFormatter={(v) => date(Number(v))}
          contentStyle={{
            background: "var(--material)",
            borderRadius: 12,
            borderColor: "var(--border)",
          }}
        />
        {["ram", "cpu"].map((k, i) => (
          <Area
            key={k}
            name={k.toUpperCase()}
            unit="%"
            type="monotoneX"
            dataKey={k}
            stroke={i ? "var(--green)" : "var(--purple)"}
            strokeWidth={2.2}
            dot={{
              r: 1.4,
              strokeWidth: 0,
              fill: i ? "var(--green)" : "var(--purple)",
            }}
            fill={"url(#" + k + ")"}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default memo(Graph);
