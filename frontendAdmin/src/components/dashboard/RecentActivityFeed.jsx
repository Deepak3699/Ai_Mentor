import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Award, BookOpen, CreditCard, Users, Zap } from "lucide-react";
import { callApi } from "../../utils/api";

const ACTIVITY_STYLES = {
  user: {
    dot: "bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.75)] ring-4 ring-blue-500/15",
    badge: "bg-blue-500/15 text-blue-500 border-blue-500/25",
    icon: Users,
  },
  enrollment: {
    dot: "bg-teal-400 shadow-[0_0_10px_rgba(45,212,191,0.75)] ring-4 ring-teal-400/15",
    badge: "bg-teal-500/15 text-teal-400 border-teal-500/25",
    icon: BookOpen,
  },
  payment: {
    dot: "bg-purple-500 shadow-[0_0_10px_rgba(168,85,247,0.75)] ring-4 ring-purple-500/15",
    badge: "bg-purple-500/15 text-purple-400 border-purple-500/25",
    icon: CreditCard,
  },
  certificate: {
    dot: "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.75)] ring-4 ring-emerald-500/15",
    badge: "bg-emerald-500/15 text-emerald-500 border-emerald-500/25",
    icon: Award,
  },
};

const FALLBACK_ACTIVITIES = [
  {
    id: "fallback-user-1",
    type: "user",
    title: "New User Registered",
    description: "Rahul Sharma joined the platform",
    timeLabel: "2 min ago",
  },
  {
    id: "fallback-enrollment-1",
    type: "enrollment",
    title: "Course Enrolled",
    description: "Priya Singh enrolled in React.js Masterclass",
    timeLabel: "5 min ago",
  },
  {
    id: "fallback-payment-1",
    type: "payment",
    title: "Payment Received",
    description: "₹1,499 paid by Aman Verma",
    timeLabel: "8 min ago",
  },
  {
    id: "fallback-certificate-1",
    type: "certificate",
    title: "Certificate Issued",
    description: "Neha Kapoor earned Python Basics certificate",
    timeLabel: "12 min ago",
  },
];

function formatRelativeTime(dateInput) {
  if (!dateInput) return "Just now";
  const timestamp = new Date(dateInput).getTime();
  if (Number.isNaN(timestamp)) return "Just now";

  const diffMs = Math.max(0, Date.now() - timestamp);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) return "Just now";
  if (diffMs < hour) {
    const mins = Math.floor(diffMs / minute);
    return `${mins} min ago`;
  }
  if (diffMs < day) {
    const hrs = Math.floor(diffMs / hour);
    return `${hrs} hr ago`;
  }
  const days = Math.floor(diffMs / day);
  return `${days}d ago`;
}

function formatAmount(amount, currency = "INR") {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return "₹0";
  if (currency === "INR") {
    return `₹${numeric.toLocaleString("en-IN")}`;
  }
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(numeric);
  } catch {
    return `${currency} ${numeric.toLocaleString("en-IN")}`;
  }
}

function buildActivitiesFromApi(enrollmentsResponse, paymentsResponse, limit) {
  const rawEnrollments = Array.isArray(enrollmentsResponse?.data)
    ? enrollmentsResponse.data
    : Array.isArray(enrollmentsResponse)
      ? enrollmentsResponse
      : [];

  const rawPayments = Array.isArray(paymentsResponse?.data)
    ? paymentsResponse.data
    : Array.isArray(paymentsResponse)
      ? paymentsResponse
      : [];

  const enrollmentItems = rawEnrollments.slice(0, limit).map((item, idx) => {
    const userName = item.userName || item.user || "A student";
    const courseTitle = item.courseTitle || item.course || "a course";
    const dateValue = item.purchaseDate || item.date || item.createdAt;
    return {
      id: `enrollment-${item.id || item.email || userName}-${idx}`,
      type: "enrollment",
      title: "Course Enrolled",
      description: `${userName} enrolled in ${courseTitle}`,
      timeLabel: formatRelativeTime(dateValue),
      sortTime: dateValue ? new Date(dateValue).getTime() || 0 : 0,
    };
  });

  const paymentItems = rawPayments
    .filter((item) => Number(item.amount) > 0)
    .slice(0, limit)
    .map((item, idx) => {
      const userName = item.userName || item.user || "A student";
      const dateValue = item.purchaseDate || item.date || item.createdAt;
      const formattedPrice = formatAmount(item.amount, item.currency || "INR");
      return {
        id: `payment-${item.paymentId || item.transactionId || idx}`,
        type: "payment",
        title: "Payment Received",
        description: `${formattedPrice} paid by ${userName}`,
        timeLabel: formatRelativeTime(dateValue),
        sortTime: dateValue ? new Date(dateValue).getTime() || 0 : 0,
      };
    });

  // Interleave enrollments and payments sorted by recency so both event types stay visible
  const sortedEnrollments = [...enrollmentItems].sort((a, b) => b.sortTime - a.sortTime);
  const sortedPayments = [...paymentItems].sort((a, b) => b.sortTime - a.sortTime);

  const combined = [];
  const maxLen = Math.max(sortedEnrollments.length, sortedPayments.length);
  for (let i = 0; i < maxLen && combined.length < limit; i += 1) {
    if (sortedEnrollments[i] && combined.length < limit) {
      combined.push(sortedEnrollments[i]);
    }
    if (sortedPayments[i] && combined.length < limit) {
      combined.push(sortedPayments[i]);
    }
  }

  return combined;
}

function RecentActivityFeed({
  activities: providedActivities,
  limit = 4,
  viewAllTo = "/enrollments",
}) {
  const [activities, setActivities] = useState(
    Array.isArray(providedActivities) && providedActivities.length > 0
      ? providedActivities.slice(0, limit)
      : FALLBACK_ACTIVITIES.slice(0, limit),
  );
  const [loading, setLoading] = useState(!Array.isArray(providedActivities));

  useEffect(() => {
    if (Array.isArray(providedActivities)) {
      setActivities(
        providedActivities.length > 0
          ? providedActivities.slice(0, limit)
          : FALLBACK_ACTIVITIES.slice(0, limit),
      );
      setLoading(false);
      return;
    }

    let isMounted = true;

    const loadRecentActivity = async () => {
      try {
        setLoading(true);
        const [enrollmentsRes, paymentsRes] = await Promise.allSettled([
          callApi(`/admin/enrollments?type=list&limit=${limit}`),
          callApi(`/admin/payments?page=1&limit=${limit}`),
        ]);

        if (!isMounted) return;

        const enrollmentsData = enrollmentsRes.status === "fulfilled" ? enrollmentsRes.value : null;
        const paymentsData = paymentsRes.status === "fulfilled" ? paymentsRes.value : null;

        const merged = buildActivitiesFromApi(enrollmentsData, paymentsData, limit);

        setActivities(merged.length > 0 ? merged : FALLBACK_ACTIVITIES.slice(0, limit));
      } catch {
        if (isMounted) {
          setActivities(FALLBACK_ACTIVITIES.slice(0, limit));
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadRecentActivity();

    return () => {
      isMounted = false;
    };
  }, [providedActivities, limit]);

  return (
    <section
      aria-label="Recent Activity"
      className="h-full rounded-2xl border border-border bg-card p-6 shadow-sm flex flex-col justify-between"
    >
      <div>
        {/* Card Header */}
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/25 text-blue-500">
              <Zap className="w-4 h-4 fill-blue-500/30" aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-main tracking-tight">Recent Activity</h3>
          </div>

          <Link
            to={viewAllTo}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-500 hover:text-blue-400 transition-colors shrink-0"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Vertical Timeline List */}
        {loading ? (
          <div className="space-y-4 py-1" aria-busy="true">
            {Array.from({ length: limit }).map((_, index) => (
              <div key={index} className="flex items-center gap-3.5 animate-pulse">
                <div className="w-3 h-3 rounded-full bg-border shrink-0" />
                <div className="w-9 h-9 rounded-xl bg-canvas-alt border border-border shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-32 rounded bg-canvas-alt" />
                  <div className="h-3 w-48 rounded bg-canvas-alt" />
                </div>
                <div className="h-3 w-12 rounded bg-canvas-alt shrink-0" />
              </div>
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-transparent">
            {activities.map((item, index) => {
              const style = ACTIVITY_STYLES[item.type] || ACTIVITY_STYLES.user;
              const Icon = style.icon;
              const isFirst = index === 0;
              const isLast = index === activities.length - 1;

              return (
                <li
                  key={item.id || `${item.title}-${index}`}
                  className="relative flex items-center gap-3.5 py-2.5"
                >
                  {/* Timeline dot + vertical connector segments */}
                  <div className="relative flex items-center justify-center w-4 self-stretch shrink-0">
                    {!isFirst && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 bottom-1/2 left-1/2 -translate-x-1/2 w-px bg-border"
                      />
                    )}
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 bottom-0 left-1/2 -translate-x-1/2 w-px bg-border"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={`relative z-10 w-2.5 h-2.5 rounded-full ${style.dot}`}
                    />
                  </div>

                  {/* Tinted Event Icon Badge */}
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${style.badge}`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>

                  {/* Event Details */}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-main leading-snug truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-muted leading-snug truncate mt-0.5">
                      {item.description}
                    </p>
                  </div>

                  {/* Relative Timestamp */}
                  <span className="text-xs font-medium text-muted whitespace-nowrap shrink-0 pl-2">
                    {item.timeLabel}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export default RecentActivityFeed;
