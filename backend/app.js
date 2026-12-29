import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

const app = express();
app.set("trust proxy", 1);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN,
    credentials: true,
  }),
);

app.use(express.json({ limit: "100kb" }));

app.use(express.urlencoded({ extended: true, limit: "16kb" }));

app.use(cookieParser());

// health check endpoint for chcecking if the server is running
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

import userRouter from "./routes/user.route.js";

//http://localhost:4000/api/v1/users/register
app.use("/api/v1/users", userRouter);

import roomRouter from "./routes/room.route.js";

app.use("/api/v1/rooms", roomRouter);

// import global error handler
import { errorHandler } from "./middlewares/errorHandler.middleware.js";

app.use(errorHandler);

export { app };
