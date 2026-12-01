import AIVideo from "../models/AIVideo.js";
import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import validate from "../middleware/validate.js";
import { generateVideoSchema, explainCodeSchema } from "../schemas/aiSchema.js";
import { getCourseAndLessonTitles } from "../controllers/courseController.js";
import Preferences from "../models/Preference.js";
import { getVideoQueue } from "../queues/videoQueue.js";
import { videoGenerationLimiter } from "../middleware/aiRateLimiter.js";
import { Op } from "sequelize";
import dotenv from "dotenv";
dotenv.config();

const router = express.Router();

import { getAiServiceHeaders } from "../utils/aiService.js";

router.post(
  "/generate-video",
  protect,
  validate(generateVideoSchema),
  async (req, res) => {
    try {
      const { courseId, lessonId, celebrity } = req.body;

<<<<<<< HEAD
      // 🔐 Check purchase
      const purchasedCourse = req.user.purchasedCourses.find(
        (c) => Number(c.courseId) === Number(courseId),
      );

      if (!purchasedCourse) {
        return res.status(403).json({ message: "Course not purchased" });
      }

      // 🕵️ Check Cache First
      const cachedVideo = await AIVideo.findOne({
        where: {
          courseId: Number(courseId),
          lessonId: String(lessonId),
          celebrity: String(celebrity).toLowerCase(),
        },
      });

      if (cachedVideo) {
        let parsedUrl;
        try {
          parsedUrl = new URL(cachedVideo.videoUrl);
        } catch {
          parsedUrl = null;
        }
        if (
          parsedUrl &&
          parsedUrl.protocol === "https:" &&
          parsedUrl.hostname.endsWith("res.cloudinary.com")
        ) {
          return res.json({
            videoUrl: cachedVideo.videoUrl,
            transcriptName: cachedVideo.transcriptName,
            jobId: cachedVideo.jobId,
            cached: true,
          });
        }

        const filename = cachedVideo.videoUrl.split("/").pop();

        const videoCheck = await fetch(
          `${process.env.AI_SERVICE_URL}/video-stream/${filename}`,
          {
            method: "HEAD",
            headers: getAiServiceHeaders(),
          }, // lightweight check
        );

        if (!videoCheck.ok) {
          console.log("⚠️ Cached video missing. Removing from DB...");

          await cachedVideo.destroy(); // delete bad cache
        } else {
          console.log("✅ Cached video verified.");

          return res.json({
            videoUrl: cachedVideo.videoUrl,
            transcriptName: cachedVideo.transcriptName,
            jobId: cachedVideo.jobId,
            cached: true,
          });
        }
      }

      // Get titles from JSON
      const titles = await getCourseAndLessonTitles(courseId, lessonId);

      if (!titles) {
        return res.status(404).json({ message: "Invalid course or lesson" });
      }

      const { courseTitle, lessonTitle } = titles;

      const userPreferencesRecord = await Preferences.findOne({
        where: { user_id: req.user.id }, // 👈 FIX
      });

      const userPreferences = userPreferencesRecord
        ? userPreferencesRecord.toJSON()
        : null;

      // Added to queue instead of blocking the request
      //     const job = await videoQueue.add("generate-video", {
      //       courseId,
      //       lessonId,
      //       celebrity,
      //       courseTitle,
      //       lessonTitle,
      //       userPreferences,
      //     });
      //
      //     console.log(`📥 Job added to queue: ${job.id}`);
      //
      //     res.json({
      //       jobId: job.id,
      //       status: "processing",
      //       message: "Video generation started",
      //     });

      // Temporary fallback response since videoQueue is disabled
      const response = await fetch(`${process.env.AI_SERVICE_URL}/generate`, {
        method: "POST",
        headers: getAiServiceHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          course: courseTitle,
          topic: lessonTitle,
          celebrity,
          preferences: userPreferences,
        }),
      });

      if (!response.ok) {
        throw new Error("AI service request failed");
      }

      const data = await response.json();

      return res.json(data);
    } catch (error) {
      console.error("AI GENERATE ERROR:", error);
      res.status(500).json({ message: "Failed to generate AI video" });
    }
  },
);

// ----------------------------------------------------
=======
    // 🔐 Check purchase
    if (!hasCourseAccess(req.user, courseId)) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Course not purchased", details: [] },
      });
    }

    const key = {
      courseId: Number(courseId),
      lessonId: Number(lessonId),
      celebrity: String(celebrity).toLowerCase(),
    };

    const aiVideo = await AIVideo.findOne({ where: key });
    if (!aiVideo) {
      return next();
    }

    // 1. Shared course-video cache: completed videos are accessible to any enrolled learner
    if (await tryServeCompletedVideo(aiVideo, res)) {
      return;
    }

    // 2. Private in-flight generation: only return to owner or admin before the rate limiter.
    // Another learner must NOT get another learner's private in-flight job from the cache-before-limiter path.
    const isOwner = req.user && aiVideo.userId && String(aiVideo.userId) === String(req.user.id);
    const isAdmin = req.user && (req.user.role === "admin" || req.user.role === "superadmin");

    if (["pending", "processing"].includes(aiVideo.status) && (isOwner || isAdmin)) {
      return res.json({
        jobId: aiVideo.id,
        status: "processing",
        message: "Video generation is already in progress",
      });
    }

    // Cache miss or another learner's private in-flight job: pass to rate limiter and generation handler
    return next();
  } catch {
    console.error("AI GENERATE CACHE ERROR");
    return res.status(500).json({ message: "Failed to check AI video cache" });
  }
};

router.post(
  "/generate-video",
  protect,
  validate(generateVideoSchema),
  serveCachedVideo,
  videoGenerationLimiter,
  async (req, res) => {
    let aiVideo;

    try {
      const { courseId, lessonId, celebrity, voice_id, speech_rate, speech_pitch } = req.body;

      if (!hasCourseAccess(req.user, courseId)) {
        return res.status(403).json({
          success: false,
          error: { code: "FORBIDDEN", message: "Course not purchased", details: [] },
        });
      }

      const key = {
        courseId: Number(courseId),
        lessonId: Number(lessonId),
        celebrity: String(celebrity).toLowerCase(),
      };

      const sendProcessing = (record, message = "Video generation is already in progress") => {
        const isOwner = req.user && record.userId && String(record.userId) === String(req.user.id);
        const isAdmin = req.user && (req.user.role === "admin" || req.user.role === "superadmin");
        if (isOwner || isAdmin) {
          return res.json({
            jobId: record.id,
            status: "processing",
            message,
          });
        }
        return res.json({
          status: "processing",
          message,
        });
      };

      const resetVideoFields = {
        userId: req.user.id,
        videoUrl: "",
        transcriptName: "",
        jobId: null,
        status: "pending",
        error: null,
        meta: null,
      };

      // Atomically claim only failed or completed records.
      // A concurrent request cannot claim the same record twice.
      const claimExistingVideo = async (record) => {
        const [updatedCount] = await AIVideo.update(resetVideoFields, {
          where: {
            id: record.id,
            status: { [Op.in]: ["failed", "completed"] },
          },
        });

        await record.reload();
        return updatedCount === 1;
      };

      aiVideo = await AIVideo.findOne({ where: key });

      if (aiVideo && (await tryServeExistingVideo(aiVideo, res, req))) {
        return;
      }

      const titles = await getCourseAndLessonTitles(courseId, lessonId);

      if (!titles) {
        return res.status(404).json({
          success: false,
          error: { code: "NOT_FOUND", message: "Invalid course or lesson", details: [] },
        });
      }

      const { courseTitle, lessonTitle } = titles;

      const preferencesRecord = await Preferences.findOne({
        where: { user_id: req.user.id },
      });

      const userPreferences = preferencesRecord ? preferencesRecord.toJSON() : null;

      if (aiVideo) {
        const claimed = await claimExistingVideo(aiVideo);

        if (!claimed) {
          if (["pending", "processing"].includes(aiVideo.status)) {
            return sendProcessing(aiVideo);
          }

          return res.status(409).json({
            success: false,
            error: {
              code: "CONFLICT",
              message: "Video generation state changed. Please retry.",
              details: [],
            },
          });
        }
      } else {
        try {
          aiVideo = await AIVideo.create({
            ...key,
            userId: req.user.id,
            videoUrl: "",
            transcriptName: "",
            status: "pending",
          });
        } catch (error) {
          if (error.name !== "SequelizeUniqueConstraintError") {
            throw error;
          }

          // Another request may have created the same record concurrently.
          aiVideo = await AIVideo.findOne({ where: key });

          if (!aiVideo) {
            throw error;
          }

          if (await tryServeExistingVideo(aiVideo, res, req)) {
            return;
          }

          const claimed = await claimExistingVideo(aiVideo);

          if (!claimed) {
            if (["pending", "processing"].includes(aiVideo.status)) {
              return sendProcessing(aiVideo);
            }

            return res.status(409).json({
              message: "Video generation state changed. Please retry.",
            });
          }
        }
      }

      try {
        const queue = getVideoQueue();

        const job = await queue.add(
          "generate-video",
          {
            aiVideoId: aiVideo.id,
            courseId,
            lessonId,
            celebrity,
            courseTitle,
            lessonTitle,
            userPreferences,
            voice_id,
            speech_rate,
            speech_pitch,
          },
          {
            jobId: aiVideo.id,
          },
        );

        console.log(`Job added to queue: ${job.id}, DB ID: ${aiVideo.id}`);

        return res.json({
          jobId: aiVideo.id,
          status: "processing",
          message: "Video generation started",
        });
      } catch (queueError) {
        if (aiVideo?.update) {
          await aiVideo.update({
            status: "failed",
            error: "Video generation job could not be queued",
          });
        }

        throw queueError;
      }
    } catch {
      console.error("AI GENERATE ERROR: Video generation request failed");
      return res.status(500).json({ message: "Failed to generate AI video" });
    }
  },
);

>>>>>>> c2d9f761da4054e572879318c32931e212a510f3
// Proxy Transcript Content from Python
// ----------------------------------------------------
router.get("/transcript/:filename", protect, async (req, res) => {
  try {
    const { filename } = req.params;

    // Check DB record to enforce course access
    const cachedVideo = await AIVideo.findOne({
      where: { transcriptName: filename },
    });

    if (!cachedVideo) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Transcript not found", details: [] },
      });
    }

    if (!hasCourseAccess(req.user, cachedVideo.courseId)) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Course not purchased", details: [] },
      });
    }

    if (cachedVideo.transcript) {
      if (process.env.NODE_ENV !== "test") {
        console.log("[AI] Serving cached transcript for:", filename);
      }
      return res.json({ content: cachedVideo.transcript });
    }

    const pythonTranscriptUrl = `${process.env.AI_SERVICE_URL}/transcript/${filename}`;
    const response = await fetch(pythonTranscriptUrl, {
      headers: getAiServiceHeaders(),
    });

    if (!response.ok) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Transcript not found", details: [] },
      });
    }

    const data = await response.json();

    // Save to Cache
    cachedVideo.transcript = data.content;
    await cachedVideo.save();
    if (process.env.NODE_ENV !== "test") {
      console.log("[AI] Transcript cached for:", filename);
    }

    res.json(data);
  } catch (error) {
    if (process.env.NODE_ENV !== "test") {
      console.error("[AI] Transcript Proxy Error:", error.message);
    }
    return res.status(500).json({
      success: false,
      error: { code: "INTERNAL_SERVER_ERROR", message: "Internal Server Error", details: [] },
    });
  }
});

router.get("/status/:jobId", protect, async (req, res) => {
  try {
    const { jobId } = req.params;
    const response = await fetch(
      `${process.env.AI_SERVICE_URL}/status/${jobId}`,
      {
        headers: getAiServiceHeaders(),
      },
    );

    // Check DB first
    const videoJob = await AIVideo.findOne({ where: { id: jobId } });

    if (!videoJob) {
      return res.status(404).json({ status: "not_found" });
    }

    // Enforce course entitlement before returning video status or URLs
    if (!hasCourseAccess(req.user, videoJob.courseId)) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Course not purchased", details: [] },
      });
    }

    const isAdmin = req.user && (req.user.role === "admin" || req.user.role === "superadmin");

    // 1. Shared course-video cache authorization:
    // If the video is completed and has a videoUrl, it is a shared course asset.
    // Any learner enrolled in this course, the creator, or an admin can access it.
    if (videoJob.status === "completed" && videoJob.videoUrl) {
      const isEnrolled = (req.user?.purchasedCourses || []).some(
        (c) => Number(c.courseId) === Number(videoJob.courseId),
      );

      if (!isAdmin && videoJob.userId !== req.user.id && !isEnrolled) {
        return res.status(403).json({ error: "Access denied" });
      }

      return res.json({
        status: "ready",
        cloudinary_url: videoJob.videoUrl,
        transcriptName: videoJob.transcriptName,
        jobId: jobId, // return same ID to frontend
        meta: videoJob.meta,
      });
    }

    // 2. In-flight (pending / processing) and failed generation requests:
    // These represent private generation requests.
    // Only the verified job owner or an authorized administrator may view in-flight status or poll.
    // For legacy/ownerless records (userId === null), normal users fail closed (403), while admins can access.
    if (!isAdmin && (!videoJob.userId || videoJob.userId !== req.user.id)) {
      return res.status(403).json({ error: "Access denied" });
    }

    if (videoJob.status === "failed") {
      return res.json({ status: "failed", error: videoJob.error || "Video generation failed" });
    }

    if (videoJob.status === "pending") {
      return res.json({ status: "processing", message: "In queue..." });
    }

    // If processing but no python jobId yet
    if (!videoJob.jobId) {
      return res.json({ status: "processing", message: "Starting..." });
    }

    // Poll Python service using the python jobId
    const response = await fetch(`${process.env.AI_SERVICE_URL}/status/${videoJob.jobId}`);

    if (!response.ok) {
      return res.json({ status: "processing" });
    }

    const data = await response.json();

    // Persist ready results by the database record ID.
    if (data.status === "ready" && data.local_video_url && videoJob) {
      const filename = data.local_video_url.split("/").pop();
      data.local_video_url = `/api/ai/video/${videoJob.courseId}/${filename}`;
    }

    const updateWhere = isAdmin ? { id: jobId } : { id: jobId, userId: req.user.id };

    if (data.status === "ready") {
      const completedVideoUrl = data.cloudinary_url || data.local_video_url;

      if (!completedVideoUrl) {
        console.error("AI service reported ready without video output");
        return res.status(502).json({
          status: "error",
          error: "AI service reported ready without video output",
        });
      }

      try {
<<<<<<< HEAD
        const updated = await AIVideo.update(
          { videoUrl: data.cloudinary_url },
          { where: { jobId: String(jobId) } },
        );
        if (updated[0] > 0) {
          console.log(
            `☁️ AIVideo DB updated with Cloudinary URL for jobId: ${jobId}`,
          );
        }
      } catch (dbErr) {
        console.error(
          "⚠️ Failed to update AIVideo with Cloudinary URL:",
          dbErr.message,
        );
=======
        const [affectedRows] = await AIVideo.update(
          {
            videoUrl: completedVideoUrl,
            status: "completed",
            meta: data.meta || null,
            transcriptName:
              data.transcript_name || data.text_file || videoJob.transcriptName || null,
          },
          { where: updateWhere },
        );

        if (affectedRows === 0) {
          console.warn("Zero rows updated for ready AIVideo id");
          return res.status(403).json({
            error: "Failed to update status: unauthorized or record not found",
          });
        }
      } catch {
        console.error("Failed to update AIVideo ready result");
        return res.status(500).json({ status: "error", error: "Database update failed" });
      }
    } else if (data.status === "failed") {
      try {
        const [affectedRows] = await AIVideo.update(
          { status: "failed", error: "Video generation failed in AI service" },
          { where: updateWhere },
        );

        if (affectedRows === 0) {
          console.warn("Zero rows updated for failed AIVideo id");
          return res.status(403).json({
            error: "Failed to update status: unauthorized or record not found",
          });
        }
      } catch {
        console.error("Failed to update AIVideo with failure status");
        return res.status(500).json({ status: "error", error: "Database update failed" });
>>>>>>> c2d9f761da4054e572879318c32931e212a510f3
      }
    }

    data.jobId = jobId; // ensure frontend gets our DB id, not python id
    data.transcript_name =
      data.transcript_name || data.text_file || videoJob.transcriptName || null;

    res.json(data);
  } catch {
    console.error("Status proxy error");
    res.status(500).json({ status: "error" });
  }
});

// ----------------------------------------------------
// 3. Proxy Video Stream from Python (The "Middleman")
// ----------------------------------------------------
router.get("/video/:courseId/:filename", protect, async (req, res) => {
  try {
    const { courseId, filename } = req.params;
    const numericCourseId = Number(courseId);

    if (!Number.isInteger(numericCourseId)) {
      return res.status(404).json({ error: "Video not found" });
    }

    // 🔐 The user must be enrolled in the course named in the URL
    const isEnrolled = (req.user.purchasedCourses || []).some(
      (c) => Number(c.courseId) === numericCourseId,
    );

    if (!isEnrolled) {
      return res.status(403).json({ error: "Course not purchased" });
    }

    // 🎯 The AI service names each video "<jobId>.mp4". Only serve a file that
    // belongs to an AIVideo record of *this* course; anything else is a 404.
    if (!filename.endsWith(".mp4")) {
      return res.status(404).json({ error: "Video not found" });
    }

    // The frontend sends <aiVideo.id>.mp4
    const id = filename.slice(0, -".mp4".length);
    const video = await AIVideo.findOne({
      where: { courseId: numericCourseId, id: id },
    });

    if (!video || !video.jobId) {
      return res.status(404).json({ error: "Video not found" });
    }

<<<<<<< HEAD
    const pythonVideoUrl = `${process.env.AI_SERVICE_URL}/video-stream/${encodeURIComponent(filename)}`;
=======
    // Python service expects <pythonJobId>.mp4
    const pythonFilename = `${video.jobId}.mp4`;
    const pythonVideoUrl = `${process.env.AI_SERVICE_URL}/video-stream/${encodeURIComponent(pythonFilename)}`;
    const requestHeaders = {};
    if (req.headers.range) {
      requestHeaders.Range = req.headers.range;
    }
>>>>>>> c2d9f761da4054e572879318c32931e212a510f3

    const response = await fetch(pythonVideoUrl, {
      headers: getAiServiceHeaders(),
    });

    if (!response.ok) {
      return res.status(404).json({
        error: "Video not found in AI service",
      });
    }

    const headersToForward = ["content-range", "content-length", "accept-ranges"];

    res.setHeader("Content-Type", "video/mp4");

    for (const header of headersToForward) {
      const value = response.headers.get(header);
      if (value) {
        res.setHeader(header, value);
      }
    }
<<<<<<< HEAD
    res.end();
=======

    res.status(response.status);

    if (!response.body) {
      return res.status(502).json({
        error: "Empty video response from AI service",
      });
    }
    const { Readable } = await import("node:stream");
    Readable.fromWeb(response.body).pipe(res);
>>>>>>> c2d9f761da4054e572879318c32931e212a510f3
  } catch (error) {
    console.error("❌ Proxy Error:", error.message);
    res.status(500).json({
      error: "Failed to load video via proxy",
    });
  }
});

<<<<<<< HEAD
=======
router.post("/explain-code", protect, validate(explainCodeSchema), async (req, res) => {
  try {
    const response = await fetch(`${process.env.AI_SERVICE_URL}/explain-code`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI code explanation failed:", errorText);

      return res.status(502).json({
        message: "AI code explanation service failed",
      });
    }

    const data = await response.json();
    return res.json(data);
  } catch (error) {
    console.error("AI code explanation error:", error);

    return res.status(500).json({
      message: "Unable to explain or debug code right now",
    });
  }
});
// ----------------------------------------------------
// Proxy Voices from Python
// ----------------------------------------------------
router.get("/voices", protect, async (req, res) => {
  try {
    const response = await fetch(`${process.env.AI_SERVICE_URL}/voices`);
    if (!response.ok) throw new Error("Failed to fetch voices");
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error("❌ Voices Proxy Error:", error.message);
    res.status(500).json({ error: "Failed to fetch voices" });
  }
});

>>>>>>> c2d9f761da4054e572879318c32931e212a510f3
export default router;
