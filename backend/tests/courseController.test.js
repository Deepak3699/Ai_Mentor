import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";

const associations = await import("../models/modelAssociations.js");
const { Course, Module, Lesson, LessonContent } = associations;
const { sequelize } = await import("../config/db.js");
const { addLessonsSchema, updateLessonVideoSchema } = await import("../schemas/courseSchema.js");
const validate = (await import("../middleware/validate.js")).default;
const { protect, admin } = await import("../middleware/authMiddleware.js");
const {
  addCourse,
  addLessons,
  addModules,
  deleteCourse,
  getCourseById,
  getCourseLearningData,
  getCourses,
  getMyCourses,
  getStatsCards,
  updateLessonVideo,
  getRecommendedCourses,
} = await import("../controllers/courseController.js");

const originals = {
  courseFindAndCountAll: Course.findAndCountAll,
  courseFindByPk: Course.findByPk,
  courseFindAll: Course.findAll,
  moduleFindOne: Module.findOne,
  courseCount: Course.count,
  courseCreate: Course.create,
  courseDestroy: Course.destroy,
  moduleFindAll: Module.findAll,
  moduleMax: Module.max,
  moduleCreate: Module.create,
  lessonFindByPk: Lesson.findByPk,
  lessonFindAll: Lesson.findAll,
  lessonMax: Lesson.max,
  lessonCreate: Lesson.create,
  transaction: sequelize.transaction,
};

const response = () => {
  const state = { statusCode: 200, body: undefined };
  return {
    state,
    res: {
      status(code) {
        state.statusCode = code;
        return this;
      },
      json(body) {
        state.body = body;
        return this;
      },
    },
  };
};

const course = (overrides = {}) => ({
  id: 1,
  title: "Testing Course",
  category: "Development",
  categoryColor: "blue",
  level: "Beginner",
  lessons: "2 lessons",
  lessonsCount: null,
  price: "₹499",
  priceValue: 499,
  currency: "INR",
  rating: 4.5,
  students: "10 students",
  studentsCount: 10,
  image: "/course.png",
  isBookmarked: false,
  status: "published",
  ...overrides,
});

beforeEach(() => {
  Course.findAndCountAll = async () => ({ rows: [], count: 0 });
  Course.findByPk = async () => null;
  Course.findAll = async () => [];
  Course.count = async () => 0;
  Course.create = async (data) => ({ id: 1, ...data });
  Course.destroy = async () => 0;
  Module.findAll = async () => [];
  Module.findOne = async () => ({ id: 10, courseId: 1 });
  Module.max = async () => 0;
  Module.create = async (data) => ({ id: 1, ...data });
  Lesson.findByPk = async () => null;
  Lesson.findAll = async () => [];
  Lesson.max = async () => 0;
  Lesson.create = async (data) => ({ id: 1, ...data });
});

after(() => {
  Course.findAndCountAll = originals.courseFindAndCountAll;
  Course.findByPk = originals.courseFindByPk;
  Course.findAll = originals.courseFindAll;
  Course.count = originals.courseCount;
  Course.create = originals.courseCreate;
  Course.destroy = originals.courseDestroy;
  Module.findAll = originals.moduleFindAll;
  Module.findOne = originals.moduleFindOne;
  Module.max = originals.moduleMax;
  Module.create = originals.moduleCreate;
  Lesson.findByPk = originals.lessonFindByPk;
  Lesson.findAll = originals.lessonFindAll;
  Lesson.max = originals.lessonMax;
  Lesson.create = originals.lessonCreate;
  sequelize.transaction = originals.transaction;
});

test("getCourses sanitizes pagination and returns only formatted published courses", async () => {
  let query;
  Course.findAndCountAll = async (options) => {
    query = options;
    return { rows: [course()], count: 1 };
  };
  const { state, res } = response();
  await getCourses({ query: { page: "-4", limit: "0" } }, res);
  assert.deepEqual(query, {
    where: { status: "published" },
    order: [["createdAt", "ASC"]],
    limit: 10,
    offset: 0,
  });
  assert.equal(state.body.length, 1);
  assert.equal(state.body[0].lessonsCount, 2);
  assert.equal("status" in state.body[0], false);
});

test("getCourseById returns 404 for missing and 403 for unpublished courses", async () => {
  let outcome = response();
  await getCourseById({ params: { id: "99" } }, outcome.res);
  assert.equal(outcome.state.statusCode, 404);
  assert.deepEqual(outcome.state.body, {
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "Course not found",
      details: [],
    },
  });

  Course.findByPk = async () => course({ status: "disabled" });
  outcome = response();
  await getCourseById({ params: { id: "1" } }, outcome.res);
  assert.equal(outcome.state.statusCode, 403);
});

test("getCourseById returns a formatted published course", async () => {
  Course.findByPk = async (id) => {
    assert.equal(id, "1");
    return course();
  };
  const { state, res } = response();
  await getCourseById({ params: { id: 1 } }, res);
  assert.equal(state.statusCode, 200);
  assert.equal(state.body.id, 1);
  assert.equal(state.body.lessonsCount, 2);
});

test("getMyCourses returns empty without purchases and queries only owned published IDs", async () => {
  let outcome = response();
  await getMyCourses({ user: { purchasedCourses: [] } }, outcome.res);
  assert.deepEqual(outcome.state.body, []);

  let query;
  Course.findAll = async (options) => {
    query = options;
    return [
      course({ id: "2", modules: [{ lessons: [{ duration: "45 min" }, { duration: "30 min" }] }] }),
    ];
  };
  outcome = response();
  await getMyCourses({ user: { purchasedCourses: [{ courseId: 2 }] } }, outcome.res);
  assert.deepEqual(query.where, { id: ["2"], status: "published" });
  assert.equal(outcome.state.body[0].id, "2");
  assert.equal(outcome.state.body[0].duration, "1h 15m");
  assert.equal(query.include[0].as, "modules");
  assert.equal(query.include[0].include[0].as, "lessons");
  assert.equal("priceValue" in outcome.state.body[0], false);
});

test("learning data blocks missing, disabled, deleted, and unowned paid courses", async () => {
  let outcome = response();
  await getCourseLearningData(
    { params: { id: "1" }, user: { role: "user", purchasedCourses: [] } },
    outcome.res,
  );
  assert.equal(outcome.state.statusCode, 404);

  for (const [status, expected] of [
    ["disabled", 403],
    ["deleted", 404],
  ]) {
    Course.findByPk = async () => course({ status });
    outcome = response();
    await getCourseLearningData(
      { params: { id: "1" }, user: { role: "user", purchasedCourses: [] } },
      outcome.res,
    );
    assert.equal(outcome.state.statusCode, expected);
  }

  Course.findByPk = async () => course({ priceValue: 499 });
  outcome = response();
  await getCourseLearningData(
    { params: { id: "1" }, user: { role: "user", purchasedCourses: [] } },
    outcome.res,
  );
  assert.equal(outcome.state.statusCode, 403);
  assert.match(outcome.state.body.error.message, /purchase\/enroll/);
});

test("learning data permits an owner, admin, and free course", async () => {
  const scenarios = [
    { user: { role: "user", purchasedCourses: [{ courseId: 1 }] }, priceValue: 499 },
    { user: { role: "admin", purchasedCourses: [] }, priceValue: 499 },
    { user: { role: "user", purchasedCourses: [] }, priceValue: 0 },
  ];
  for (const scenario of scenarios) {
    Course.findByPk = async () => course({ priceValue: scenario.priceValue });
    Module.findAll = async () => [];
    const { state, res } = response();
    await getCourseLearningData({ params: { id: "1" }, user: scenario.user }, res);
    assert.equal(state.statusCode, 200);
    assert.deepEqual(state.body.modules, []);
    assert.equal(state.body.currentLesson, null);
  }
});

test("learning data rejects unpurchased ₹1 course", async () => {
  Course.findByPk = async () => course({ priceValue: 1 });
  const outcome = response();
  await getCourseLearningData(
    { params: { id: "1" }, user: { role: "user", purchasedCourses: [] } },
    outcome.res,
  );
  assert.equal(outcome.state.statusCode, 403);
  assert.match(outcome.state.body.error.message, /purchase\/enroll/);
});

test("learning data returns ordered modules, lessons, content, and first current lesson", async () => {
  Course.findByPk = async () => course();
  Module.findAll = async (options) => {
    assert.deepEqual(options.order, [
      ["order", "ASC"],
      ["createdAt", "ASC"],
    ]);
    Module.findOne = async () => ({ id: 10, courseId: 1 });
    return [{ id: 10, title: "Module One" }];
  };
  Lesson.findAll = async (options) => {
    assert.equal(options.where.moduleId, 10);
    assert.equal(options.include[0].model, LessonContent);
    return [
      {
        id: 20,
        title: "Lesson One",
        duration: "5 mins",
        type: "video",
        content: { introduction: "Intro", keyConcepts: ["A"] },
      },
    ];
  };
  const { state, res } = response();
  await getCourseLearningData(
    { params: { id: "1" }, user: { role: "user", purchasedCourses: [{ courseId: 1 }] } },
    res,
  );
  assert.equal(state.body.modules[0].lessons[0].content.introduction, "Intro");
  assert.equal(state.body.currentLesson.module, "Module One");
  assert.equal(state.body.currentLesson.id, 20);
});

test("getStatsCards returns the published course count", async () => {
  Course.count = async (options) => {
    assert.deepEqual(options, { where: { status: "published" } });
    return 7;
  };
  const { state, res } = response();
  await getStatsCards({}, res);
  assert.deepEqual(state.body, {
    totalCourses: 7,
    completedCourses: 0,
    hoursLearned: 0,
    certificates: 0,
  });
});

test("addCourse forces published status and deleteCourse handles missing and deleted courses", async () => {
  let created;
  Course.create = async (data) => {
    created = data;
    return { id: 5, ...data };
  };
  let outcome = response();
  await addCourse(
    { body: { title: "New", category: "Dev", priceValue: 20, status: "disabled" } },
    outcome.res,
  );
  assert.equal(outcome.state.statusCode, 201);
  assert.equal(created.status, "published");

  outcome = response();
  await deleteCourse({ params: { id: "5" } }, outcome.res);
  assert.equal(outcome.state.statusCode, 404);

  Course.destroy = async ({ where }) => {
    assert.deepEqual(where, { id: "5" });
    return 1;
  };
  outcome = response();
  await deleteCourse({ params: { id: "5" } }, outcome.res);
  assert.deepEqual(outcome.state.body, { message: "Course deleted successfully" });
});

test("addLessons creates all lessons in one transaction", async () => {
  const pending = [];
  const saved = [];
  const transaction = { pending };
  let transactionCompleted = false;

  sequelize.transaction = async (work) => {
    const result = await work(transaction);
    saved.push(...pending);
    transactionCompleted = true;
    return result;
  };
  Lesson.max = async (field, options) => {
    assert.equal(field, "order");
    assert.equal(options.transaction, transaction);
    return 2;
  };
  Lesson.create = async (data, options) => {
    assert.equal(options.transaction, transaction);
    pending.push(data);
    return { id: pending.length, ...data };
  };

  const { state, res } = response();
  await addLessons(
    {
      params: { courseId: "1", moduleId: "10" },
      body: { lessons: [{ title: "Lesson One" }, { title: "Lesson Two", duration: "10 mins" }] },
    },
    res,
  );

  assert.equal(state.statusCode, 201);
  assert.equal(transactionCompleted, true);
  assert.equal(saved.length, 2);
  assert.deepEqual(
    state.body.map(({ order }) => order),
    [3, 4],
  );
  assert.equal(state.body[0].duration, "5 mins");
  assert.equal(state.body[1].duration, "10 mins");
});

test("addLessons rolls back earlier inserts when a later lesson fails", async () => {
  const pending = [];
  const saved = [];
  const transaction = { pending };
  let transactionRolledBack = false;
  let createCalls = 0;

  sequelize.transaction = async (work) => {
    try {
      const result = await work(transaction);
      saved.push(...pending);
      return result;
    } catch (error) {
      pending.length = 0;
      transactionRolledBack = true;
      throw error;
    }
  };
  Lesson.max = async () => 0;
  Lesson.create = async (data, options) => {
    assert.equal(options.transaction, transaction);
    createCalls += 1;
    if (createCalls === 3) throw new Error("Lesson creation failed");
    pending.push(data);
    return { id: createCalls, ...data };
  };

  const { state, res } = response();
  await addLessons(
    {
      params: { courseId: "1", moduleId: "10" },
      body: {
        lessons: [{ title: "Lesson One" }, { title: "Lesson Two" }, { title: "Lesson Three" }],
      },
    },
    res,
  );

  assert.equal(state.statusCode, 500);
  assert.deepEqual(state.body, {
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Internal Server Error",
      details: [],
    },
  });
  assert.equal(transactionRolledBack, true);
  assert.deepEqual(saved, []);
  assert.equal(createCalls, 3);
});

test("addLessons rolls back when the order lookup fails", async () => {
  let transactionRolledBack = false;
  let createCalls = 0;
  sequelize.transaction = async (work) => {
    try {
      return await work({});
    } catch (error) {
      transactionRolledBack = true;
      throw error;
    }
  };
  Lesson.max = async () => {
    throw new Error("Order lookup failed");
  };
  Lesson.create = async () => {
    createCalls += 1;
    return {};
  };

  const { state, res } = response();
  await addLessons(
    {
      params: { courseId: "1", moduleId: "10" },
      body: { lessons: [{ title: "Lesson One" }] },
    },
    res,
  );

  assert.equal(state.statusCode, 500);
  assert.deepEqual(state.body, {
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Internal Server Error",
      details: [],
    },
  });
  assert.equal(transactionRolledBack, true);
  assert.equal(createCalls, 0);
});

test("addLessons preserves the empty-list success behavior", async () => {
  const transaction = {};
  let transactionCompleted = false;
  let createCalls = 0;
  sequelize.transaction = async (work) => {
    const result = await work(transaction);
    transactionCompleted = true;
    return result;
  };
  Lesson.max = async (_field, options) => {
    assert.equal(options.transaction, transaction);
    return null;
  };
  Lesson.create = async () => {
    createCalls += 1;
    return {};
  };

  const { state, res } = response();
  await addLessons(
    {
      params: { courseId: "1", moduleId: "10" },
      body: { lessons: [] },
    },
    res,
  );

  assert.equal(state.statusCode, 201);
  assert.deepEqual(state.body, []);
  assert.equal(transactionCompleted, true);
  assert.equal(createCalls, 0);
});

test("addLessons route validation rejects invalid input before the controller runs", () => {
  const { state, res } = response();
  let nextCalled = false;
  const req = { body: { lessons: [{ id: "lesson-1", title: "" }] } };

  validate(addLessonsSchema)(req, res, () => {
    nextCalled = true;
  });

  assert.equal(state.statusCode, 400);
  assert.equal(state.body.error.message, "Validation failed");
  assert.equal(nextCalled, false);
});

test("addLessons accepts a module belonging to the requested course", async () => {
  const { res, state } = response();
  const created = [];

  Module.findOne = async (options) => {
    assert.deepEqual(options.where, { id: "10", courseId: "1" });
    return { id: 10, courseId: 1 };
  };
  Lesson.max = async () => 2;
  Lesson.create = async (data) => {
    created.push(data);
    return { id: created.length, ...data };
  };

  await addLessons(
    {
      params: { courseId: "1", moduleId: "10" },
      body: {
        lessons: [{ title: "Lesson One" }, { title: "Lesson Two" }],
      },
    },
    res,
  );

  assert.equal(state.statusCode, 201);
  assert.equal(created.length, 2);
  assert.equal(created[0].order, 3);
  assert.equal(created[1].order, 4);
});

test("addLessons rejects a module belonging to another course", async () => {
  const { res, state } = response();
  let createCalled = false;
  let maxCalled = false;

  Module.findOne = async () => null;
  Lesson.max = async () => {
    maxCalled = true;
    return 0;
  };
  Lesson.create = async () => {
    createCalled = true;
    return {};
  };

  await addLessons(
    {
      params: { courseId: "1", moduleId: "10" },
      body: { lessons: [{ title: "Lesson One" }] },
    },
    res,
  );

  assert.equal(state.statusCode, 404);
  assert.equal(state.body.error.message, "Module not found for the specified course");
  assert.equal(maxCalled, false);
  assert.equal(createCalled, false);
});

test("addModules creates a locked transactional batch with sequential order", async () => {
  const transaction = {};
  const created = [];
  sequelize.transaction = async (work) => work(transaction);
  Course.findByPk = async (id, options) => {
    assert.equal(id, "7");
    assert.equal(options.transaction, transaction);
    assert.equal(options.lock, true);
    return { id: 7 };
  };
  Module.max = async (field, options) => {
    assert.equal(field, "order");
    assert.deepEqual(options.where, { courseId: "7" });
    assert.equal(options.transaction, transaction);
    return 2;
  };
  Module.create = async (data, options) => {
    assert.equal(options.transaction, transaction);
    created.push(data);
    return { id: created.length, ...data };
  };
  const { state, res } = response();
  await addModules(
    { params: { courseId: "7" }, body: { modules: [{ title: " One " }, { title: "Two" }] } },
    res,
  );
  assert.equal(state.statusCode, 201);
  assert.deepEqual(
    created.map(({ title, order }) => ({ title, order })),
    [
      { title: "One", order: 3 },
      { title: "Two", order: 4 },
    ],
  );
});

test("addModules rejects duplicate titles before opening a transaction", async () => {
  let transactionCalls = 0;
  sequelize.transaction = async () => {
    transactionCalls += 1;
  };
  const { state, res } = response();
  await addModules(
    { params: { courseId: "7" }, body: { modules: [{ title: "Intro" }, { title: " intro " }] } },
    res,
  );
  assert.equal(state.statusCode, 400);
  assert.equal(state.body.error.code, "BAD_REQUEST");
  assert.equal(transactionCalls, 0);
});

test("addLessons locks the parent module inside the transaction", async () => {
  const transaction = {};
  let lookupOptions;
  sequelize.transaction = async (work) => work(transaction);
  Module.findOne = async (options) => {
    lookupOptions = options;
    return { id: 10, courseId: 1 };
  };
  Lesson.max = async () => 0;
  Lesson.create = async (data, options) => ({ id: 1, ...data, transaction: options.transaction });
  const { state, res } = response();
  await addLessons(
    { params: { courseId: "1", moduleId: "10" }, body: { lessons: [{ title: "Lesson" }] } },
    res,
  );
  assert.equal(state.statusCode, 201);
  assert.deepEqual(lookupOptions.where, { id: "10", courseId: "1" });
  assert.equal(lookupOptions.transaction, transaction);
  assert.equal(lookupOptions.lock, true);
});

test("addLessons rejects duplicate titles before opening a transaction", async () => {
  let transactionCalls = 0;
  sequelize.transaction = async () => {
    transactionCalls += 1;
  };
  const { state, res } = response();
  await addLessons(
    {
      params: { courseId: "1", moduleId: "10" },
      body: { lessons: [{ title: "Intro" }, { title: " intro " }] },
    },
    res,
  );
  assert.equal(state.statusCode, 400);
  assert.equal(state.body.error.code, "BAD_REQUEST");
  assert.equal(transactionCalls, 0);
});

test("updateLessonVideo updates youtubeUrl and returns the updated lesson", async () => {
  let saved = false;
  const lessonRecord = {
    id: 1,
    moduleId: 10,
    title: "What is React?",
    youtubeUrl: null,
    async save() {
      saved = true;
    },
  };

  Course.findByPk = async (id) => {
    assert.equal(id, "2");
    return course({ id: 2 });
  };
  Lesson.findByPk = async (id) => {
    assert.equal(id, "1");
    return lessonRecord;
  };
  Module.findOne = async (options) => {
    assert.deepEqual(options.where, { id: 10, courseId: 2 });
    return { id: 10, courseId: 2 };
  };

  const { state, res } = response();
  await updateLessonVideo(
    {
      params: { courseId: "2", lessonId: "1" },
      body: { videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    },
    res,
  );

  assert.equal(state.statusCode, 200);
  assert.equal(saved, true);
  assert.equal(lessonRecord.youtubeUrl, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.equal(state.body.youtubeUrl, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
});

test("updateLessonVideo returns 404 for missing course, missing lesson, or course/lesson mismatch", async () => {
  let outcome = response();
  await updateLessonVideo(
    { params: { courseId: "999", lessonId: "1" }, body: { videoUrl: "https://example.com/v" } },
    outcome.res,
  );
  assert.equal(outcome.state.statusCode, 404);
  assert.equal(outcome.state.body.error.message, "Course not found");

  Course.findByPk = async () => course({ id: 2 });
  outcome = response();
  await updateLessonVideo(
    { params: { courseId: "2", lessonId: "999" }, body: { videoUrl: "https://example.com/v" } },
    outcome.res,
  );
  assert.equal(outcome.state.statusCode, 404);
  assert.equal(outcome.state.body.error.message, "Lesson not found");

  let saveCalled = false;
  Lesson.findByPk = async () => ({
    id: 1,
    moduleId: 99,
    async save() {
      saveCalled = true;
    },
  });
  Module.findOne = async () => null;
  outcome = response();
  await updateLessonVideo(
    { params: { courseId: "2", lessonId: "1" }, body: { videoUrl: "https://example.com/v" } },
    outcome.res,
  );
  assert.equal(outcome.state.statusCode, 404);
  assert.equal(outcome.state.body.error.message, "Lesson does not belong to the specified course");
  assert.equal(saveCalled, false);
});

test("updateLessonVideo validation rejects invalid videoUrl", () => {
  const { state, res } = response();
  let nextCalled = false;

  validate(updateLessonVideoSchema)({ body: { videoUrl: "not-a-valid-url" } }, res, () => {
    nextCalled = true;
  });

  assert.equal(state.statusCode, 400);
  assert.equal(state.body.error.message, "Validation failed");
  assert.equal(nextCalled, false);
});

test("updateLessonVideo route middleware blocks unauthenticated and non-admin users", async () => {
  const unauthOutcome = response();
  let unauthNext = false;
  await protect({ headers: {} }, unauthOutcome.res, () => {
    unauthNext = true;
  });
  assert.equal(unauthOutcome.state.statusCode, 401);
  assert.equal(unauthNext, false);

  const nonAdminOutcome = response();
  let adminNext = false;
  admin({ user: { role: "user" } }, nonAdminOutcome.res, () => {
    adminNext = true;
  });
  assert.equal(nonAdminOutcome.state.statusCode, 403);
  assert.equal(adminNext, false);
});
test("getRecommendedCourses ranks category matches first, excludes enrolled, and grounds reasons", async () => {
  let queryOptions;
  Course.findAll = async (options) => {
    queryOptions = options;
    return [
      course({ id: 1, title: "React Basics", category: "Web", level: "Beginner", rating: 4.2 }),
      course({ id: 2, title: "Python Intro", category: "AI", level: "Beginner", rating: 4.8 }),
      course({
        id: 3,
        title: "Advanced React",
        category: "Web",
        level: "Intermediate",
        rating: 4.3,
      }),
    ];
  };

  const { state, res } = response();
  await getRecommendedCourses(
    {
      query: { limit: "2" },
      user: { purchasedCourses: [{ courseId: 1 }] },
    },
    res,
  );

  assert.deepEqual(queryOptions.where, { status: "published" });
  assert.equal(state.statusCode, 200);
  assert.equal(state.body.recommendations.length, 2);
  // Course 1 is excluded (already enrolled); Course 3 matches enrolled "Web" category (+3) > Course 2 (+1 rating)
  assert.equal(state.body.recommendations[0].id, 3);
  assert.equal(state.body.recommendations[0].reason, "Matches your interest in Web");
  assert.equal(state.body.recommendations[1].id, 2);
  assert.equal(state.body.recommendations[1].reason, "Fits your Beginner learning level");
});

test("getRecommendedCourses handles cold-start and all-enrolled empty states", async () => {
  Course.findAll = async () => [
    course({ id: 1, title: "Course A", category: "Web", level: "Beginner", rating: 4.0 }),
  ];

  let outcome = response();
  await getRecommendedCourses({ query: {}, user: { purchasedCourses: [] } }, outcome.res);
  assert.equal(outcome.state.statusCode, 200);
  assert.equal(outcome.state.body.recommendations.length, 1);
  assert.equal(outcome.state.body.recommendations[0].reason, "Beginner-friendly Web course");

  outcome = response();
  await getRecommendedCourses(
    { query: {}, user: { purchasedCourses: [{ courseId: 1 }] } },
    outcome.res,
  );
  assert.equal(outcome.state.statusCode, 200);
  assert.deepEqual(outcome.state.body.recommendations, []);
});

test("getRecommendedCourses route requires authentication", async () => {
  const { state, res } = response();
  let nextCalled = false;
  await protect({ headers: {} }, res, () => {
    nextCalled = true;
  });
  assert.equal(state.statusCode, 401);
  assert.equal(nextCalled, false);
});
