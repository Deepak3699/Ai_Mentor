import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Trophy, ArrowRight, BookOpen, Code2, Cpu, Server, Database } from "lucide-react";
import { callApi } from "../../utils/api";

const BAR_COLORS = [
  "bg-blue-500",
  "bg-teal-500",
  "bg-purple-500",
  "bg-amber-500",
  "bg-emerald-500",
];

const getCourseBadge = (title = "", category = "") => {
  const text = `${title} ${category}`.toLowerCase();
  if (text.includes("react") || text.includes("frontend")) {
    return { Icon: Code2, bg: "bg-sky-500/15", color: "text-sky-500 dark:text-sky-400" };
  }
  if (text.includes("python") || text.includes("ai") || text.includes("ml")) {
    return { Icon: Cpu, bg: "bg-amber-500/15", color: "text-amber-500 dark:text-amber-400" };
  }
  if (text.includes("node") || text.includes("backend") || text.includes("express")) {
    return {
      Icon: Server,
      bg: "bg-emerald-500/15",
      color: "text-emerald-500 dark:text-emerald-400",
    };
  }
  if (text.includes("sql") || text.includes("data")) {
    return {
      Icon: Database,
      bg: "bg-purple-500/15",
      color: "text-purple-500 dark:text-purple-400",
    };
  }
  return { Icon: BookOpen, bg: "bg-blue-500/15", color: "text-blue-500 dark:text-blue-400" };
};

const extractList = (res, key) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.[key])) return res[key];
  return [];
};

export default function TopPerformingCourses() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;

    const loadCoursePerformance = async () => {
      try {
        setLoading(true);
        setError(null);

        const [coursesRes, enrollmentsRes] = await Promise.all([
          callApi("/admin/courses"),
          callApi("/admin/enrollments?type=list").catch(() => null),
        ]);

        const courseList = extractList(coursesRes, "courses");
        const enrollmentList = extractList(enrollmentsRes, "enrollments");

        const countsByCourseId = new Map();
        const countsByTitle = new Map();

        for (const item of enrollmentList) {
          const cid = item?.courseId ?? item?.CourseId ?? item?.course?.id ?? item?.course?._id;
          const title = (item?.courseTitle ?? item?.course?.title ?? "").trim().toLowerCase();

          if (cid !== undefined && cid !== null) {
            const key = String(cid);
            countsByCourseId.set(key, (countsByCourseId.get(key) || 0) + 1);
          } else if (title) {
            countsByTitle.set(title, (countsByTitle.get(title) || 0) + 1);
          }
        }

        const ranked = courseList
          .map((course) => {
            const idKey = String(course.id ?? course._id ?? "");
            const titleKey = (course.title || "").trim().toLowerCase();
            const enrollmentCount =
              enrollmentList.length > 0
                ? (countsByCourseId.get(idKey) ?? countsByTitle.get(titleKey) ?? 0)
                : Number(course.studentsCount ?? course.enrollmentsCount ?? 0) || 0;

            return {
              id: idKey || course.title,
              title: course.title || "Untitled Course",
              category: course.category || "",
              image: course.image || null,
              enrollments: enrollmentCount,
            };
          })
          .sort((a, b) => b.enrollments - a.enrollments)
          .slice(0, 5);

        const totalEnrollments = ranked.reduce((sum, item) => sum + item.enrollments, 0);

        const withShare = ranked.map((item) => ({
          ...item,
          share:
            totalEnrollments > 0
              ? Number(((item.enrollments / totalEnrollments) * 100).toFixed(1))
              : 0,
        }));

        if (mounted) {
          setCourses(withShare);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || "Unable to load course performance");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadCoursePerformance();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <section
      aria-label="Top Performing Courses"
      className="rounded-2xl border border-border bg-card p-6 shadow-sm flex flex-col justify-between h-full"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15">
            <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold text-main truncate">Top Performing Courses</h3>
        </div>

        <Link
          to="/courses"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-500 hover:text-blue-400 dark:text-blue-400 dark:hover:text-blue-300 transition-colors"
        >
          View All
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Body */}
      {loading ? (
        <div className="space-y-4 py-2">
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-3 animate-pulse">
              <div className="h-10 w-10 rounded-xl bg-canvas-alt shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-2/3 rounded bg-canvas-alt" />
                <div className="h-2.5 w-1/3 rounded bg-canvas-alt" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="py-8 text-center text-xs text-red-500">
          Failed to load course rankings: {error}
        </div>
      ) : courses.length === 0 ? (
        <div className="py-8 text-center">
          <BookOpen className="h-8 w-8 text-muted mx-auto mb-2 opacity-40" aria-hidden="true" />
          <p className="text-sm font-medium text-main">No courses available yet</p>
          <p className="text-xs text-muted mt-1">
            Publish courses to track enrollment performance here.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {courses.map((course, index) => {
            const { Icon, bg, color } = getCourseBadge(course.title, course.category);
            const barColor = BAR_COLORS[index % BAR_COLORS.length];

            return (
              <li key={course.id} className="flex items-center justify-between gap-3">
                {/* Left: Thumbnail / Icon + Title & Enrollments */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {course.image ? (
                    <img
                      src={course.image}
                      alt={course.title}
                      className="h-10 w-10 rounded-xl object-cover shrink-0 border border-border"
                    />
                  ) : (
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bg} ${color}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-main truncate">{course.title}</p>
                    <p className="text-xs text-muted">
                      {course.enrollments.toLocaleString()}{" "}
                      {course.enrollments === 1 ? "Enrollment" : "Enrollments"}
                    </p>
                  </div>
                </div>

                {/* Right: Percentage Share + Progress Bar */}
                <div className="w-24 shrink-0 text-right">
                  <p className="text-xs font-bold text-main tabular-nums">{course.share}%</p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-canvas-alt">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${Math.min(100, Math.max(0, course.share))}%` }}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
