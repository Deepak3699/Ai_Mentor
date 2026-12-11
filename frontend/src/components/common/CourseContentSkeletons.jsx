import React from "react";

const SkeletonBlock = ({ className = "", tone = "neutral" }) => {
  const toneClass = tone === "inverted" ? "bg-white/20" : "bg-slate-200/80 dark:bg-white/10";

  return (
    <span
      aria-hidden="true"
      className={`block rounded-lg ${toneClass} motion-safe:animate-pulse motion-reduce:animate-none ${className}`}
    />
  );
};

const SkeletonStatus = ({ label, children, className = "" }) => (
  <div role="status" aria-live="polite" aria-busy="true" className={className}>
    <span className="sr-only">{label}</span>
    <div aria-hidden="true">{children}</div>
  </div>
);

const CourseCardSkeleton = () => (
  <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
    <SkeletonBlock className="aspect-[16/8] rounded-none" />
    <div className="p-5">
      <SkeletonBlock className="h-3 w-24" />
      <SkeletonBlock className="mt-3 h-5 w-4/5" />
      <SkeletonBlock className="mt-3 h-3 w-2/3" />
      <div className="mt-5 border-t border-border pt-4">
        <SkeletonBlock className="h-10 w-full rounded-xl" />
      </div>
    </div>
  </article>
);

export function CoursesPageSkeleton({ explore = false }) {
  return (
    <SkeletonStatus label="Loading courses">
      <main className="courses-modern-page min-h-full bg-canvas-alt pb-24">
        <section className="relative z-30 bg-gradient-to-br from-[#0B1A3A] via-[#13306B] to-[#0B1A3A]">
          <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6 lg:px-8">
            <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="min-w-0">
                <SkeletonBlock tone="inverted" className="h-5 w-36 rounded-full" />
                <SkeletonBlock tone="inverted" className="mt-4 h-9 w-4/5 sm:h-11" />
                <SkeletonBlock tone="inverted" className="mt-4 h-4 w-full max-w-xl" />
                <SkeletonBlock tone="inverted" className="mt-2 h-4 w-4/5 max-w-lg" />
                <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/10 p-3 lg:flex-row lg:items-center">
                  <div className="flex gap-2">
                    <SkeletonBlock tone="inverted" className="h-11 w-32 rounded-xl" />
                    <SkeletonBlock tone="inverted" className="h-11 w-24 rounded-xl" />
                  </div>
                  <SkeletonBlock tone="inverted" className="h-11 min-w-0 flex-1 rounded-xl" />
                  <div className="flex gap-2">
                    <SkeletonBlock tone="inverted" className="h-11 w-28 rounded-xl" />
                    <SkeletonBlock tone="inverted" className="h-11 w-11 rounded-xl" />
                  </div>
                </div>
              </div>
              <div className="hidden flex-col items-center lg:flex">
                <SkeletonBlock tone="inverted" className="h-56 w-56 rounded-3xl" />
                <SkeletonBlock tone="inverted" className="mt-3 h-7 w-44" />
                <SkeletonBlock tone="inverted" className="mt-2 h-7 w-36" />
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="rounded-2xl border border-white/15 bg-white/10 px-4 py-4">
                  <SkeletonBlock tone="inverted" className="h-4 w-20" />
                  <SkeletonBlock tone="inverted" className="mt-3 h-6 w-12" />
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div className="min-w-0 flex-1">
              <SkeletonBlock className="h-7 w-56 max-w-full" />
              <SkeletonBlock className="mt-2 h-4 w-72 max-w-full" />
            </div>
            <SkeletonBlock className="h-4 w-20" />
          </div>
          <div className={explore
            ? "grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),420px))] gap-5"
            : "grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4"
          }>
            {Array.from({ length: 4 }, (_, index) => <CourseCardSkeleton key={index} />)}
          </div>
        </section>
      </main>
    </SkeletonStatus>
  );
}

export function LearningWorkspaceSkeleton({ label = "Loading lesson" }) {
  return (
    <SkeletonStatus label={label} className="lw-page">
      <div className="lw-inner">
        <nav className="lw-breadcrumb" aria-label="Lesson navigation">
          <SkeletonBlock className="h-4 w-20" />
          <SkeletonBlock className="h-3 w-3 rounded-full" />
          <SkeletonBlock className="h-4 w-28" />
          <SkeletonBlock className="h-3 w-3 rounded-full" />
          <SkeletonBlock className="h-4 w-32" />
        </nav>
        <header className="lw-heading">
          <SkeletonBlock className="h-4 w-28" />
          <SkeletonBlock className="mt-2 h-8 w-3/4 max-w-xl" />
        </header>
        <div className="lw-toolbar">
          <div className="lw-picker-trigger">
            <SkeletonBlock className="lw-icon-tile" />
            <div className="lw-picker-copy">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-4 w-48 max-w-full" />
            </div>
          </div>
          <div className="lw-toolbar-actions">
            <SkeletonBlock className="h-[42px] w-24 rounded-[10px]" />
            <SkeletonBlock className="h-[42px] w-28 rounded-[10px]" />
          </div>
          <div className="lw-progress">
            <SkeletonBlock className="mb-2 h-3 w-24" />
            <SkeletonBlock className="h-[5px] w-full rounded-full" />
          </div>
        </div>
        <div className="lw-workspace">
          <div className="lw-media-column">
            <div className="lw-video-card">
              <SkeletonBlock className="aspect-video rounded-xl bg-slate-300 dark:bg-slate-800" />
            </div>
            <div className="lw-lesson-actions">
              <SkeletonBlock className="h-10 w-28 rounded-[10px]" />
              <SkeletonBlock className="h-10 w-28 rounded-[10px]" />
            </div>
            <div className="lw-shortcuts">
              <SkeletonBlock className="h-4 w-44" />
            </div>
          </div>
        </div>
      </div>
    </SkeletonStatus>
  );
}

export function DashboardSkeleton() {
  return (
    <SkeletonStatus label="Loading dashboard">
      <main className="dashboard-content-scroll h-full min-h-0 flex-1 overflow-x-hidden overflow-y-scroll bg-canvas-alt px-4 pb-24 pt-5 sm:px-5 lg:px-6">
        <div className="dashboard-content-inner mx-auto max-w-[1500px] space-y-6">
          <section className="grid min-h-48 gap-4 rounded-3xl border border-border bg-card p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div>
              <SkeletonBlock className="h-4 w-28" />
              <SkeletonBlock className="mt-4 h-9 w-3/4 max-w-lg" />
              <SkeletonBlock className="mt-3 h-4 w-full max-w-xl" />
              <SkeletonBlock className="mt-2 h-4 w-4/5 max-w-lg" />
            </div>
            <SkeletonBlock className="h-11 w-40 rounded-xl" />
          </section>
          <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Learning summary">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
                <SkeletonBlock className="h-10 w-10 rounded-xl" />
                <SkeletonBlock className="mt-4 h-8 w-16" />
                <SkeletonBlock className="mt-2 h-4 w-28 max-w-full" />
              </div>
            ))}
          </section>
          <SkeletonBlock className="min-h-36 rounded-3xl" />
          <SkeletonBlock className="min-h-48 rounded-3xl" />
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.85fr)]">
            <div className="flex flex-col gap-6">
              <SkeletonBlock className="min-h-64 rounded-3xl" />
              <div className="grid gap-6 md:grid-cols-2">
                <SkeletonBlock className="min-h-48 rounded-3xl" />
                <SkeletonBlock className="min-h-48 rounded-3xl" />
              </div>
            </div>
            <div className="flex flex-col gap-6">
              <SkeletonBlock className="min-h-40 rounded-3xl" />
              <SkeletonBlock className="min-h-48 rounded-3xl" />
            </div>
          </div>
          <SkeletonBlock className="min-h-56 rounded-3xl" />
          <section>
            <div className="mb-4 flex items-center justify-between">
              <SkeletonBlock className="h-7 w-40" />
              <SkeletonBlock className="h-9 w-20 rounded-xl" />
            </div>
            <div className="flex gap-5 overflow-hidden">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="w-[300px] flex-none overflow-hidden rounded-2xl border border-border bg-card sm:w-[330px]">
                  <SkeletonBlock className="aspect-[16/9] rounded-none" />
                  <div className="space-y-3 p-5">
                    <SkeletonBlock className="h-5 w-3/4" />
                    <SkeletonBlock className="h-4 w-2/3" />
                    <SkeletonBlock className="mt-5 h-10 w-full rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </SkeletonStatus>
  );
}
