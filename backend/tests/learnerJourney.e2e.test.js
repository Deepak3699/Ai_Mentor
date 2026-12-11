import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { errorHandler, notFoundMiddleware } from "../middleware/errorMiddleware.js";

process.env.JWT_SECRET = "test-jwt-secret";
process.env.NODE_ENV = "test";

const { default: express } = await import("express");
const { default: User } = await import("../models/User.js");
const { default: Course } = await import("../models/Course.js");
const { default: Module } = await import("../models/Module.js");
const { default: Lesson } = await import("../models/Lesson.js");
const { default: Payment } = await import("../models/Payment.js");
const { default: Notification } = await import("../models/Notification.js");
const { sequelize } = await import("../config/db.js");

const { default: authRoutes } = await import("../routes/auth.js");
const { default: courseRoutes } = await import("../routes/courseRoutes.js");
const { default: userRoutes } = await import("../routes/userRoutes.js");
const { default: certificateRoutes } = await import("../routes/certificateRoutes.js");

const USER_ID = "11111111-1111-1111-1111-111111111111";
const COURSE_ID = 726;
const LESSON_IDS = [501, 502];

const originals = {
  userFindOne: User.findOne,
  userFindByPk: User.findByPk,
  courseFindByPk: Course.findByPk,
  courseFindAndCountAll: Course.findAndCountAll,
  moduleFindAll: Module.findAll,
  lessonFindAll: Lesson.findAll,
  paymentFindOne: Payment.findOne,
  notificationCreate: Notification.create,
  transaction: sequelize.transaction,
};

let server;
let baseUrl;
let currentUser;

const course = {
  id: COURSE_ID,
  title: "Test Learner Journey",
  category: "Programming",
  categoryColor: "#123456",
  level: "Beginner",
  lessons: "2 lessons",
  lessonsCount: 2,
  price: "Free",
  priceValue: 0,
  currency: "INR",
  rating: 4.5,
  students: "10",
  studentsCount: 10,
  image: null,
  status: "published",
};

const modules = [{ id: 301, title: "Getting Started" }];

const lessons = [
  { id: LESSON_IDS[0], title: "Introduction", duration: "10 min", type: "video" },
  { id: LESSON_IDS[1], title: "Basics", duration: "15 min", type: "video" },
];

const makeTransaction = () => ({
  finished: null,
  async commit() {
    this.finished = "commit";
  },
  async rollback() {
    this.finished = "rollback";
  },
});

const tokenHeaders = (token) => ({
  Authorization: `Bearer ${token}`,
});

const post = (path, body, token) =>
  fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? tokenHeaders(token) : {}),
    },
    body: JSON.stringify(body),
  });

const put = (path, body, token) =>
  fetch(`${baseUrl}${path}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...tokenHeaders(token),
    },
    body: JSON.stringify(body),
  });

before(async () => {
  currentUser = {
    id: USER_ID,
    firstName: "Test",
    lastName: "Learner",
    name: "Test Learner",
    email: "learner@example.com",
    password: "TestPassword123!",
    role: "user",
    isBlocked: false,
    isProfileComplete: true,
    bio: "Test learner profile",
    purchasedCourses: [],
    matchPassword: async (password) => password === "TestPassword123!",
    set(values) {
      Object.assign(this, values);
    },
    changed() {},
    async save() {},
  };

  User.findOne = async ({ where }) => (where.email === currentUser.email ? currentUser : null);

  User.findByPk = async (id) => (String(id) === USER_ID ? currentUser : null);

  Course.findByPk = async (id) => (Number(id) === COURSE_ID ? course : null);

  Course.findAndCountAll = async () => ({
    count: 1,
    rows: [course],
  });

  Module.findAll = async () => modules;

  Lesson.findAll = async () => lessons;

  Payment.findOne = async () => null;

  Notification.create = async (data) => ({
    id: "test-notification",
    ...data,
  });

  sequelize.transaction = async () => makeTransaction();

  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  app.use("/api/courses", courseRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/certificate", certificateRoutes);
  app.use(notFoundMiddleware);
  app.use(errorHandler);

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findOne = originals.userFindOne;
  User.findByPk = originals.userFindByPk;
  Course.findByPk = originals.courseFindByPk;
  Course.findAndCountAll = originals.courseFindAndCountAll;
  Module.findAll = originals.moduleFindAll;
  Lesson.findAll = originals.lessonFindAll;
  Payment.findOne = originals.paymentFindOne;
  Notification.create = originals.notificationCreate;
  sequelize.transaction = originals.transaction;

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await new Promise((resolve) => setImmediate(resolve));
});

test("learner can complete the supported learning journey", async () => {
  // 1. Invalid credentials must be rejected.
  const invalidLogin = await post("/api/auth/login", {
    email: "learner@example.com",
    password: "WrongPassword!",
  });

  assert.equal(invalidLogin.status, 401);

  // 2. Learner login.
  const loginResponse = await post("/api/auth/login", {
    email: "learner@example.com",
    password: "TestPassword123!",
  });

  assert.equal(loginResponse.status, 200);

  const loginData = await loginResponse.json();
  assert.ok(loginData.token, "Login should return a JWT token");
  assert.equal(loginData.email, "learner@example.com");

  const token = loginData.token;

  // 3. Browse published courses.
  const coursesResponse = await fetch(`${baseUrl}/api/courses`);

  assert.equal(coursesResponse.status, 200);

  const coursesData = await coursesResponse.json();
  assert.ok(Array.isArray(coursesData));
  assert.equal(coursesData.length, 1);
  assert.equal(coursesData[0].id, COURSE_ID);

  // 4. Enroll in the free course.
  const enrollmentResponse = await post(
    "/api/users/purchase-course",
    { courseId: COURSE_ID },
    token,
  );

  assert.equal(enrollmentResponse.status, 200);

  const enrollmentData = await enrollmentResponse.json();
  assert.equal(enrollmentData.message, "Course enrolled successfully");
  assert.equal(currentUser.purchasedCourses.length, 1);

  // 5. Load course learning content.
  const learningResponse = await fetch(`${baseUrl}/api/courses/${COURSE_ID}/learning`, {
    headers: tokenHeaders(token),
  });

  assert.equal(learningResponse.status, 200);

  const learningData = await learningResponse.json();
  assert.equal(learningData.course.id, COURSE_ID);
  assert.equal(learningData.modules.length, 1);
  assert.equal(learningData.modules[0].lessons.length, 2);

  // 6. Complete both lessons and save progress.
  for (const lessonId of LESSON_IDS) {
    const progressResponse = await put(
      "/api/users/course-progress",
      {
        courseId: COURSE_ID,
        completedLesson: { lessonId },
      },
      token,
    );

    assert.equal(progressResponse.status, 200);
  }

  assert.deepEqual(
    currentUser.purchasedCourses[0].progress.completedLessons,
    LESSON_IDS.map((lessonId) => ({ lessonId })),
  );

  // 7. Verify the completed course appears in certificate listing.
  const certificateResponse = await fetch(`${baseUrl}/api/certificate/list`, {
    headers: tokenHeaders(token),
  });

  assert.equal(certificateResponse.status, 200);

  const certificateData = await certificateResponse.json();

  assert.equal(certificateData.stats.totalEnrolled, 1);
  assert.equal(certificateData.stats.completed, 1);
  assert.equal(certificateData.stats.certificatesEarned, 1);
  assert.equal(certificateData.courses[0].isCompleted, true);
  assert.equal(certificateData.courses[0].completedLessons, 2);
  assert.equal(certificateData.courses[0].totalLessons, 2);
});
