export const detectIntent = (message) => {
  const text = message.toLowerCase();

  // =========================
  // INFORMATION INTENTS FIRST
  // =========================

  if (
    text.includes("enrolled course") ||
    text.includes("my courses") ||
    text.includes("courses enrolled") ||
    text.includes("what courses am i enrolled in") ||
    text.includes("which courses am i enrolled in")
  ) {
    return {
      type: "course_info",
    };
  }

  if (
    text.includes("my preferences") ||
    text.includes("what are my preferences") ||
    text.includes("show my preferences") ||
    text.includes("what is my learning goal") ||
    text.includes("show my learning goal") ||
    text.includes("what is my learning style") ||
    text.includes("show my learning style") ||
    text.includes("what is my experience level") ||
    text.includes("show my experience level")
  ) {
    return {
      type: "preference_info",
    };
  }

  if (
    text.includes("my settings") ||
    text.includes("show my settings") ||
    text.includes("what are my settings") ||
    text.includes("current language setting") ||
    text.includes("what language is my app set to")
  ) {
    return {
      type: "settings_info",
    };
  }

  if (
    text.includes("progress") ||
    text.includes("how am i doing") ||
    text.includes("completed lessons") ||
    text.includes("learning progress") ||
    text.includes("course progress")
  ) {
    return {
      type: "progress_info",
    };
  }

  if (
    text.includes("current lesson") ||
    text.includes("where was i") ||
    text.includes("continue learning")
  ) {
    return {
      type: "current_lesson",
    };
  }

  // =========================
  // NAVIGATION INTENTS
  // =========================

  if (
    text.includes("go to settings") ||
    text.includes("open settings") ||
    text.includes("take me to settings")
  ) {
    return {
      type: "navigation",
      route: "/settings",
    };
  }

  if (
    text.includes("go to preferences") ||
    text.includes("open preferences") ||
    text.includes("take me to preferences")
  ) {
    return {
      type: "navigation",
      route: "/settings",
    };
  }

  if (text.includes("go to community") || text.includes("open community")) {
    return {
      type: "navigation",
      route: "/discussions",
    };
  }

  if (
    text.includes("go to courses") ||
    text.includes("open courses") ||
    text.includes("browse courses")
  ) {
    return {
      type: "navigation",
      route: "/courses",
    };
  }

  if (text.includes("watch history") || text.includes("open watch history")) {
    return {
      type: "navigation",
      route: "/watchedvideos",
    };
  }

  if (text.includes("go to dashboard") || text.includes("open dashboard")) {
    return {
      type: "navigation",
      route: "/dashboard",
    };
  }

  if (text.includes("go to analytics") || text.includes("open analytics")) {
    return {
      type: "navigation",
      route: "/analytics",
    };
  }

  if (text.includes("go to certificates") || text.includes("open certificates")) {
    return {
      type: "navigation",
      route: "/certificates",
    };
  }

  if (text.includes("go to reports") || text.includes("open reports")) {
    return {
      type: "navigation",
      route: "/report",
    };
  }

  return {
    type: "ai",
  };
};
