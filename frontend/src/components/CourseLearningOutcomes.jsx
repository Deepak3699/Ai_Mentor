function getGoalText(goal) {
  if (typeof goal === "string") return goal.trim();
  if (goal && typeof goal.text === "string") return goal.text.trim();
  return "";
}

function getLessonId(lesson) {
  const id = lesson?.id;
  return id == null || id === "" ? null : String(id);
}

function getCompletedLessonId(completion) {
  const id =
    completion && typeof completion === "object"
      ? (completion.lessonId ?? completion.id)
      : completion;
  return id == null || id === "" ? null : String(id);
}

export default function CourseLearningOutcomes({
  goals = [],
  modules = [],
  completedLessons = [],
  onOpenLesson,
}) {
  const learningGoals = Array.isArray(goals) ? goals.map(getGoalText).filter(Boolean) : [];
  const completions = new Set(
    (Array.isArray(completedLessons) ? completedLessons : [])
      .map(getCompletedLessonId)
      .filter(Boolean),
  );
  const milestones = (Array.isArray(modules) ? modules : [])
    .map((module, index) => ({
      module,
      index,
      lessons: Array.isArray(module?.lessons) ? module.lessons : [],
    }))
    .filter(({ lessons }) => lessons.length > 0);

  return (
    <section
      aria-labelledby="course-learning-outcomes-title"
      className="grid gap-6 rounded-xl border border-border bg-card p-5 sm:p-6"
    >
      <div>
        <h2 id="course-learning-outcomes-title" className="text-lg font-semibold">
          What you'll learn
        </h2>
        {learningGoals.length > 0 ? (
          <ul role="list" className="mt-4 grid gap-3 text-sm text-muted sm:grid-cols-2">
            {learningGoals.map((goal, index) => (
              <li key={`${goal}-${index}`} className="flex items-start gap-3">
                <span aria-hidden="true" className="mt-0.5 text-emerald-500">
                  ✓
                </span>
                <span>{goal}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Learning outcomes haven't been added for this course yet.
          </p>
        )}
      </div>

      <div>
        <h3 className="text-base font-semibold">Course milestones</h3>
        {milestones.length > 0 ? (
          <ol role="list" className="mt-3 grid gap-3 sm:grid-cols-2">
            {milestones.map(({ module, index, lessons }) => {
              const completedCount = lessons.filter((lesson) => {
                const lessonId = getLessonId(lesson);
                return lessonId !== null && completions.has(lessonId);
              }).length;
              const title = module.title || `Module ${index + 1}`;
              const nextLesson =
                lessons.find((lesson) => {
                  const lessonId = getLessonId(lesson);
                  return lessonId !== null && !completions.has(lessonId);
                }) || lessons.find((lesson) => getLessonId(lesson) !== null);
              const nextLessonId = getLessonId(nextLesson);

              return (
                <li
                  key={module.id ?? index}
                  className="min-w-0 rounded-lg border border-border p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h4 className="min-w-0 break-words text-sm font-semibold text-main">{title}</h4>
                    <span className="shrink-0 text-xs text-muted">
                      {completedCount} of {lessons.length} lessons
                    </span>
                  </div>
                  <progress
                    className="mt-3 w-full accent-emerald-600"
                    aria-label={`${title} progress`}
                    max={lessons.length}
                    value={completedCount}
                  />
                  <div className="mt-3">
                    {onOpenLesson && nextLessonId !== null ? (
                      <button
                        type="button"
                        onClick={() => onOpenLesson(nextLesson.id)}
                        className="text-sm font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        {completedCount === lessons.length ? "Review module" : "Continue module"}
                      </button>
                    ) : (
                      <a
                        href={`#course-module-${index}`}
                        className="text-sm font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        View module
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Course milestones aren't available yet.
          </p>
        )}
      </div>
    </section>
  );
}
