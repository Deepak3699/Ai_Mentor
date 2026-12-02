import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  chatWithAssistant,
  streamChatWithAssistant,
  getChatContext,
} from "../controllers/chatController.js";
import { aiChatLimiter } from "../middleware/rateLimiter.js";
import validate from "../middleware/validate.js";
import { chatSchema } from "../schemas/chatSchema.js";
const router = express.Router();
router.post("/chat", protect, aiChatLimiter, validate(chatSchema), chatWithAssistant);
router.post("/chat/stream", protect, aiChatLimiter, validate(chatSchema), streamChatWithAssistant);
router.get("/context", protect, getChatContext);
export default router;
