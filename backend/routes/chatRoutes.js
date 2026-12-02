import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  getChatContext,
  chatWithAssistant,
  streamChatWithAssistant,
} from "../controllers/chatController.js";
import { aiChatLimiter } from "../middleware/rateLimiter.js";
import validate from "../middleware/validate.js";
import { chatSchema } from "../schemas/chatSchema.js";
const router = express.Router();
router.get("/context", protect, getChatContext);
router.post("/", protect, aiChatLimiter, validate(chatSchema), chatWithAssistant);
router.post("/stream", protect, aiChatLimiter, validate(chatSchema), streamChatWithAssistant);
export default router;
