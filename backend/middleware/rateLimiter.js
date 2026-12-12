import rateLimit, { ipKeyGenerator } from "express-rate-limit";
const getPositiveInteger = (key, fallback) => {
  const value = process.env[key];

  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${key} must be a positive integer.`);
  }

  return parsed;
};

const createAuthLimiter = ({ maxKey, windowKey, defaultMax, defaultWindowMs, message }) =>
  rateLimit({
    windowMs: getPositiveInteger(windowKey, defaultWindowMs),
    limit: getPositiveInteger(maxKey, defaultMax),
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, _next, options) => {
      res.setHeader("Retry-After", String(Math.ceil(options.windowMs / 1000)));
      res.status(429).json({
        success: false,
        message,
      });
    },
  });

export const loginLimiter = createAuthLimiter({
  maxKey: "AUTH_LOGIN_RATE_LIMIT_MAX",
  windowKey: "AUTH_LOGIN_RATE_LIMIT_WINDOW_MS",
  defaultMax: 10,
  defaultWindowMs: 15 * 60 * 1000,
  message: "Too many login attempts. Please try again later.",
});

export const registerLimiter = createAuthLimiter({
  maxKey: "AUTH_REGISTER_RATE_LIMIT_MAX",
  windowKey: "AUTH_REGISTER_RATE_LIMIT_WINDOW_MS",
  defaultMax: 10,
  defaultWindowMs: 60 * 60 * 1000,
  message: "Too many registration attempts. Please try again later.",
});

export const googleLoginLimiter = createAuthLimiter({
  maxKey: "AUTH_GOOGLE_LOGIN_RATE_LIMIT_MAX",
  windowKey: "AUTH_GOOGLE_LOGIN_RATE_LIMIT_WINDOW_MS",
  defaultMax: 10,
  defaultWindowMs: 15 * 60 * 1000,
  message: "Too many Google login attempts. Please try again later.",
});

export const forgotLimiter = createAuthLimiter({
  maxKey: "AUTH_FORGOT_PASSWORD_RATE_LIMIT_MAX",
  windowKey: "AUTH_FORGOT_PASSWORD_RATE_LIMIT_WINDOW_MS",
  defaultMax: 5,
  defaultWindowMs: 60 * 60 * 1000,
  message: "Too many password recovery requests. Please try again later.",
});

export const resetPasswordLimiter = createAuthLimiter({
  maxKey: "AUTH_RESET_PASSWORD_RATE_LIMIT_MAX",
  windowKey: "AUTH_RESET_PASSWORD_RATE_LIMIT_WINDOW_MS",
  defaultMax: 5,
  defaultWindowMs: 60 * 60 * 1000,
  message: "Too many password reset attempts. Please try again later.",
});
const userKeyGenerator = (req) => {
  const userId = req.user?.id || req.user?._id;
  return userId ? `user:${userId}` : ipKeyGenerator(req.ip);
};

const createAiLimiter = ({ windowMs, max, message }) =>
  rateLimit({
    windowMs,
    limit: max,
    keyGenerator: userKeyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ success: false, error: message });
    },
  });

// 20 chat requests per minute per user
export const aiChatLimiter = createAiLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message:
    "Too many chat requests. You can send up to 20 messages per minute. Please wait and try again.",
});

// 3 video generations per 5 minutes per user
export const aiVideoLimiter = createAiLimiter({
  windowMs: 5 * 60 * 1000,
  max: 3,
  message:
    "Video generation limit reached. You can generate up to 3 videos every 5 minutes. Please try again later.",
});

// 4 payment attempts per 15 minutes per IP, shared by the Stripe and Razorpay create routes
const createPaymentLimiter = () =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 3,
    message: { error: "Too many payment attempts. Try again after 15 minutes." },
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test",
  });

export const stripePaymentLimiter = createPaymentLimiter();
export const razorpayPaymentLimiter = createPaymentLimiter();
export {
  aiGenerationLimiter,
  videoGenerationLimiter,
  syllabusGenerationLimiter,
  createAIRateLimiter,
  createRedisRateLimitStore,
} from "./aiRateLimiter.js";
