import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronRight, RefreshCw } from "lucide-react";
import CourseStatusDropdown from "../components/CourseStatusDropdown";
import { useToast } from "../context/ToastContext";
import { callApi } from "../utils/api";

export default function CourseDetailsPage({ courseId }) {
    const { showToast } = useToast();
    const [course, setCourse] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notFound, setNotFound] = useState(false);

    const fetchCourse = useCallback(async () => {
        setLoading(true);
        setError("");
        setNotFound(false);

        try {
            const data = await callApi("/admin/courses");
            const list = Array.isArray(data?.data)
                ? data.data
                : Array.isArray(data)
                    ? data
                    : [];
            const found = list.find((c) => String(c.id) === String(courseId));

            if (!found) {
                setCourse(null);
                setNotFound(true);
            } else {
                setCourse(found);
            }
        } catch (err) {
            setError(err?.message || "Failed to load course details.");
        } finally {
            setLoading(false);
        }
    }, [courseId]);

    useEffect(() => {
        fetchCourse();
    }, [fetchCourse]);

    const handleStatusChange = async (id, newStatus) => {
        if (!course) return;
        const previous = course;
        setCourse({ ...course, status: newStatus, deletedAt: null });

        try {
            await callApi(`/admin/courses/${id}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status: newStatus }),
            });
            showToast(`Course status updated to ${newStatus}`, "success");
        } catch (err) {
            setCourse(previous);
            showToast("Failed to update status: " + (err?.message || "Unknown error"), "error");
        }
    };

    if (loading) {
        return (
            <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6 animate-pulse">
                <div className="h-4 w-48 rounded bg-slate-200 dark:bg-slate-700" />
                <div className="h-8 w-2/3 rounded bg-slate-200 dark:bg-slate-700" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    {Array.from({ length: 6 }).map((_, idx) => (
                        <div key={idx} className="space-y-2">
                            <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-700" />
                            <div className="h-5 w-36 rounded bg-slate-200 dark:bg-slate-700" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="p-4 sm:p-6 max-w-2xl mx-auto">
                <div className="p-6 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-center space-y-4">
                    <h2 className="text-lg font-semibold text-red-700 dark:text-red-400">
                        Could not load course
                    </h2>
                    <p className="text-sm text-red-600 dark:text-red-300">{error}</p>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                            type="button"
                            onClick={fetchCourse}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                        >
                            <RefreshCw className="w-4 h-4" />
                            Try again
                        </button>
                        <Link
                            to="/courses"
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Back to courses
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    if (notFound || !course) {
        return (
            <div className="p-4 sm:p-6 max-w-2xl mx-auto">
                <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-4">
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                        Course not found
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        We couldn&apos;t find a course with ID <span className="font-mono">{courseId}</span>.
                    </p>
                    <Link
                        to="/courses"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Back to courses
                    </Link>
                </div>
            </div>
        );
    }

    const statusText = course.status || "Published";
    const priceDisplay =
        course.priceValue != null && course.priceValue !== ""
  ? Number(course.priceValue) === 0
    ? "Free"
    : `${course.priceValue} ${course.currency || "INR"}`
  : "Free";
    const addedOn = course.createdAt ? new Date(course.createdAt).toLocaleDateString() : "—";
    const imageUrl = course.image || course.thumbnail || course.thumbnailUrl;
    const enrollmentCount = course.enrollmentCount ?? course.enrollmentsCount;

    return (
        <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
            {/* Breadcrumb */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 flex-wrap">
                <Link
                    to="/courses"
                    className="hover:underline text-slate-700 dark:text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 rounded"
                >
                    Courses
                </Link>
                <ChevronRight className="w-4 h-4 shrink-0" />
                <span className="text-slate-900 dark:text-slate-100 font-medium truncate">
                    {course.title}
                </span>
            </nav>

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="space-y-2">
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 break-words">
                        {course.title}
                    </h1>
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                            {statusText}
                        </span>
                        {course.category && (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                {course.category}
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                    <CourseStatusDropdown
                        courseId={course.id}
                        currentStatus={statusText}
                        onStatusChange={handleStatusChange}
                    />
                </div>
            </div>

            {/* Optional image */}
            {imageUrl && (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                    <img
                        src={imageUrl}
                        alt={course.title}
                        className="w-full max-h-72 object-cover"
                    />
                </div>
            )}

            {/* Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Course ID
                    </dt>
                    <dd className="mt-1 text-sm font-mono text-slate-900 dark:text-slate-100 break-all">
                        {course.id}
                    </dd>
                </div>

                <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Category
                    </dt>
                    <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                        {course.category || "—"}
                    </dd>
                </div>

                <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Price
                    </dt>
                    <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                        {priceDisplay}
                    </dd>
                </div>

                <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Added On
                    </dt>
                    <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                        {addedOn}
                    </dd>
                </div>

                <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Status
                    </dt>
                    <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                        {statusText}
                    </dd>
                </div>

                {enrollmentCount !== undefined && enrollmentCount !== null && (
                    <div>
                        <dt className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Enrollments
                        </dt>
                        <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                            {enrollmentCount}
                        </dd>
                    </div>
                )}
            </div>

            {/* Optional description */}
            {course.description && (
                <div className="p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Description
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                        {course.description}
                    </p>
                </div>
            )}
        </div>
    );
}
