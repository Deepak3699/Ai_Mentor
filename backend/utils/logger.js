import pino from "pino";
import { getRequestContext } from "../middleware/requestContext.js";

const isProduction = process.env.NODE_ENV === "production";

const err = (e) => ({
  type: e?.type || e?.name || "Error",
  code: e?.code || e?.error?.code,
  statusCode: e?.statusCode || e?.status,
  ...(isProduction ? {} : { message: e?.message, stack: e?.stack }),
});

const buildLogger = (name = "LOG", prodRedactPaths = [], options = {}) => {
  const paths = isProduction ? [...prodRedactPaths] : [];

  return pino(
    {
      name,
      level: process.env.LOG_LEVEL || (isProduction ? "info" : "debug"),
      redact: { paths, censor: "*******" },
      serializers: { err },
      mixin() {
        const ctx = getRequestContext();
        if (!ctx?.correlationId) {
          return {};
        }
        return {
          correlationId: ctx.correlationId,
          requestId: ctx.requestId ?? ctx.correlationId,
        };
      },
      ...options,
    },
    options.destination,
  );
};

export default buildLogger;
