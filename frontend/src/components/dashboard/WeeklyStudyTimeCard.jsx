import React, { useMemo } from "react";
import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Clock3 } from "lucide-react";
import { useTranslation } from "react-i18next";

// new Date("YYYY-MM-DD") is parsed as UTC and can shift the day, so build a local date instead.
const parseDate = (value) => {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(value);
};

const dayKey = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

const getWeekDays = () => {
  const today = new Date();
  const offset = (today.getDay() + 6) % 7; // Monday = 0
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
  return Array.from(
    { length: 7 },
    (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i),
  );
};

const niceMax = (max) => {
  if (max <= 0) return 1;
  const step = max <= 4 ? 1 : max <= 10 ? 2 : 5;
  return Math.ceil(max / step) * step;
};

const formatHours = (value) => Number(value || 0).toFixed(1);

const WeeklyStudyTimeCard = ({ studySessions = [] }) => {
  const { t, i18n } = useTranslation();

  const { data, total, topDay, yMax } = useMemo(() => {
    const days = getWeekDays();
    const short = new Intl.DateTimeFormat(i18n.language, { weekday: "short" });
    const long = new Intl.DateTimeFormat(i18n.language, { weekday: "long" });

    const totals = new Map(days.map((d) => [dayKey(d), 0]));
    (Array.isArray(studySessions) ? studySessions : []).forEach((s) => {
      const date = parseDate(s?.date);
      const hours = Number(s?.hours || s?.duration);
      if (Number.isNaN(date.getTime()) || !(hours > 0)) return;
      const key = dayKey(date);
      if (totals.has(key)) totals.set(key, totals.get(key) + hours);
    });

    const rows = days.map((d) => ({
      day: short.format(d),
      fullDay: long.format(d),
      hours: Math.round(totals.get(dayKey(d)) * 100) / 100,
    }));
    const sum = rows.reduce((acc, r) => acc + r.hours, 0);
    const best = rows.reduce((a, b) => (b.hours > a.hours ? b : a), rows[0]);

    return {
      data: rows,
      total: sum,
      topDay: best,
      yMax: niceMax(Math.max(...rows.map((r) => r.hours))),
    };
  }, [studySessions, i18n.language]);

  const hasData = total > 0;

  const ariaLabel = t("analytics.weekly_study_time_aria", {
    total: formatHours(total),
    day: topDay?.fullDay,
  });

  const renderTooltip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const row = payload[0].payload;
    return (
      <div
        role="tooltip"
        className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-md"
      >
        <div className="font-semibold text-main">{row.fullDay}</div>
        <div className="text-muted">
          {t("analytics.weekly_study_time_hours_value", { value: formatHours(row.hours) })}
        </div>
      </div>
    );
  };

  return (
    <section
      aria-labelledby="weekly-study-time-title"
      className="min-w-0 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6"
    >
      <header className="mb-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 text-[#3867D6]">
          <BarChart3 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 id="weekly-study-time-title" className="text-lg font-extrabold text-main">
            {t("analytics.weekly_study_time_title")}
          </h2>
          <p className="text-xs text-muted">{t("analytics.weekly_study_time_subtitle")}</p>
        </div>
      </header>

      {hasData ? (
        <>
          <div
            role="img"
            aria-label={ariaLabel}
            className="h-60 min-w-0 text-main"
            data-testid="weekly-study-time-chart"
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
              <BarChart
                data={data}
                accessibilityLayer
                margin={{ top: 20, right: 8, left: -24, bottom: 0 }}
              >
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--color-text-muted)", fontSize: 11 }}
                />
                <YAxis
                  domain={[0, yMax]}
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--color-text-muted)", fontSize: 11 }}
                />
                <Tooltip content={renderTooltip} cursor={{ fill: "rgba(59,130,246,.08)" }} />
                <Bar dataKey="hours" fill="#3867D6" radius={[7, 7, 0, 0]} maxBarSize={28}>
                  <LabelList
                    dataKey="hours"
                    position="top"
                    formatter={(v) => (v > 0 ? formatHours(v) : "")}
                    style={{ fill: "currentColor", fontSize: 11, fontWeight: 600 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Same numbers for screen readers. Kept outside role="img" so it is not hidden. */}
          <table className="sr-only">
            <caption>{t("analytics.weekly_study_time_title")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("analytics.weekly_study_time_col_day")}</th>
                <th scope="col">{t("analytics.weekly_study_time_col_hours")}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.fullDay}>
                  <th scope="row">{row.fullDay}</th>
                  <td>{formatHours(row.hours)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <div
          className="min-h-52 overflow-hidden rounded-2xl border border-dashed border-border bg-canvas-alt p-5"
          data-testid="weekly-study-time-empty"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-500/10 text-[#3867D6]">
              <Clock3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-extrabold text-main">
                {t("analytics.weekly_study_time_empty_title")}
              </h3>
              <p className="mt-0.5 text-sm text-muted">
                {t("analytics.weekly_study_time_empty_hint")}
              </p>
            </div>
          </div>
          <div
            className="mt-5 flex h-20 items-end justify-between gap-3 opacity-35"
            aria-hidden="true"
          >
            {data.map((row) => (
              <div key={row.fullDay} className="flex h-full flex-1 flex-col justify-end gap-2">
                <div className="h-px w-full bg-border" />
                <span className="text-center text-[10px] text-muted">{row.day}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default WeeklyStudyTimeCard;
