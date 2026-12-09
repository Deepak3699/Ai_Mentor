import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@iconify/react";
import angularIcon from "@iconify-icons/devicon/angular";
import cIcon from "@iconify-icons/devicon/c";
import cplusplusIcon from "@iconify-icons/devicon/cplusplus";
import css3Icon from "@iconify-icons/devicon/css3";
import djangoIcon from "@iconify-icons/devicon/djangorest";
import dockerIcon from "@iconify-icons/devicon/docker";
import fastapiIcon from "@iconify-icons/devicon/fastapi";
import goIcon from "@iconify-icons/devicon/go";
import html5Icon from "@iconify-icons/devicon/html5";
import javaIcon from "@iconify-icons/devicon/java";
import javascriptIcon from "@iconify-icons/devicon/javascript";
import kotlinIcon from "@iconify-icons/devicon/kotlin";
import mongodbIcon from "@iconify-icons/devicon/mongodb";
import mysqlIcon from "@iconify-icons/devicon/mysql";
import nextjsIcon from "@iconify-icons/devicon/nextjs";
import nodejsIcon from "@iconify-icons/devicon/nodejs";
import phpIcon from "@iconify-icons/devicon/php";
import postgresqlIcon from "@iconify-icons/devicon/postgresql";
import pythonIcon from "@iconify-icons/devicon/python";
import reactIcon from "@iconify-icons/devicon/react";
import rustIcon from "@iconify-icons/devicon/rust";
import swiftIcon from "@iconify-icons/devicon/swift";
import tailwindcssIcon from "@iconify-icons/devicon/tailwindcss";
import typescriptIcon from "@iconify-icons/devicon/typescript";
import vuejsIcon from "@iconify-icons/devicon/vuejs";
import Flaticon from "../components/common/Flaticon";
import { useTheme } from "../context/ThemeContext";
import { callApi } from "../utils/api";

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVE_WINDOW_DAYS = 7;
const BUCKET_COUNT = 7;
const MAX_FETCH_PAGES = 20;

async function fetchAllPaginated(buildPath) {
  const first = await callApi(buildPath(1));
  const combined = Array.isArray(first?.data) ? [...first.data] : [];
  const totalPages = Math.min(Number(first?.totalPages) || 1, MAX_FETCH_PAGES);

  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, idx) => callApi(buildPath(idx + 2))),
    );
    rest.forEach((res) => {
      if (Array.isArray(res?.data)) {
        combined.push(...res.data);
      }
    });
  }

  return combined;
}

function getNiceAxisScale(rawMax, intervals = 4) {
  const safeMax = Math.max(Number(rawMax) || 0, intervals);
  const roughStep = safeMax / intervals;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const residual = roughStep / magnitude;

  let niceResidual = 1;
  if (residual > 8) niceResidual = 10;
  else if (residual > 5) niceResidual = 8;
  else if (residual > 2.5) niceResidual = 5;
  else if (residual > 2) niceResidual = 2.5;
  else if (residual > 1) niceResidual = 2;

  const step = Math.max(niceResidual * magnitude, 1);
  return {
    step,
    yMax: step * intervals,
  };
}

const DATE_RANGE_OPTIONS = [
  { value: "7d", label: "Last 7 Days", days: 7 },
  { value: "30d", label: "Last 30 Days", days: 30 },
  { value: "90d", label: "Last 90 Days", days: 90 },
  { value: "all", label: "All Time", days: null },
];

const LIGHT_THEME = {
  title: "text-slate-900",
  subtitle: "text-slate-500",
  card: "border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300",
  cardLabel: "text-slate-500",
  cardValue: "text-slate-900",
  cardTitle: "text-slate-900",
  cardMuted: "text-slate-500",
  cardTimestamp: "text-slate-400",
  trendUp: "text-emerald-600",
  trendDown: "text-red-600",
  trendFlat: "text-slate-500",
  dropdownBtn: "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
  dropdownIcon: "text-slate-500",
  dropdownChevron: "text-slate-400",
  dropdownMenu: "border-slate-200 bg-white shadow-lg shadow-slate-900/10",
  dropdownOptionActive: "bg-slate-100 text-slate-900 font-semibold",
  dropdownOptionIdle: "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
  tabContainer: "bg-slate-100 border-slate-200",
  tabActive: "bg-blue-600 text-white",
  tabInactive: "text-slate-600 hover:text-slate-900",
  gridLine: "text-slate-200/80",
  axisText: "fill-slate-400",
  axisActiveText: "fill-slate-900 font-semibold",
  guideLine: "text-slate-300",
  tooltipRect: "fill-white stroke-slate-200",
  tooltipText: "fill-slate-900",
  pointFill: "#ffffff",
  progressTrack: "bg-slate-100",
  linkBtn: "text-blue-600 hover:bg-slate-100",
  errorBox: "border-red-200 bg-red-50 text-red-700",
  banner: "border-slate-200 bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
  bannerIcon: "text-blue-600",
  bannerGraphic: "text-slate-200",
  bannerHighlight: "text-blue-600",
  bannerText: "text-slate-500",
  bannerButton: "bg-blue-600 hover:bg-blue-700 text-white",
  accents: {
    blue: {
      icon: "text-blue-600",
      bar: "bg-blue-600",
      stroke: "#2563eb",
    },
    teal: {
      icon: "text-teal-600",
      bar: "bg-teal-600",
      stroke: "#0d9488",
    },
    purple: {
      icon: "text-indigo-600",
      bar: "bg-indigo-600",
      stroke: "#4f46e5",
    },
    emerald: {
      icon: "text-emerald-600",
      bar: "bg-emerald-600",
      stroke: "#059669",
    },
    violet: {
      icon: "text-violet-600",
      bar: "bg-violet-600",
      stroke: "#7c3aed",
    },
    amber: {
      icon: "text-amber-600",
      bar: "bg-amber-600",
      stroke: "#d97706",
    },
  },
  analyticsStrokes: {
    users: "#2563eb",
    enrollments: "#0d9488",
    revenue: "#6d28d9",
  },
};

const DARK_THEME = {
  title: "text-zinc-100",
  subtitle: "text-zinc-400",
  card: "border-zinc-800 bg-[#18181b] hover:border-zinc-700",
  cardLabel: "text-zinc-400",
  cardValue: "text-zinc-100",
  cardTitle: "text-zinc-100",
  cardMuted: "text-zinc-400",
  cardTimestamp: "text-zinc-500",
  trendUp: "text-emerald-400",
  trendDown: "text-red-400",
  trendFlat: "text-zinc-400",
  dropdownBtn: "border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800",
  dropdownIcon: "text-zinc-400",
  dropdownChevron: "text-zinc-400",
  dropdownMenu: "border-zinc-800 bg-[#1f1f23] shadow-xl shadow-black/40",
  dropdownOptionActive: "bg-zinc-800 text-zinc-100 font-semibold",
  dropdownOptionIdle: "text-zinc-300 hover:bg-zinc-800/70 hover:text-white",
  tabContainer: "bg-zinc-900 border-zinc-800",
  tabActive: "bg-blue-600 text-white",
  tabInactive: "text-zinc-400 hover:text-zinc-100",
  gridLine: "text-zinc-800",
  axisText: "fill-zinc-500",
  axisActiveText: "fill-zinc-100 font-semibold",
  guideLine: "text-zinc-600",
  tooltipRect: "fill-[#1f1f23] stroke-zinc-700",
  tooltipText: "fill-zinc-100",
  pointFill: "#18181b",
  progressTrack: "bg-zinc-800",
  linkBtn: "text-blue-400 hover:bg-zinc-800",
  errorBox: "border-red-500/30 bg-red-500/10 text-red-400",
  banner: "border-zinc-800 bg-[#18181b] text-zinc-100",
  bannerIcon: "text-blue-400",
  bannerGraphic: "text-zinc-800",
  bannerHighlight: "text-blue-400",
  bannerText: "text-zinc-400",
  bannerButton: "bg-blue-600 hover:bg-blue-500 text-white",
  accents: {
    blue: {
      icon: "text-blue-400",
      bar: "bg-blue-500",
      stroke: "#60a5fa",
    },
    teal: {
      icon: "text-teal-400",
      bar: "bg-teal-500",
      stroke: "#2dd4bf",
    },
    purple: {
      icon: "text-indigo-400",
      bar: "bg-indigo-500",
      stroke: "#818cf8",
    },
    emerald: {
      icon: "text-emerald-400",
      bar: "bg-emerald-500",
      stroke: "#34d399",
    },
    violet: {
      icon: "text-violet-400",
      bar: "bg-violet-500",
      stroke: "#a78bfa",
    },
    amber: {
      icon: "text-amber-400",
      bar: "bg-amber-500",
      stroke: "#fbbf24",
    },
  },
  analyticsStrokes: {
    users: "#60a5fa",
    enrollments: "#2dd4bf",
    revenue: "#a78bfa",
  },
};

const ANALYTICS_METRICS = [
  { key: "users", label: "Users", unit: "Users" },
  { key: "enrollments", label: "Enrollments", unit: "Enrollments" },
  { key: "revenue", label: "Revenue", unit: "Revenue", isCurrency: true },
];

const KPI_META = [
  { key: "totalUsers", label: "Total Users", icon: "users", accent: "blue" },
  { key: "activeUsers", label: "Active Users", icon: "book-open-cover", accent: "teal" },
  { key: "totalCourses", label: "Courses", icon: "graduation-cap", accent: "purple" },
  { key: "totalEnrollments", label: "Enrollments", icon: "clipboard-check", accent: "emerald" },
  { key: "totalRevenue", label: "Revenue", icon: "wallet", accent: "violet", isCurrency: true },
];

const COURSE_VISUALS = [
  { icon: "code-simple", accent: "blue" },
  { icon: "microchip", accent: "teal" },
  { icon: "layers", accent: "purple" },
];

const COURSE_LOGO_RULES = [
  [/react/i, reactIcon, "blue"],
  [/python/i, pythonIcon, "teal"],
  [/node\.?js|\bnode\b/i, nodejsIcon, "emerald"],
  [/typescript|\bts\b/i, typescriptIcon, "blue"],
  [/javascript|\bjs\b/i, javascriptIcon, "amber"],
  [/next\.?js/i, nextjsIcon, "blue"],
  [/vue/i, vuejsIcon, "emerald"],
  [/angular/i, angularIcon, "purple"],
  [/tailwind/i, tailwindcssIcon, "teal"],
  [/c\+\+|cpp/i, cplusplusIcon, "blue"],
  [/\bc\b/i, cIcon, "blue"],
  [/\bjava\b/i, javaIcon, "amber"],
  [/html/i, html5Icon, "amber"],
  [/css/i, css3Icon, "blue"],
  [/docker/i, dockerIcon, "blue"],
  [/\bgo\b|golang/i, goIcon, "teal"],
  [/rust/i, rustIcon, "amber"],
  [/postgres/i, postgresqlIcon, "blue"],
  [/mysql|\bsql\b/i, mysqlIcon, "blue"],
  [/mongo/i, mongodbIcon, "emerald"],
  [/kotlin/i, kotlinIcon, "purple"],
  [/swift/i, swiftIcon, "amber"],
  [/php/i, phpIcon, "purple"],
  [/django/i, djangoIcon, "emerald"],
  [/fastapi/i, fastapiIcon, "teal"],
];

const ACTIVITY_STYLES = {
  user: { icon: "user-add", accent: "blue" },
  course: { icon: "book-open-cover", accent: "teal" },
  payment: { icon: "credit-card", accent: "violet" },
  certificate: { icon: "badge-check", accent: "emerald" },
  admin: { icon: "badge-check", accent: "purple" },
  system: { icon: "bolt", accent: "blue" },
};

function resolveCourseLogo(title, visualIndex = 0) {
  const text = String(title || "");
  for (const [pattern, logo, accent] of COURSE_LOGO_RULES) {
    if (pattern.test(text)) {
      return { logo, accent };
    }
  }
  const fallback = COURSE_VISUALS[visualIndex % COURSE_VISUALS.length];
  return { logo: null, fallbackIcon: fallback.icon, accent: fallback.accent };
}

function useDashboardTheme() {
  const ctx = useTheme();
  return ctx?.isDark ? DARK_THEME : LIGHT_THEME;
}

function formatCount(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toLocaleString("en-IN") : "0";
}

function formatCompactCount(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return "0";
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(Math.round(num));
}

function formatCurrency(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "₹0";
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(1).replace(/\.0$/, "")}Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(1).replace(/\.0$/, "")}L`;
  }
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function formatRelativeTime(isoDate) {
  if (!isoDate) return "";
  const created = new Date(isoDate).getTime();
  if (!Number.isFinite(created)) return "";
  const diffMs = Math.max(0, Date.now() - created);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < hour) return `${Math.max(1, Math.floor(diffMs / minute))} min ago`;
  if (diffMs < day) return `${Math.floor(diffMs / hour)}h ago`;
  return `${Math.floor(diffMs / day)}d ago`;
}

function buildSmoothCurvePaths(
  points,
  {
    width = 88,
    height = 42,
    padLeft = 3,
    padRight = 3,
    padTop = 5,
    padBottom = 5,
    minZero = false,
    explicitMax = null,
  } = {},
) {
  if (!Array.isArray(points) || points.length < 2) {
    return { coords: [], linePath: "", areaPath: "" };
  }

  const usableWidth = width - padLeft - padRight;
  const usableHeight = height - padTop - padBottom;
  const min = minZero ? 0 : Math.min(...points);
  const max = explicitMax ?? Math.max(...points);
  const span = Math.max(max - min, 1);

  const coords = points.map((val, index) => ({
    x: padLeft + (index / (points.length - 1)) * usableWidth,
    y: height - padBottom - ((val - min) / span) * usableHeight,
  }));

  let linePath = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 1; i < coords.length - 1; i += 1) {
    const midX = (coords[i].x + coords[i + 1].x) / 2;
    const midY = (coords[i].y + coords[i + 1].y) / 2;
    linePath += ` Q ${coords[i].x.toFixed(2)} ${coords[i].y.toFixed(2)}, ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }

  const last = coords[coords.length - 1];
  if (coords.length === 2) {
    linePath += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  } else {
    const prev = coords[coords.length - 2];
    linePath += ` Q ${prev.x.toFixed(2)} ${prev.y.toFixed(2)}, ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  }

  const baselineY = (height - padBottom).toFixed(2);
  const areaPath = `${linePath} L ${last.x.toFixed(2)} ${baselineY} L ${coords[0].x.toFixed(2)} ${baselineY} Z`;
  return { coords, linePath, areaPath };
}

function normalizeEnrollmentRecords(users, courses, fallbackEnrollments, hasCourseCatalog = true) {
  const coursePriceMap = new Map();
  const courseTitleMap = new Map();
  courses.forEach((course) => {
    const id = String(course.id);
    coursePriceMap.set(id, Number(course.priceValue || 0));
    if (course.title) courseTitleMap.set(id, course.title);
  });

  const fromUsers = [];
  const activeEvents = [];

  users.forEach((user) => {
    const purchased = Array.isArray(user.purchasedCourses) ? user.purchasedCourses : [];
    purchased.forEach((item) => {
      if (!item || typeof item !== "object") return;
      const cid = String(item.courseId ?? "");
      const amount = hasCourseCatalog
        ? Number(coursePriceMap.get(cid) ?? 0)
        : Number(item.amount ?? coursePriceMap.get(cid) ?? 0);
      fromUsers.push({
        user: user.name,
        email: user.email,
        course: item.courseTitle || courseTitleMap.get(cid) || `Course ${cid}`,
        date: item.purchaseDate || null,
        amount: Number.isFinite(amount) ? amount : 0,
      });

      if (item.progress?.lastWatched) {
        activeEvents.push({
          userId: user.id || user.email,
          date: item.progress.lastWatched,
        });
      }
    });
  });

  return {
    enrollments: fromUsers.length > 0 ? fromUsers : fallbackEnrollments,
    activeEvents,
  };
}

function computePeriodTrend(
  items,
  rangeDays,
  dateAccessor,
  valueAccessor,
  uniqueByAccessor = null,
) {
  if (!rangeDays) {
    return { label: "All time", direction: "flat" };
  }

  const nowMs = Date.now();
  const currStart = nowMs - rangeDays * DAY_MS;
  const prevStart = currStart - rangeDays * DAY_MS;

  let currTotal = 0;
  let prevTotal = 0;
  const currSet = uniqueByAccessor ? new Set() : null;
  const prevSet = uniqueByAccessor ? new Set() : null;

  items.forEach((item) => {
    const ts = new Date(dateAccessor(item)).getTime();
    if (!Number.isFinite(ts) || ts > nowMs || ts < prevStart) return;

    if (uniqueByAccessor) {
      const key = uniqueByAccessor(item);
      if (key == null) return;
      if (ts >= currStart) currSet.add(key);
      else prevSet.add(key);
      return;
    }

    const val = Number(valueAccessor ? valueAccessor(item) : 1);
    if (!Number.isFinite(val)) return;
    if (ts >= currStart) currTotal += val;
    else prevTotal += val;
  });

  const curr = currSet ? currSet.size : currTotal;
  const prev = prevSet ? prevSet.size : prevTotal;

  if (prev === 0 && curr === 0) {
    return { label: "0.0%", direction: "flat" };
  }
  if (prev === 0 && curr > 0) {
    return { label: "New", direction: "up" };
  }

  const pct = ((curr - prev) / prev) * 100;
  return {
    label: `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`,
    direction: pct > 0 ? "up" : pct < 0 ? "down" : "flat",
  };
}

function buildTimeSeriesData({ users, courses, enrollments, activeEvents, dateRange }) {
  const rangeDef =
    DATE_RANGE_OPTIONS.find((item) => item.value === dateRange) || DATE_RANGE_OPTIONS[1];
  const nowMs = Date.now();

  let startMs;
  if (rangeDef.days) {
    startMs = nowMs - rangeDef.days * DAY_MS;
  } else {
    const timestamps = [
      ...users.map((u) => new Date(u.createdAt).getTime()),
      ...courses.map((c) => new Date(c.createdAt).getTime()),
      ...enrollments.map((e) => new Date(e.date).getTime()),
      ...activeEvents.map((a) => new Date(a.date).getTime()),
    ].filter((ts) => Number.isFinite(ts) && ts > 0 && ts <= nowMs);

    const earliest = timestamps.length > 0 ? Math.min(...timestamps) : nowMs - 30 * DAY_MS;
    startMs = earliest < nowMs - DAY_MS ? earliest : nowMs - 7 * DAY_MS;
  }

  const stepMs = Math.max((nowMs - startMs) / BUCKET_COUNT, 1);
  const checkpoints = Array.from(
    { length: BUCKET_COUNT },
    (_, idx) => startMs + (idx + 1) * stepMs,
  );
  const labels = checkpoints.map((ts) => {
    const date = new Date(ts);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  });

  const parseTimestamp = (iso) => {
    if (!iso) return null;
    const ts = new Date(iso).getTime();
    return Number.isFinite(ts) ? ts : null;
  };

  const userTimestamps = users.map((user) => parseTimestamp(user?.createdAt));
  const courseTimestamps = courses.map((course) => parseTimestamp(course?.createdAt));
  const enrollmentEntries = enrollments.map((item) => ({
    ts: parseTimestamp(item?.date),
    amount: Number(item?.amount || 0),
  }));
  const activityEntries = activeEvents
    .map((evt) => ({
      userId: evt?.userId,
      ts: parseTimestamp(evt?.date),
    }))
    .filter((evt) => evt.userId != null && evt.ts !== null);

  const countUpTo = (timestamps, cutoffTs, includeAllOnFinal) =>
    timestamps.reduce((count, ts) => {
      if (ts === null || includeAllOnFinal || ts <= cutoffTs) {
        return count + 1;
      }
      return count;
    }, 0);

  const series = {
    totalUsers: [],
    activeUsers: [],
    totalCourses: [],
    totalEnrollments: [],
    totalRevenue: [],
  };

  checkpoints.forEach((checkpointTs, idx) => {
    const isFinal = idx === BUCKET_COUNT - 1;

    series.totalUsers.push(countUpTo(userTimestamps, checkpointTs, isFinal));
    series.totalCourses.push(countUpTo(courseTimestamps, checkpointTs, isFinal));

    let enrollmentCount = 0;
    let revenueSum = 0;
    enrollmentEntries.forEach((entry) => {
      if (entry.ts === null || isFinal || entry.ts <= checkpointTs) {
        enrollmentCount += 1;
        revenueSum += Number.isFinite(entry.amount) ? entry.amount : 0;
      }
    });
    series.totalEnrollments.push(enrollmentCount);
    series.totalRevenue.push(revenueSum);

    const activeSet = new Set();
    const activeWindowStart = checkpointTs - ACTIVE_WINDOW_DAYS * DAY_MS;
    activityEntries.forEach((evt) => {
      if (evt.ts >= activeWindowStart && (isFinal || evt.ts <= checkpointTs)) {
        activeSet.add(evt.userId);
      }
    });
    series.activeUsers.push(activeSet.size);
  });

  const sparklines = {
    totalUsers: series.totalUsers,
    activeUsers: series.activeUsers,
    totalCourses: series.totalCourses,
    totalEnrollments: series.totalEnrollments,
    totalRevenue: series.totalRevenue,
  };

  const trends = {
    totalUsers: computePeriodTrend(users, rangeDef.days, (u) => u.createdAt),
    activeUsers: computePeriodTrend(
      activeEvents,
      rangeDef.days,
      (a) => a.date,
      null,
      (a) => a.userId,
    ),
    totalCourses: computePeriodTrend(courses, rangeDef.days, (c) => c.createdAt),
    totalEnrollments: computePeriodTrend(enrollments, rangeDef.days, (e) => e.date),
    totalRevenue: computePeriodTrend(
      enrollments,
      rangeDef.days,
      (e) => e.date,
      (e) => e.amount || 0,
    ),
  };

  const analytics = {
    labels,
    series: {
      users: sparklines.totalUsers,
      enrollments: sparklines.totalEnrollments,
      revenue: sparklines.totalRevenue,
    },
  };

  return { analytics, sparklines, trends };
}

function buildTopCourses(courses, enrollments) {
  const counts = new Map();
  enrollments.forEach((item) => {
    if (!item?.course) return;
    counts.set(item.course, (counts.get(item.course) || 0) + 1);
  });

  const merged = courses.map((course) => ({
    id: course.id ?? course.title,
    title: course.title,
    enrollments: counts.get(course.title) || 0,
  }));

  counts.forEach((count, title) => {
    if (!merged.some((item) => item.title === title)) {
      merged.push({ id: title, title, enrollments: count });
    }
  });

  const totalAll = merged.reduce((sum, item) => sum + item.enrollments, 0);
  const sorted = merged.sort((a, b) => b.enrollments - a.enrollments).slice(0, 3);

  return sorted.map((course, idx) => ({
    ...course,
    share: totalAll > 0 ? Number(((course.enrollments / totalAll) * 100).toFixed(1)) : 0,
    visualIndex: idx % COURSE_VISUALS.length,
  }));
}

function buildRecentActivity(notifications, enrollments, users) {
  const items = [];

  notifications.forEach((item) => {
    if (!item?.title) return;
    items.push({
      id: `notif-${item.id}`,
      kind: item.type || "system",
      title: item.title,
      description: item.message || "",
      timestamp: item.createdAt,
    });
  });

  enrollments.forEach((item, idx) => {
    if (!item?.date) return;
    items.push({
      id: `enroll-${idx}-${item.email || item.user || ""}`,
      kind: item.amount > 0 ? "payment" : "course",
      title: item.amount > 0 ? "Payment Received" : "Course Enrolled",
      description:
        item.amount > 0
          ? `${formatCurrency(item.amount)} paid by ${item.user || "Learner"}`
          : `${item.user || "Learner"} enrolled in ${item.course || "a course"}`,
      timestamp: item.date,
    });
  });

  users.forEach((user) => {
    if (!user?.createdAt) return;
    items.push({
      id: `user-${user.id}`,
      kind: "user",
      title: "New User Registered",
      description: `${user.name || user.email || "Learner"} joined the platform`,
      timestamp: user.createdAt,
    });
  });

  return items.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)).slice(0, 4);
}

function DateRangeDropdown({ value, onChange, theme }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const current = DATE_RANGE_OPTIONS.find((opt) => opt.value === value) || DATE_RANGE_OPTIONS[1];

  return (
    <div ref={containerRef} className="relative self-start sm:self-auto">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border text-xs sm:text-sm font-medium transition-colors ${theme.dropdownBtn}`}
      >
        <Flaticon name="calendar" className={`text-sm ${theme.dropdownIcon}`} />
        <span>{current.label}</span>
        <Flaticon
          name="angle-small-down"
          className={`text-sm transition-transform duration-200 ${theme.dropdownChevron} ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Select dashboard date range"
          className={`absolute left-0 sm:left-auto sm:right-0 mt-2 w-44 rounded-lg border p-1.5 z-30 ${theme.dropdownMenu}`}
        >
          {DATE_RANGE_OPTIONS.map((option) => {
            const active = option.value === current.value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                  active ? theme.dropdownOptionActive : theme.dropdownOptionIdle
                }`}
              >
                <span>{option.label}</span>
                {active && <Flaticon name="check" className="text-xs" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Reusable KPI stat card displaying a flat Flaticon icon, Title-Case label,
 * tabular metric value, period-over-period trend badge, and data-driven sparkline.
 */
export function KpiSparklineCard({
  icon,
  label,
  value,
  trend,
  sparkline,
  accent = "blue",
  loading = false,
  theme = LIGHT_THEME,
}) {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, "");
  const gradientId = `spark-grad-${safeId}`;

  const accentTheme = theme.accents[accent] || theme.accents.blue;
  const { linePath, areaPath } = buildSmoothCurvePaths(sparkline, {
    width: 140,
    height: 28,
    padLeft: 2,
    padRight: 2,
    padTop: 4,
    padBottom: 4,
    minZero: true,
  });

  const normalizedTrend =
    typeof trend === "string"
      ? { label: trend, direction: "up" }
      : trend || { label: "—", direction: "flat" };
  const trendColor =
    normalizedTrend.direction === "up"
      ? theme.trendUp
      : normalizedTrend.direction === "down"
        ? theme.trendDown
        : theme.trendFlat;
  const trendIcon =
    normalizedTrend.direction === "up"
      ? "arrow-up"
      : normalizedTrend.direction === "down"
        ? "arrow-down"
        : "minus-small";

  return (
    <article className={`rounded-xl border p-4 sm:p-5 transition-colors ${theme.card}`}>
      <div className="flex items-center gap-2">
        <Flaticon name={icon} className={`text-base shrink-0 ${accentTheme.icon}`} />
        <p className={`text-xs font-medium truncate ${theme.cardLabel}`}>{label}</p>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <p
          className={`text-xl 2xl:text-2xl font-bold tracking-tight tabular-nums ${theme.cardValue} ${
            loading ? "opacity-60 animate-pulse" : ""
          }`}
        >
          {value}
        </p>
        <p
          className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${trendColor}`}
        >
          <Flaticon name={trendIcon} className="text-xs shrink-0" />
          <span>{normalizedTrend.label}</span>
        </p>
      </div>

      <svg
        viewBox="0 0 140 28"
        preserveAspectRatio="none"
        className="mt-3 w-full h-7 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentTheme.stroke} stopOpacity="0.16" />
            <stop offset="100%" stopColor={accentTheme.stroke} stopOpacity="0" />
          </linearGradient>
        </defs>
        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={accentTheme.stroke}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </article>
  );
}

function PlatformAnalyticsCard({ analytics, theme }) {
  const [activeMetric, setActiveMetric] = useState("users");
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const rawId = useId();
  const safeId = rawId.replace(/:/g, "");
  const gradientId = `analytics-grad-${safeId}`;

  const metricDef =
    ANALYTICS_METRICS.find((item) => item.key === activeMetric) || ANALYTICS_METRICS[0];
  const strokeColor = theme.analyticsStrokes[metricDef.key] || theme.analyticsStrokes.users;
  const values = useMemo(
    () => analytics?.series?.[metricDef.key] || [],
    [analytics, metricDef.key],
  );
  const labels = analytics?.labels || [];
  const rawMax = Math.max(...values, 0);
  const intervals = 4;
  const { step, yMax } = getNiceAxisScale(rawMax, intervals);

  const width = 640;
  const height = 216;
  const padLeft = 58;
  const padRight = 22;
  const padTop = 34;
  const padBottom = 32;

  const { coords, linePath, areaPath } = useMemo(
    () =>
      buildSmoothCurvePaths(values, {
        width,
        height,
        padLeft,
        padRight,
        padTop,
        padBottom,
        minZero: true,
        explicitMax: yMax,
      }),
    [values, yMax],
  );

  const peakIndex = useMemo(() => {
    if (values.length === 0) return 0;
    let best = 0;
    values.forEach((val, idx) => {
      if (val >= values[best]) best = idx;
    });
    return best;
  }, [values]);

  const activeIdx =
    hoveredIndex !== null && hoveredIndex < coords.length ? hoveredIndex : peakIndex;
  const activeCoord = coords[activeIdx];
  const activeVal = values[activeIdx] ?? 0;
  const formattedTooltip = metricDef.isCurrency
    ? `${formatCurrency(activeVal)} ${metricDef.unit}`
    : `${formatCount(activeVal)} ${metricDef.unit}`;

  const tooltipWidth = 132;
  const tooltipX = activeCoord
    ? Math.max(padLeft, Math.min(width - padRight - tooltipWidth, activeCoord.x - tooltipWidth / 2))
    : padLeft;
  const tooltipY = activeCoord ? Math.max(2, activeCoord.y - 34) : 2;

  const yTicks = Array.from({ length: intervals + 1 }, (_, idx) => {
    const tickVal = idx * step;
    const ratio = idx / intervals;
    const yPos = height - padBottom - ratio * (height - padTop - padBottom);
    return {
      y: yPos,
      label: metricDef.isCurrency ? formatCurrency(tickVal) : formatCompactCount(tickVal),
    };
  });

  return (
    <section
      className={`h-full rounded-xl border p-5 flex flex-col justify-between transition-colors ${theme.card}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <Flaticon name="chart-histogram" className={`text-lg ${theme.accents.blue.icon}`} />
          <h3 className={`text-base font-bold ${theme.cardTitle}`}>Platform Analytics</h3>
        </div>

        <div
          role="tablist"
          aria-label="Analytics metric filter"
          className={`inline-flex items-center gap-1 p-1 rounded-full border ${theme.tabContainer}`}
        >
          {ANALYTICS_METRICS.map((tab) => {
            const active = tab.key === activeMetric;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveMetric(tab.key);
                  setHoveredIndex(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  active ? theme.tabActive : theme.tabInactive
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative w-full">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 sm:h-52 overflow-visible">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.14" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((tick) => (
            <g key={tick.y}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="currentColor"
                className={theme.gridLine}
                strokeWidth="1"
              />
              <text
                x={padLeft - 10}
                y={tick.y + 4}
                textAnchor="end"
                className={`${theme.axisText} text-[11px] font-medium`}
              >
                {tick.label}
              </text>
            </g>
          ))}

          {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {activeCoord && (
            <g>
              <line
                x1={activeCoord.x}
                y1={activeCoord.y}
                x2={activeCoord.x}
                y2={height - padBottom}
                stroke="currentColor"
                className={theme.guideLine}
                strokeDasharray="3 3"
              />
              <rect
                x={tooltipX}
                y={tooltipY}
                width={tooltipWidth}
                height="24"
                rx="6"
                className={theme.tooltipRect}
                strokeWidth="1"
              />
              <text
                x={tooltipX + tooltipWidth / 2}
                y={tooltipY + 16}
                textAnchor="middle"
                className={`${theme.tooltipText} text-[11px] font-semibold tabular-nums`}
              >
                {formattedTooltip}
              </text>
            </g>
          )}

          {coords.map((coord, idx) => {
            const isActive = idx === activeIdx;
            return (
              <g
                key={labels[idx] || idx}
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
                className="cursor-pointer"
              >
                <circle cx={coord.x} cy={coord.y} r="14" fill="transparent" />
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={isActive ? 5 : 3.5}
                  fill={isActive ? theme.pointFill : strokeColor}
                  stroke={strokeColor}
                  strokeWidth={isActive ? 2.5 : 1.5}
                />
                {labels[idx] && (
                  <text
                    x={coord.x}
                    y={height - 8}
                    textAnchor="middle"
                    className={`text-[11px] font-medium ${
                      isActive ? theme.axisActiveText : theme.axisText
                    }`}
                  >
                    {labels[idx]}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}

function TopCoursesCard({ courses, onViewAll, theme }) {
  return (
    <section
      className={`h-full rounded-xl border p-5 flex flex-col transition-colors ${theme.card}`}
    >
      <div className="flex items-center justify-between gap-2 mb-5">
        <div className="flex items-center gap-2.5">
          <Flaticon name="trophy" className={`text-lg ${theme.accents.amber.icon}`} />
          <h3 className={`text-base font-bold ${theme.cardTitle}`}>Top Performing Courses</h3>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${theme.linkBtn}`}
        >
          <span>View All</span>
          <Flaticon name="arrow-right" className="text-xs" />
        </button>
      </div>

      {courses.length === 0 ? (
        <div className={`py-10 text-center text-xs ${theme.cardMuted}`}>
          No course enrollment data available yet.
        </div>
      ) : (
        <div className="space-y-4">
          {courses.map((course) => {
            const { logo, fallbackIcon, accent } = resolveCourseLogo(
              course.title,
              course.visualIndex || 0,
            );
            const accentTheme = theme.accents[accent] || theme.accents.blue;
            return (
              <div key={course.id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {logo ? (
                    <Icon icon={logo} className="w-7 h-7 shrink-0" aria-hidden="true" />
                  ) : (
                    <Flaticon
                      name={fallbackIcon}
                      className={`text-xl shrink-0 ${accentTheme.icon}`}
                    />
                  )}
                  <div className="min-w-0">
                    <p className={`text-sm font-semibold truncate ${theme.cardTitle}`}>
                      {course.title}
                    </p>
                    <p className={`text-xs tabular-nums ${theme.cardMuted}`}>
                      {formatCount(course.enrollments)} Enrollments
                    </p>
                  </div>
                </div>

                <div className="w-24 shrink-0 text-right">
                  <span className={`text-xs font-bold tabular-nums ${theme.cardTitle}`}>
                    {course.share}%
                  </span>
                  <div
                    className={`mt-1.5 h-1.5 w-full rounded-sm overflow-hidden ${theme.progressTrack}`}
                  >
                    <div
                      className={`h-full rounded-sm ${accentTheme.bar}`}
                      style={{
                        width: `${course.share > 0 ? Math.min(100, Math.max(4, course.share)) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function RecentActivityCard({ activities, onViewAll, theme }) {
  return (
    <section className={`h-full rounded-xl border p-5 transition-colors ${theme.card}`}>
      <div className="flex items-center justify-between gap-2 mb-5">
        <div className="flex items-center gap-2.5">
          <Flaticon name="bolt" className={`text-lg ${theme.accents.blue.icon}`} />
          <h3 className={`text-base font-bold ${theme.cardTitle}`}>Recent Activity</h3>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${theme.linkBtn}`}
        >
          <span>View All</span>
          <Flaticon name="arrow-right" className="text-xs" />
        </button>
      </div>

      {activities.length === 0 ? (
        <div className={`py-10 text-center text-xs ${theme.cardMuted}`}>
          No recent platform activity recorded yet.
        </div>
      ) : (
        <div className="space-y-3.5">
          {activities.map((item) => {
            const style = ACTIVITY_STYLES[item.kind] || ACTIVITY_STYLES.system;
            const accentTheme = theme.accents[style.accent] || theme.accents.blue;
            return (
              <div key={item.id} className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <Flaticon
                    name={style.icon}
                    className={`text-lg shrink-0 mt-0.5 ${accentTheme.icon}`}
                  />
                  <div className="min-w-0">
                    <p className={`text-sm font-semibold truncate ${theme.cardTitle}`}>
                      {item.title}
                    </p>
                    <p className={`text-xs truncate ${theme.cardMuted}`}>{item.description}</p>
                  </div>
                </div>
                <span className={`text-xs whitespace-nowrap shrink-0 ${theme.cardTimestamp}`}>
                  {item.relativeTime || formatRelativeTime(item.timestamp)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function GrowthBannerCard({ onViewReports, theme }) {
  return (
    <section
      className={`h-full rounded-xl border p-6 flex flex-col justify-between gap-5 transition-colors ${theme.banner}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2.5">
            <Flaticon name="arrow-trend-up" className={`text-lg ${theme.bannerIcon}`} />
            <h3 className="text-base font-bold tracking-tight">
              Grow Your <span className={theme.bannerHighlight}>Platform</span>
            </h3>
          </div>
          <p className={`text-xs sm:text-sm leading-relaxed max-w-sm ${theme.bannerText}`}>
            Monitor performance, manage users, and track platform reports in one place.
          </p>
        </div>

        <Flaticon
          name="chart-line-up"
          className={`hidden sm:inline-flex text-3xl shrink-0 ${theme.bannerGraphic}`}
        />
      </div>

      <div>
        <button
          type="button"
          onClick={onViewReports}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${theme.bannerButton}`}
        >
          <span>View Detailed Reports</span>
          <Flaticon name="arrow-right" className="text-sm" />
        </button>
      </div>
    </section>
  );
}

/**
 * Presentational view for the Admin Dashboard header, 5-card KPI row, analytics,
 * top courses, recent activity, and platform reports callout. All metrics, trends,
 * and sparklines are derived directly from backend data with zero hardcoded values.
 */
export function DashboardView({
  stats = null,
  users = [],
  enrollments = [],
  courses = [],
  hasCourseCatalog = true,
  notifications = [],
  loading = false,
  error = null,
}) {
  const navigate = useNavigate();
  const [dateRange, setDateRange] = useState("30d");
  const theme = useDashboardTheme();

  const normalized = useMemo(
    () => normalizeEnrollmentRecords(users, courses, enrollments, hasCourseCatalog),
    [users, courses, enrollments, hasCourseCatalog],
  );

  const { analytics, sparklines, trends } = useMemo(
    () =>
      buildTimeSeriesData({
        users,
        courses,
        enrollments: normalized.enrollments,
        activeEvents: normalized.activeEvents,
        dateRange,
      }),
    [users, courses, normalized, dateRange],
  );

  const topCourses = useMemo(
    () => buildTopCourses(courses, normalized.enrollments),
    [courses, normalized.enrollments],
  );

  const recentActivity = useMemo(
    () => buildRecentActivity(notifications, normalized.enrollments, users),
    [notifications, normalized.enrollments, users],
  );

  return (
    <div className="space-y-6" aria-busy={loading}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className={`text-2xl font-bold tracking-tight ${theme.title}`}>Admin Dashboard</h2>
          <p className={`mt-1 text-sm ${theme.subtitle}`}>
            Overview of your platform&apos;s performance and activities.
          </p>
        </div>

        <DateRangeDropdown value={dateRange} onChange={setDateRange} theme={theme} />
      </header>

      {error && (
        <div
          role="alert"
          className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-xs sm:text-sm ${theme.errorBox}`}
        >
          <Flaticon name="exclamation" className="text-base shrink-0" />
          <span>Unable to load latest stats: {error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {KPI_META.map((item) => {
          const rawValue = stats?.[item.key] ?? 0;
          const formattedValue = item.isCurrency ? formatCurrency(rawValue) : formatCount(rawValue);
          return (
            <KpiSparklineCard
              key={item.key}
              icon={item.icon}
              label={item.label}
              value={formattedValue}
              trend={trends[item.key]}
              sparkline={sparklines[item.key]}
              accent={item.accent}
              loading={loading}
              theme={theme}
            />
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <PlatformAnalyticsCard analytics={analytics} theme={theme} />
        </div>
        <div className="lg:col-span-5">
          <TopCoursesCard
            courses={topCourses}
            onViewAll={() => navigate("/courses")}
            theme={theme}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <RecentActivityCard
            activities={recentActivity}
            onViewAll={() => navigate("/enrollments")}
            theme={theme}
          />
        </div>
        <div className="lg:col-span-5">
          <GrowthBannerCard onViewReports={() => navigate("/reports")} theme={theme} />
        </div>
      </div>
    </div>
  );
}

function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [hasCourseCatalog, setHasCourseCatalog] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        const [statsRes, usersRes, enrollmentsRes, coursesRes, notifRes] = await Promise.allSettled(
          [
            callApi("/admin/enrollments?type=stats"),
            fetchAllPaginated((page) => `/admin/users?page=${page}&limit=100`),
            fetchAllPaginated((page) => `/admin/enrollments?type=list&page=${page}&limit=50`),
            callApi("/admin/courses"),
            callApi("/admin/notifications"),
          ],
        );

        if (cancelled) return;

        const errors = [];
        if (statsRes.status === "fulfilled" && statsRes.value?.success) {
          setStats(statsRes.value.data || {});
        } else {
          errors.push(
            statsRes.status === "rejected"
              ? statsRes.reason?.message || "Failed to load dashboard stats"
              : statsRes.value?.message || "Failed to load dashboard stats",
          );
        }

        if (usersRes.status === "fulfilled" && Array.isArray(usersRes.value)) {
          setUsers(usersRes.value);
        } else {
          errors.push(
            usersRes.status === "rejected"
              ? usersRes.reason?.message || "Failed to load users"
              : "Failed to load users",
          );
        }

        if (enrollmentsRes.status === "fulfilled" && Array.isArray(enrollmentsRes.value)) {
          setEnrollments(enrollmentsRes.value);
        } else {
          errors.push(
            enrollmentsRes.status === "rejected"
              ? enrollmentsRes.reason?.message || "Failed to load enrollments"
              : "Failed to load enrollments",
          );
        }

        if (coursesRes.status === "fulfilled" && Array.isArray(coursesRes.value?.data)) {
          setCourses(coursesRes.value.data);
          setHasCourseCatalog(true);
        } else {
          setHasCourseCatalog(false);
          errors.push(
            coursesRes.status === "rejected"
              ? coursesRes.reason?.message || "Failed to load courses"
              : "Failed to load courses",
          );
        }

        if (notifRes.status === "fulfilled" && Array.isArray(notifRes.value?.data)) {
          setNotifications(notifRes.value.data);
        }

        setError(errors.length > 0 ? errors[0] : null);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchDashboardData();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DashboardView
      stats={stats}
      users={users}
      enrollments={enrollments}
      courses={courses}
      hasCourseCatalog={hasCourseCatalog}
      notifications={notifications}
      loading={loading}
      error={error}
    />
  );
}

export default DashboardPage;
