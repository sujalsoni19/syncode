import {rateLimit} from "express-rate-limit";

const limiter = (limit, message, extra = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
    ...extra,
  });

export const loginLimiter = limiter(10, "Too many failed logins. Try again in 15 minutes.", {
  skipSuccessfulRequests: true, // only failures count
});
export const registerLimiter = limiter(5, "Too many sign-ups. Try again later.");
export const forgotLimiter = limiter(3, "Too many reset requests. Try again later.");