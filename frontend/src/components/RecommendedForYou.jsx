import { useCallback, useEffect, useState } from "react";
import { BookOpen, Layers3, RefreshCw, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";

const CourseCard = ({ course }) => {
  const isFree = Number(course.priceValue || 0) === 0;

  return (
    <article className="group relative flex min-h-[210px] flex-col rounded-2xl border border-border/80 bg-canvas-alt p-4 transition-all duration-200 hover:-translate-y-1 hover:border-blue-500/30 hover:shadow-lg dark:hover:border-blue-400/30">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-blue-600 shadow-sm group-hover:scale-105 dark:text-blue-300">
          <BookOpen className="h-5 w-5" aria-hidden="true" />
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            isFree
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
              : "bg-blue-500/10 text-blue-600 dark:text-blue-300"
          }`}
        >
          {isFree ? "Free" : `₹${course.priceValue}`}
        </span>
      </div>

      <h3 className="line-clamp-1 text-[15px] font-bold tracking-tight text-main">
        {course.title}
      </h3>
      <p className="mt-1 text-xs font-medium text-muted">{course.category}</p>

      {course.reason && (
        <p className="mt-2.5 rounded-lg bg-violet-500/10 px-2.5 py-1.5 text-[11px] font-medium text-violet-700 dark:text-violet-300">
          {course.reason}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-muted">
        {course.lessons && <span>{course.lessons}</span>}
        {course.level && (
          <span className="inline-flex items-center gap-1">
            <Layers3
              className="h-3.5 w-3.5 text-violet-500 dark:text-violet-300"
              aria-hidden="true"
            />
            {course.level}
          </span>
        )}
      </div>

      <Link
        to={`/course-preview/${course.id}`}
        className="mt-auto inline-flex w-fit items-center pt-4 text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-300 dark:hover:text-blue-200"
      >
        View Course →
      </Link>
    </article>
  );
};

const RecommendedForYou = () => {
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadRecommendations = useCallback(async () => {
    setLoading(true);
    setError(false);

    try {
      const token = localStorage.getItem("token");
      const res = await apiFetch("/api/courses/recommendations", {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      if (!res.ok) {
        throw new Error("Failed to load recommendations");
      }

      const data = await res.json();
      setRecommendations(Array.isArray(data?.recommendations) ? data.recommendations : []);
    } catch {
      setError(true);
      setRecommendations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  return (
    <section
      aria-label="Recommended For You"
      className="mt-6 w-full rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600 ring-1 ring-violet-200/70 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/20">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-main">Recommended For You</h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              Based on your learning history and goals
            </p>
          </div>
        </div>
        <Link
          to="/courses"
          className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-blue-600 hover:bg-blue-500/10 dark:text-blue-300"
        >
          View All →
        </Link>
      </div>

      {loading ? (
        <div
          aria-busy="true"
          aria-label="Loading recommendations"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
        >
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-[210px] animate-pulse rounded-2xl border border-border/60 bg-canvas-alt p-4"
            />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border/60 bg-canvas-alt p-6 text-center">
          <p className="text-sm font-medium text-main">Unable to load recommendations right now.</p>
          <button
            type="button"
            onClick={loadRecommendations}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : recommendations.length === 0 ? (
        <div className="rounded-2xl border border-border/60 bg-canvas-alt p-6 text-center">
          <p className="text-sm font-medium text-main">
            No new course recommendations available right now.
          </p>
          <Link
            to="/courses"
            className="mt-2 inline-block text-xs font-bold text-blue-600 hover:underline dark:text-blue-300"
          >
            Browse all courses →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {recommendations.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      )}
    </section>
  );
};

export default RecommendedForYou;
