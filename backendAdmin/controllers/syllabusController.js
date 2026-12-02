import { Course } from "../models/index.js";
import {
  persistSyllabus,
  requestSyllabus,
  streamSyllabus,
  SyllabusServiceError,
} from "../services/syllabusService.js";

const logSyllabusFailure = (req, code) => {
  console.error(
    JSON.stringify({
      level: "error",
      requestId: req.id,
      context: "syllabusController.generate",
      method: req.method,
      route: req.originalUrl.split("?")[0],
      adminId: req.admin?.id,
      errorCode: code,
    }),
  );
};

const initSSE = (res) => {
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();
};
const writeSSE = (res, payload) => {
  if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
    if (typeof res.flush === "function") res.flush();
  }
};
export const streamCourseSyllabus = async (req, res) => {
  const controller = new AbortController();
  const abortOnDisconnect = () => {
    if (!res.writableEnded) controller.abort();
  };
  req.on("aborted", abortOnDisconnect);
  res.on("close", abortOnDisconnect);
  try {
    const course = await Course.findByPk(req.params.id);
    if (!course) return res.status(404).json({ message: "Course not found" });
    initSSE(res);
    let data;
    try {
      for await (const event of streamSyllabus(course, {
        signal: controller.signal,
        shutdownSignal: req.app.locals.shutdownSignal,
      })) {
        if (controller.signal.aborted) return;
        if (event.type === "chunk") writeSSE(res, { type: "chunk", text: event.text });
        else if (event.type === "done") data = event.data;
      }
    } catch (error) {
      if (error instanceof SyllabusServiceError) {
        if (error.code === "CLIENT_DISCONNECT") return;
        logSyllabusFailure(req, error.code);
        writeSSE(res, {
          type: "error",
          success: false,
          retryable: error.retryable,
          code: error.code,
          message: "Syllabus generation is temporarily unavailable",
          requestId: req.id,
        });
        return res.end();
      }
      if (controller.signal.aborted) return;
      throw error;
    }
    if (controller.signal.aborted || !data) return;
    await persistSyllabus(course.id, data);
    writeSSE(res, { type: "done", message: "Syllabus generated successfully", data });
    return res.end();
  } catch {
    logSyllabusFailure(req, "PERSISTENCE_FAILURE");
    if (!res.headersSent)
      return res
        .status(500)
        .json({ success: false, message: "Internal server error", requestId: req.id });
    writeSSE(res, {
      type: "error",
      success: false,
      code: "PERSISTENCE_FAILURE",
      message: "Internal server error",
      requestId: req.id,
    });
    return res.end();
  } finally {
    req.off("aborted", abortOnDisconnect);
    res.off("close", abortOnDisconnect);
  }
};
export const generateCourseSyllabus = async (req, res) => {
  if ((req.get("accept") || "").toLowerCase().includes("text/event-stream")) {
    return streamCourseSyllabus(req, res);
  }
  const controller = new AbortController();
  const abortOnDisconnect = () => {
    if (!res.writableEnded) controller.abort();
  };
  req.on("aborted", abortOnDisconnect);
  res.on("close", abortOnDisconnect);

  try {
    const course = await Course.findByPk(req.params.id);
    if (!course) return res.status(404).json({ message: "Course not found" });

    let data;
    try {
      data = await requestSyllabus(course, {
        signal: controller.signal,
        shutdownSignal: req.app.locals.shutdownSignal,
      });
    } catch (error) {
      if (error instanceof SyllabusServiceError) {
        if (error.code === "CLIENT_DISCONNECT") return;
        logSyllabusFailure(req, error.code);
        return res.status(error.status).json({
          success: false,
          retryable: error.retryable,
          code: error.code,
          message: "Syllabus generation is temporarily unavailable",
          requestId: req.id,
        });
      }
      if (controller.signal.aborted) return;
      throw error;
    }

    if (controller.signal.aborted) return;
    await persistSyllabus(course.id, data);

    return res.json({ message: "Syllabus generated successfully", data });
  } catch {
    logSyllabusFailure(req, "PERSISTENCE_FAILURE");
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      requestId: req.id,
    });
  } finally {
    req.off("aborted", abortOnDisconnect);
    res.off("close", abortOnDisconnect);
  }
};
