import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import {
  registerUser,
  loginUser,
  logoutUser,
  refreshAccessToken,
  getCurrentUser,
  updateUser,
  changePassword,
  forgotPassword,
  resetPassword,
} from "../controllers/user.controller.js";
import {
  loginLimiter,
  registerLimiter,
  forgotLimiter,
} from "../middlewares/authLimiter.middleware.js";

const router = Router();

router.route("/register").post(registerLimiter, registerUser);
router.route("/login").post(loginLimiter, loginUser);

router.route("/logout").post(verifyJWT, logoutUser);

router.route("/refresh-token").post(refreshAccessToken);

router.route("/me").get(verifyJWT, getCurrentUser);

router.route("/me").patch(verifyJWT, updateUser);

router.route("/change-password").patch(verifyJWT, changePassword);

router.route("/forgot-password").post(forgotLimiter, forgotPassword);

router.route("/reset-password/:token").post(resetPassword);

export default router;
