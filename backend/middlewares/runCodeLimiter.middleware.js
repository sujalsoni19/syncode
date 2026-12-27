import {rateLimit} from "express-rate-limit";

const limiter = (windowMs, limit, message, extra = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
    ...extra,
  });

export const runCodeLimiter = [
  // per IP: burst and hourly
  limiter(60 * 1000, 5, "Too many runs. Wait a minute."),
  limiter(60 * 60 * 1000, 60, "Hourly run limit reached."),
  // per room, so several users cannot flood one room
  limiter(60 * 1000, 10, "This room is running code too often.", {
    keyGenerator: (req) => `room:${req.params.roomId}`,
  }),
];
