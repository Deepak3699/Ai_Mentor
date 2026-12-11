import { getAccessToken } from "../utils/oauthClient.js";
import { Course, Module, Lesson, LessonContent } from "../models/modelAssociations.js";
import { sequelize } from "../config/db.js";
import { sendServerError, logServerError, dependencyFailure } from "../utils/apiError.js";
import { courseDuration } from "../utils/courseDuration.js";
import { getAIServiceHeaders } from "../utils/aiService.js";
import { AppError, ForbiddenError, NotFoundError, forwardError } from "../utils/error.js";

/* =========================
   HELPERS
========================= */

// Stable client message for any AI/syllabus failure (details go to logs only)
const syllabusUnavailable = (req, res) =>
  res.status(500).json({
    success: false,
    message: "Syllabus generation is temporarily unavailable",
    requestId: req.id,
  });

const parseLessonsCount = (lessons) => {
  if (typeof lessons !== "string") return 0;

  try {
    if (lessons.includes(" of ")) {
      const value = parseInt(lessons.split(" of ")[1], 10);
      return Number.isNaN(value) ? 0 : value;
    }

    const value = parseInt(lessons.split(" ")[0], 10);
    return Number.isNaN(value) ? 0 : value;
  } catch {
    return 0;
  }
};

const formatCourse = (course) => ({
  id: course.id,
  title: course.title,
  category: course.category,
  categoryColor: course.categoryColor,
  level: course.level,
  lessons: course.lessons,
  lessonsCount: course.lessonsCount ?? parseLessonsCount(course.lessons),
  price: course.price,
  priceValue: course.priceValue,
  currency: course.currency,
  rating: course.rating,
  students: course.students,
  studentsCount: course.studentsCount,
  image: course.image,
  isBookmarked: course.isBookmarked,
});

const getCourses = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;

    const sanitizedPage = page > 0 ? page : 1;
    const sanitizedLimit = limit > 0 ? limit : 10;
    const offset = (sanitizedPage - 1) * sanitizedLimit;

    const { rows } = await Course.findAndCountAll({
      where: { status: "published" },
      order: [["createdAt", "ASC"]],
      limit: sanitizedLimit,
      offset: offset,
    });

    // Directly return the mapped array so the frontend doesn't break
    res.json(rows.map(formatCourse));
  } catch (error) {
    console.error("GET COURSES ERROR:", error);
    return forwardError(
      next,
      res,
      new AppError(
        "Internal Server Error",
        500,
        "INTERNAL_SERVER_ERROR",
        [],
        error?.message || "Failed to load courses",
      ),
    );
  }
};

const getCourseById = async (req, res, next) => {
  try {
    const courseId = String(req.params.id);

    const course = await Course.findByPk(courseId);

    if (!course) {
      return forwardError(next, res, new NotFoundError("Course not found"));
    }

    // Block access to disabled/deleted courses — NO exceptions
    if (course.status !== "published") {
      return forwardError(next, res, new ForbiddenError("This course is not currently available."));
    }

    res.json(formatCourse(course));
  } catch (error) {
    console.error("GET COURSE BY ID ERROR:", error);
    return forwardError(
      next,
      res,
      new AppError(
        "Internal Server Error",
        500,
        "INTERNAL_SERVER_ERROR",
        [],
        error?.message || "Failed to load course",
      ),
    );
  }
};

/* =========================
   GET MY COURSES (DB)
========================= */
const getMyCourses = async (req, res) => {
  try {
    if (!req.user) {
      return res.json([]);
    }

    const purchasedIds = req.user.purchasedCourses?.map((c) => String(c.courseId)) || [];

    if (purchasedIds.length === 0) {
      return res.json([]);
    }

    const myCourses = await Course.findAll({
      where: {
        id: purchasedIds,
        status: "published",
      },
      order: [["createdAt", "ASC"]],
      include: [
        {
          model: Module,
          as: "modules",
          attributes: ["id"],
          include: [{ model: Lesson, as: "lessons", attributes: ["id", "duration"] }],
        },
      ],
    });

    res.json(
      myCourses.map((course) => ({
        id: course.id,
        title: course.title,
        category: course.category,
        level: course.level,
        lessons: course.lessons,
        lessonsCount: course.lessonsCount ?? parseLessonsCount(course.lessons),
        image: course.image,
        duration: courseDuration(course.modules),
      })),
    );
  } catch (error) {
    console.error("MY COURSES ERROR:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch your courses. Please try again.",
    });
  }
};

/* =========================
   GET COURSE LEARNING DATA (DB)
========================= */
const getCourseLearningData = async (req, res, next) => {
  try {
    const courseId = String(req.params.id);

    const course = await Course.findByPk(courseId);

    if (!course) {
      return forwardError(next, res, new NotFoundError("Learning data not found"));
    }

    // Disabled = completely blocked for ALL users, including enrolled
    if (course.status === "disabled") {
      return forwardError(next, res, new ForbiddenError("This course is currently disabled."));
    }

    // Deleted = not found
    if (course.status === "deleted") {
      return forwardError(next, res, new NotFoundError("Learning data not found"));
    }
    // Check if user purchased/enrolled in the course
    const purchasedCourses = req.user.purchasedCourses?.map((c) => String(c.courseId)) || [];

    const hasAccess = purchasedCourses.includes(String(course.id));

    const priceValue = parseFloat(course.priceValue) || 0;
    const isFree = priceValue === 0;

    if (!hasAccess && req.user.role !== "admin" && !isFree) {
      return forwardError(
        next,
        res,
        new ForbiddenError("Access denied. Please purchase/enroll in this course."),
      );
    }

    const modules = await Module.findAll({
      where: { courseId },
      order: [
        ["order", "ASC"],
        ["createdAt", "ASC"],
      ],
    });

    const formattedModules = await Promise.all(
      modules.map(async (module) => {
        const lessons = await Lesson.findAll({
          where: { moduleId: module.id },
          include: [
            {
              model: LessonContent,
              as: "content",
              required: false,
            },
          ],
          order: [
            ["order", "ASC"],
            ["createdAt", "ASC"],
          ],
        });

        return {
          id: module.id,
          title: module.title,
          lessons: lessons.map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            duration: lesson.duration,
            completed: lesson.completed,
            playing: lesson.playing,
            type: lesson.type,
            youtubeUrl: lesson.youtubeUrl,
            videoUrl: lesson.videoUrl,
            content: lesson.content
              ? {
                  introduction: lesson.content.introduction,
                  keyConcepts: lesson.content.keyConcepts,
                }
              : undefined,
          })),
        };
      }),
    );

    let currentLesson = null;

    for (const module of formattedModules) {
      const firstLesson = module.lessons?.[0];
      if (firstLesson) {
        currentLesson = {
          ...firstLesson,
          module: module.title,
        };
        break;
      }
    }

    res.json({
      modules: formattedModules,
      course: {
        id: course.id,
        title: course.title,
        subtitle: course.category,
        logo: course.image,
        progress: 0,
      },
      currentLesson,
    });
  } catch (error) {
    console.error("GET COURSE LEARNING DATA ERROR:", error);
    return forwardError(
      next,
      res,
      new AppError(
        "Internal Server Error",
        500,
        "INTERNAL_SERVER_ERROR",
        [],
        error?.message || "Failed to load learning data",
      ),
    );
  }
};

/* =================================
   GET COURSE AND LESSON TITLES
===================================== */
const getCourseAndLessonTitles = async (courseId, lessonId) => {
  try {
    const course = await Course.findByPk(courseId);
    const lesson = await Lesson.findByPk(lessonId);

    if (!course || !lesson) return null;

    const module = await Module.findOne({
      where: { id: lesson.moduleId, courseId: course.id },
    });

    if (!module) return null;

    return {
      courseTitle: course.title || null,
      lessonTitle: lesson.title || null,
    };
  } catch (error) {
    console.error("Error reading course/lesson titles:", error);
    return null;
  }
};

/* =========================
   GET STATS CARDS (DB)
========================= */
const getStatsCards = async (req, res, next) => {
  try {
    const totalCourses = await Course.count({ where: { status: "published" } });

    res.json({
      totalCourses,
      completedCourses: 0,
      hoursLearned: 0,
      certificates: 0,
    });
  } catch (error) {
    console.error("GET STATS CARDS ERROR:", error);
    return forwardError(
      next,
      res,
      new AppError(
        "Internal Server Error",
        500,
        "INTERNAL_SERVER_ERROR",
        [],
        error?.message || "Failed to load stats",
      ),
    );
  }
};

/* =========================
   ADMIN STUBS (UNCHANGED)
========================= */
const addCourse = async (req, res, _next) => {
  try {
    const course = await Course.create({
      ...req.body,
      status: "published",
    });
    res.status(201).json(course);
  } catch (error) {
    return sendServerError(req, res, error, "courseController.addCourse");
  }
};

const deleteCourse = async (req, res, next) => {
  try {
    const deletedCount = await Course.destroy({ where: { id: req.params.id } });
    if (deletedCount === 0) {
      return forwardError(next, res, new NotFoundError("Course not found"));
    }
    res.json({ message: "Course deleted successfully" });
  } catch (error) {
    return sendServerError(req, res, error, "courseController.deleteCourse");
  }
};

const updateLessonVideo = async (req, res, next) => {
  try {
    const { courseId, lessonId } = req.params;
    const { videoUrl } = req.body;

    const course = await Course.findByPk(courseId);
    if (!course) {
      return forwardError(next, res, new NotFoundError("Course not found"));
    }

    const lesson = await Lesson.findByPk(lessonId);
    if (!lesson) {
      return forwardError(next, res, new NotFoundError("Lesson not found"));
    }

    const module = await Module.findOne({
      where: { id: lesson.moduleId, courseId: course.id },
    });
    if (!module) {
      return forwardError(
        next,
        res,
        new NotFoundError("Lesson does not belong to the specified course"),
      );
    }

    lesson.youtubeUrl = videoUrl;
    await lesson.save();

    return res.json(lesson);
  } catch (error) {
    return sendServerError(req, res, error, "courseController.updateLessonVideo");
  }
};

const addSubtopics = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const { moduleId, subtopics } = req.body;

    const outcome = await sequelize.transaction(async (transaction) => {
      const course = await Course.findByPk(courseId, { transaction });
      if (!course) return { missing: "course" };

      const module = await Module.findOne({
        where: { id: moduleId, courseId },
        transaction,
        lock: true,
      });
      if (!module) return { missing: "module" };

      const maxOrder =
        (await Lesson.max("order", {
          where: { moduleId },
          transaction,
        })) || 0;

      const results = [];
      for (const [index, subtopic] of subtopics.entries()) {
        const topics = subtopic.topics ?? [];
        const tools = subtopic.tools ?? [];
        const activities = subtopic.activities ?? [];

        const lesson = await Lesson.create(
          {
            moduleId,
            title: subtopic.title,
            duration: "5 mins",
            type: "text",
            order: maxOrder + index + 1,
          },
          { transaction },
        );

        await LessonContent.create(
          {
            lessonId: lesson.id,
            introduction: subtopic.goal ?? null,
            keyConcepts: { topics, tools, activities },
          },
          { transaction },
        );

        results.push({
          id: lesson.id,
          title: subtopic.title,
          goal: subtopic.goal ?? null,
          topics,
          tools,
          activities,
        });
      }
      return { results };
    });

    if (outcome.missing === "course") {
      return forwardError(next, res, new NotFoundError("Course not found"));
    }
    if (outcome.missing === "module") {
      return forwardError(next, res, new NotFoundError("Module not found for this course"));
    }

    return res.status(201).json(outcome.results);
  } catch (error) {
    return sendServerError(req, res, error, "courseController.addSubtopics");
  }
};

const hasValidTitledItems = (items) =>
  Array.isArray(items) &&
  items.every(
    (item) =>
      item !== null &&
      typeof item === "object" &&
      !Array.isArray(item) &&
      typeof item.title === "string" &&
      item.title.trim().length > 0,
  ) &&
  new Set(items.map((item) => item.title.trim().toLowerCase())).size === items.length;

const hasValidLessons = (lessons) =>
  hasValidTitledItems(lessons) &&
  lessons.every(
    (lesson) =>
      (lesson.duration === undefined || typeof lesson.duration === "string") &&
      (lesson.type === undefined || typeof lesson.type === "string"),
  );

const addLessons = async (req, res, next) => {
  try {
    const { courseId, moduleId } = req.params;
    const lessons = req.body?.lessons;

    if (!hasValidLessons(lessons)) {
      return res.status(400).json({
        success: false,
        error: { code: "BAD_REQUEST", message: "Invalid lessons payload", details: [] },
      });
    }

    const createdLessons = await sequelize.transaction(async (transaction) => {
      const module = await Module.findOne({
        where: { id: moduleId, courseId },
        transaction,
        lock: true,
      });

      if (!module) return null;

      const maxOrder =
        (await Lesson.max("order", {
          where: { moduleId },
          transaction,
        })) || 0;

      const results = [];
      for (const [index, lesson] of lessons.entries()) {
        results.push(
          await Lesson.create(
            {
              moduleId,
              title: lesson.title.trim(),
              duration: lesson.duration || "5 mins",
              type: lesson.type || "video",
              order: maxOrder + index + 1,
            },
            { transaction },
          ),
        );
      }
      return results;
    });

    if (createdLessons === null) {
      return forwardError(
        next,
        res,
        new NotFoundError("Module not found for the specified course"),
      );
    }

    return res.status(201).json(createdLessons);
  } catch (error) {
    return forwardError(
      next,
      res,
      new AppError(
        "Internal Server Error",
        500,
        "INTERNAL_SERVER_ERROR",
        [],
        error?.message || "Failed to add lessons",
      ),
    );
  }
};

const addModules = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const modules = req.body?.modules;

    if (!hasValidTitledItems(modules)) {
      return res.status(400).json({
        success: false,
        error: { code: "BAD_REQUEST", message: "Invalid modules payload", details: [] },
      });
    }

    const createdModules = await sequelize.transaction(async (transaction) => {
      const course = await Course.findByPk(courseId, {
        transaction,
        lock: true,
      });

      if (!course) return null;

      const maxOrder =
        (await Module.max("order", {
          where: { courseId },
          transaction,
        })) || 0;

      const results = [];
      for (const [index, module] of modules.entries()) {
        results.push(
          await Module.create(
            {
              courseId,
              title: module.title.trim(),
              order: maxOrder + index + 1,
            },
            { transaction },
          ),
        );
      }
      return results;
    });

    if (createdModules === null) {
      return forwardError(next, res, new NotFoundError("Course not found"));
    }

    return res.status(201).json(createdModules);
  } catch (error) {
    return forwardError(
      next,
      res,
      new AppError(
        "Internal Server Error",
        500,
        "INTERNAL_SERVER_ERROR",
        [],
        error?.message || "Failed to add modules",
      ),
    );
  }
};

const generateCourseSyllabusWithAI = async (req, res, next) => {
  try {
    const { id } = req.params;
    const course = await Course.findByPk(id);
    if (!course) return forwardError(next, res, new NotFoundError("Course not found"));

    // 1. Get OAuth2 service token and call Python AI Service
    const accessToken = await getAccessToken().catch(() => null);

    if (!accessToken) {
      logServerError(req, dependencyFailure("AI_SERVICE_AUTH_FAILED"), "generateSyllabus.auth");
      return syllabusUnavailable(req, res);
    }

    const aiResponse = await fetch(`${process.env.AI_SERVICE_URL}/generate-syllabus`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        ...getAIServiceHeaders(),
      },
      body: JSON.stringify({
        course_title: course.title,
        category: course.category,
      }),
    }).catch(() => null);

    // fetch failed (service down, connection refused): log a fixed code, never the error text
    if (!aiResponse) {
      logServerError(req, dependencyFailure("AI_SERVICE_UNREACHABLE"), "generateSyllabus.provider");
      return syllabusUnavailable(req, res);
    }
    if (!aiResponse.ok) {
      logServerError(
        req,
        dependencyFailure("AI_SERVICE_BAD_STATUS", aiResponse.status),
        "generateSyllabus.provider",
      );
      return syllabusUnavailable(req, res);
    }

    const data = await aiResponse.json();
    if (data.error) {
      logServerError(
        req,
        dependencyFailure("AI_SERVICE_ERROR_PAYLOAD"),
        "generateSyllabus.provider",
      );
      return syllabusUnavailable(req, res);
    }

    // 2. Insert into DB
    let moduleOrder = 1;
    for (const mod of data.modules) {
      const newModule = await Module.create({
        courseId: course.id,
        title: mod.title,
        order: moduleOrder++,
      });

      let lessonOrder = 1;
      for (const les of mod.lessons) {
        await Lesson.create({
          moduleId: newModule.id,
          title: les.title,
          duration: les.duration || "5 mins",
          type: les.type || "video",
          order: lessonOrder++,
        });
      }
    }

    res.json({ message: "Syllabus generated successfully", data: data });
  } catch (error) {
    return sendServerError(req, res, error, "courseController.generateSyllabus");
  }
};

/* =========================
   GET RECOMMENDED COURSES (DB)
========================= */
const getRecommendedCourses = async (req, res) => {
  try {
    const parsedLimit = parseInt(req.query?.limit, 10);
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 10) : 4;

    const publishedCourses = await Course.findAll({
      where: { status: "published" },
      order: [["createdAt", "ASC"]],
    });

    const purchasedIds = new Set(
      (req.user?.purchasedCourses || [])
        .map((entry) => entry?.courseId ?? entry?.id ?? entry?.course?.id)
        .filter((id) => id !== undefined && id !== null)
        .map((id) => String(id)),
    );

    const enrolledCourses = publishedCourses.filter((c) => purchasedIds.has(String(c.id)));
    const candidateCourses = publishedCourses.filter((c) => !purchasedIds.has(String(c.id)));

    const preferredCategories = new Map();
    const preferredLevels = new Set();

    for (const enrolled of enrolledCourses) {
      if (enrolled.category) {
        const key = enrolled.category.trim().toLowerCase();
        preferredCategories.set(key, (preferredCategories.get(key) || 0) + 1);
      }
      if (enrolled.level) {
        preferredLevels.add(enrolled.level.trim().toLowerCase());
      }
    }

    const scored = candidateCourses.map((course) => {
      const catKey = (course.category || "").trim().toLowerCase();
      const levelKey = (course.level || "").trim().toLowerCase();
      const rating = Number(course.rating) || 0;
      const studentsCount = Number(course.studentsCount) || 0;

      let score = 0;
      let reason = "";

      const categoryMatches = preferredCategories.get(catKey) || 0;
      if (categoryMatches > 0) {
        score += 4 * categoryMatches;
        reason = `Matches your interest in ${course.category}`;
      }

      if (levelKey && preferredLevels.has(levelKey)) {
        score += 2;
        if (!reason) {
          reason = `Fits your ${course.level} learning level`;
        }
      }

      if (rating >= 4.5) {
        score += 1;
        if (!reason) {
          reason = `Highly rated (${rating.toFixed(1)}★)`;
        }
      }

      if (!reason) {
        if (levelKey === "beginner") {
          reason = `Beginner-friendly ${course.category} course`;
        } else if (studentsCount > 0) {
          reason = `Popular in ${course.category}`;
        } else {
          reason = `Explore ${course.category}`;
        }
      }

      return {
        course,
        score,
        rating,
        studentsCount,
        reason,
      };
    });

    scored.sort(
      (a, b) =>
        b.score - a.score ||
        b.rating - a.rating ||
        b.studentsCount - a.studentsCount ||
        Number(a.course.id) - Number(b.course.id),
    );

    const recommendations = scored.slice(0, limit).map(({ course, reason }) => ({
      ...formatCourse(course),
      reason,
    }));

    return res.json({ recommendations, total: recommendations.length });
  } catch (error) {
    console.error("RECOMMENDED COURSES ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load recommended courses. Please try again.",
    });
  }
};

/* =========================
   EXPORTS
========================= */
export {
  getCourses,
  getCourseById,
  getCourseLearningData,
  getCourseAndLessonTitles,
  getStatsCards,
  getMyCourses,
  addCourse,
  deleteCourse,
  updateLessonVideo,
  addSubtopics,
  addLessons,
  addModules,
  generateCourseSyllabusWithAI,
  getRecommendedCourses,
};
