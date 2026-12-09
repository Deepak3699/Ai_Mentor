import { useId, useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";

const CHART_WIDTH = 720;
const CHART_HEIGHT = 250;
const PADDING = { top: 28, right: 24, bottom: 34, left: 48 };
const PLOT_WIDTH = CHART_WIDTH - PADDING.left - PADDING.right;
const PLOT_HEIGHT = CHART_HEIGHT - PADDING.top - PADDING.bottom;
const BASELINE_Y = PADDING.top + PLOT_HEIGHT;

const formatCompactCount = (value) => {
  if (value === 0) return "0k";
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `${value}`;
};

const formatRevenue = (value) => {
  if (value === 0) return "₹0";
  if (Math.abs(value) >= 100000) {
    return `₹${(value / 100000).toFixed(1).replace(/\.0$/, "")}L`;
  }
  if (Math.abs(value) >= 1000) {
    return `₹${Math.round(value / 1000)}k`;
  }
  return `₹${value}`;
};

const METRIC_CONFIG = {
  users: {
    key: "users",
    label: "Users",
    formatAxisTick: formatCompactCount,
    formatTooltip: (value) => `${formatCompactCount(value)} Users`,
    defaultSeries: [
      { label: "Oct 15", value: 3800 },
      { label: "Oct 16", value: 4900 },
      { label: "Oct 17", value: 4100 },
      { label: "Oct 18", value: 5500 },
      { label: "Oct 19", value: 6800 },
      { label: "Oct 20", value: 4400 },
      { label: "Oct 21", value: 5400 },
    ],
  },
  enrollments: {
    key: "enrollments",
    label: "Enrollments",
    formatAxisTick: formatCompactCount,
    formatTooltip: (value) => `${formatCompactCount(value)} Enrollments`,
    defaultSeries: [
      { label: "Oct 15", value: 1200 },
      { label: "Oct 16", value: 1900 },
      { label: "Oct 17", value: 1600 },
      { label: "Oct 18", value: 2400 },
      { label: "Oct 19", value: 3100 },
      { label: "Oct 20", value: 2700 },
      { label: "Oct 21", value: 3500 },
    ],
  },
  revenue: {
    key: "revenue",
    label: "Revenue",
    formatAxisTick: formatRevenue,
    formatTooltip: (value) => `${formatRevenue(value)} Revenue`,
    defaultSeries: [
      { label: "Oct 15", value: 140000 },
      { label: "Oct 16", value: 210000 },
      { label: "Oct 17", value: 180000 },
      { label: "Oct 18", value: 280000 },
      { label: "Oct 19", value: 360000 },
      { label: "Oct 20", value: 310000 },
      { label: "Oct 21", value: 390000 },
    ],
  },
};

const METRIC_TABS = [METRIC_CONFIG.users, METRIC_CONFIG.enrollments, METRIC_CONFIG.revenue];

const computeYAxisScale = (series, tickCount = 4) => {
  const rawMax = Math.max(...series.map((point) => point.value), 1);
  const roughStep = rawMax / tickCount;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const residual = roughStep / magnitude;

  const niceMultipliers = [1, 2, 2.5, 5, 10];
  const niceResidual = niceMultipliers.find((m) => m >= residual) ?? 10;
  const step = niceResidual * magnitude;
  const max = step * tickCount;

  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => index * step);
  return { max, ticks };
};

const buildSmoothPaths = (coords) => {
  if (coords.length === 0) {
    return { linePath: "", areaPath: "" };
  }

  if (coords.length === 1) {
    const { x, y } = coords[0];
    return {
      linePath: `M ${x} ${y}`,
      areaPath: `M ${x} ${y} L ${x} ${BASELINE_Y} Z`,
    };
  }

  const n = coords.length;
  const slopes = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dx = coords[i + 1].x - coords[i].x || 1;
    slopes.push((coords[i + 1].y - coords[i].y) / dx);
  }

  // Fritsch-Carlson monotone cubic tangents prevent overshoot between points
  const tangents = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i += 1) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i += 1) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const alpha = tangents[i] / slopes[i];
      const beta = tangents[i + 1] / slopes[i];
      const norm = Math.hypot(alpha, beta);
      if (norm > 3) {
        const factor = 3 / norm;
        tangents[i] = factor * alpha * slopes[i];
        tangents[i + 1] = factor * beta * slopes[i];
      }
    }
  }

  let linePath = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const dx = (p1.x - p0.x) / 3;
    const cp1x = p0.x + dx;
    const cp1y = p0.y + tangents[i] * dx;
    const cp2x = p1.x - dx;
    const cp2y = p1.y - tangents[i + 1] * dx;
    linePath += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }

  const first = coords[0];
  const last = coords[n - 1];
  const areaPath = `${linePath} L ${last.x.toFixed(2)} ${BASELINE_Y} L ${first.x.toFixed(2)} ${BASELINE_Y} Z`;

  return { linePath, areaPath };
};

/**
 * Interactive Platform Analytics area/line chart card with metric tabs
 * (Users, Enrollments, Revenue), hover tooltip pill, and vertical crosshair.
 */
function PlatformAnalyticsChart({ analyticsData }) {
  const [activeMetric, setActiveMetric] = useState("users");
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const uid = useId();
  const gradientId = `platform-analytics-fill-${uid}`;
  const glowId = `platform-analytics-glow-${uid}`;

  const config = METRIC_CONFIG[activeMetric] || METRIC_CONFIG.users;

  const series = useMemo(() => {
    const customSeries = analyticsData?.[activeMetric];
    if (Array.isArray(customSeries) && customSeries.length > 0) {
      return customSeries;
    }
    return config.defaultSeries;
  }, [analyticsData, activeMetric, config.defaultSeries]);

  const { max: yMax, ticks: yTicks } = useMemo(() => computeYAxisScale(series), [series]);

  const points = useMemo(() => {
    const count = series.length;
    return series.map((item, index) => {
      const x =
        count > 1
          ? PADDING.left + (index / (count - 1)) * PLOT_WIDTH
          : PADDING.left + PLOT_WIDTH / 2;
      const clampedRatio = Math.max(0, Math.min(1, item.value / yMax));
      const y = BASELINE_Y - clampedRatio * PLOT_HEIGHT;
      return { ...item, x, y, index };
    });
  }, [series, yMax]);

  const { linePath, areaPath } = useMemo(() => buildSmoothPaths(points), [points]);

  const activePoint =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < points.length
      ? points[hoveredIndex]
      : null;

  const columnWidth = points.length > 1 ? PLOT_WIDTH / (points.length - 1) : PLOT_WIDTH;

  const getTooltipTransform = (index) => {
    if (index === 0) return "translate(-15%, calc(-100% - 14px))";
    if (index === points.length - 1) return "translate(-85%, calc(-100% - 14px))";
    return "translate(-50%, calc(-100% - 14px))";
  };

  return (
    <section
      aria-label="Platform Analytics"
      className="rounded-2xl border border-border bg-card p-6 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
            <BarChart3 className="w-5 h-5" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-main dark:text-white">Platform Analytics</h3>
        </div>

        <div
          role="tablist"
          aria-label="Platform analytics metrics"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-canvas-alt p-1 self-start sm:self-auto"
        >
          {METRIC_TABS.map((tab) => {
            const isActive = tab.key === activeMetric;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveMetric(tab.key);
                  setHoveredIndex(null);
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all duration-200 ${
                  isActive
                    ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                    : "text-muted hover:text-main"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative w-full">
        {activePoint && (
          <div
            role="status"
            data-testid="chart-tooltip"
            style={{
              left: `${(activePoint.x / CHART_WIDTH) * 100}%`,
              top: `${(activePoint.y / CHART_HEIGHT) * 100}%`,
              transform: getTooltipTransform(activePoint.index),
            }}
            className="pointer-events-none absolute z-10 whitespace-nowrap rounded-full border border-white/15 bg-slate-900 px-3 py-1 text-xs font-semibold text-white shadow-lg transition-all duration-150"
          >
            {config.formatTooltip(activePoint.value)}
          </div>
        )}

        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          role="img"
          aria-label={`${config.label} trend chart`}
          onMouseLeave={() => setHoveredIndex(null)}
          className="w-full h-auto overflow-visible select-none"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
            </linearGradient>
            <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Horizontal grid lines & Y-axis labels */}
          {yTicks.map((tick) => {
            const y = BASELINE_Y - (tick / yMax) * PLOT_HEIGHT;
            return (
              <g key={tick}>
                <line
                  x1={PADDING.left}
                  y1={y}
                  x2={CHART_WIDTH - PADDING.right}
                  y2={y}
                  className="stroke-border/70 dark:stroke-white/10"
                  strokeWidth="1"
                />
                <text
                  x={PADDING.left - 12}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-muted text-[11px] font-medium"
                >
                  {config.formatAxisTick(tick)}
                </text>
              </g>
            );
          })}

          {/* Vertical grid lines & X-axis labels */}
          {points.map((point) => (
            <g key={point.label}>
              <line
                x1={point.x}
                y1={PADDING.top}
                x2={point.x}
                y2={BASELINE_Y}
                className="stroke-border/40 dark:stroke-white/5"
                strokeWidth="1"
              />
              <text
                x={point.x}
                y={CHART_HEIGHT - 8}
                textAnchor="middle"
                className={`text-[11px] font-medium transition-colors ${
                  activePoint?.index === point.index ? "fill-main font-semibold" : "fill-muted"
                }`}
              >
                {point.label}
              </text>
            </g>
          ))}

          {/* Area fill */}
          {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}

          {/* Smooth line */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#3b82f6"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#${glowId})`}
            />
          )}

          {/* Vertical dashed guide line for active point */}
          {activePoint && (
            <line
              data-testid="chart-crosshair"
              x1={activePoint.x}
              y1={activePoint.y}
              x2={activePoint.x}
              y2={BASELINE_Y}
              stroke="#94a3b8"
              strokeOpacity="0.7"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          )}

          {/* Data points and interactive hover columns */}
          {points.map((point) => {
            const isPointActive = activePoint?.index === point.index;
            return (
              <g key={point.label}>
                {isPointActive && (
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r="11"
                    fill="#3b82f6"
                    fillOpacity="0.25"
                    className="pointer-events-none"
                  />
                )}
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={isPointActive ? 5.5 : 4}
                  fill={isPointActive ? "#2563eb" : "#3b82f6"}
                  stroke={isPointActive ? "#ffffff" : "#93c5fd"}
                  strokeWidth={isPointActive ? 2.5 : 1}
                  className="pointer-events-none transition-all duration-150"
                />
                <rect
                  x={point.x - columnWidth / 2}
                  y={PADDING.top - 10}
                  width={columnWidth}
                  height={PLOT_HEIGHT + 24}
                  fill="transparent"
                  role="button"
                  tabIndex={0}
                  data-testid={`chart-point-${point.index}`}
                  aria-label={`${point.label}: ${config.formatTooltip(point.value)}`}
                  onMouseEnter={() => setHoveredIndex(point.index)}
                  onFocus={() => setHoveredIndex(point.index)}
                  onBlur={() => setHoveredIndex(null)}
                  onClick={() =>
                    setHoveredIndex((prev) => (prev === point.index ? null : point.index))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setHoveredIndex((prev) => (prev === point.index ? null : point.index));
                    }
                  }}
                  className="cursor-pointer outline-none"
                />
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}

export default PlatformAnalyticsChart;
