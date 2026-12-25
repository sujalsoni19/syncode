import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import {
  createRoom,
  joinRoom,
  runCode,
  getRoomsDetails,
  getRoomDetails,
  deleteRoom,
} from "../controllers/room.controller.js";
import { runCodeLimiter } from "../middlewares/runCodeLimiter.middleware.js";

const router = Router();

router.route("/").post(verifyJWT, createRoom);

router.route("/room").post(joinRoom);

router.get("/piston-status", async (req, res) => {
  try {
    const response = await fetch(`${process.env.PISTON_URL}/api/v2/runtimes`, {
      signal: AbortSignal.timeout(3000),
    });
    const list = await response.json();
    const ready = ["c", "c++", "java", "go"].every((name) =>
      list.some((item) => item.language === name),
    );
    res.json({ ready });
  } catch {
    res.json({ ready: false });
  }
});

router.route("/room/:roomId/run").post(runCodeLimiter, runCode);

router.route("/").get(verifyJWT, getRoomsDetails);

router.route("/room/:roomId").get(getRoomDetails);

router.delete("/room/:roomId", verifyJWT, deleteRoom);

export default router;
