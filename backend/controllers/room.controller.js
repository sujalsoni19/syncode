import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import crypto from "crypto";
import { Room } from "../models/room.model.js";
import { getIO } from "../sockets/io.js";
import { pistonLanguages, runWithPiston } from "../utils/piston.js";

const createRoom = asyncHandler(async (req, res) => {
  let roomId;
  let existingRoom;

  do {
    roomId = crypto.randomBytes(4).toString("hex");
    existingRoom = await Room.findOne({ roomId });
  } while (existingRoom);

  const room = await Room.create({
    roomId,
    ownerId: req.user._id,
  });

  if (!room) {
    throw new ApiError(500, "Something went wrong while creating room");
  }

  return res
    .status(201)
    .json(new ApiResponse(201, room, "Room created successfully"));
});

const joinRoom = asyncHandler(async (req, res) => {
  const { roomId } = req.body;

  if (!roomId) {
    throw new ApiError(400, "roomId is required");
  }

  const room = await Room.findOne({ roomId, isActive: true }).populate(
    "ownerId",
    "username fullname",
  );

  if (!room) {
    throw new ApiError(
      404,
      "Room not found. Ask the host to share the correct code.",
    );
  }

  return res
    .status(200)
    .json(new ApiResponse(200, room, "room joined successfully"));
});

const busyRooms = new Set();

const runCode = asyncHandler(async (req, res) => {
  const { roomId } = req.params;
  const { language, code, stdin, executedBy } = req.body;

  if (!language || !code) {
    throw new ApiError(400, "both fields are required");
  }
  if (!Object.hasOwn(pistonLanguages, language)) {
    throw new ApiError(400, "language not supported");
  }
  if (code.length > 20000) {
    throw new ApiError(400, "Code too large");
  }
  if (busyRooms.has(roomId)) {
    throw new ApiError(429, "This room already has a program running");
  }

  let data;
  busyRooms.add(roomId);
  try {
    data = await runWithPiston(language, code, stdin);
  } finally {
    busyRooms.delete(roomId);
  }

  getIO()
    .to(roomId)
    .emit("code-output", {
      ...data,
      executedBy: executedBy || "Guest",
      stdin: stdin || "",
    });

  res
    .status(200)
    .json(new ApiResponse(200, data, "code executed successfully"));
});

const getRoomsDetails = asyncHandler(async (req, res) => {
  const activeRooms = await Room.find({
    ownerId: req.user._id,
    isActive: true,
  })
    .sort({ createdAt: -1 })
    .limit(6);

  const closedRooms = await Room.find({
    ownerId: req.user._id,
    isActive: false,
  })
    .sort({ closedAt: -1 })
    .limit(6);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { activeRooms, closedRooms },
        "rooms fetched successfully",
      ),
    );
});

const getRoomDetails = asyncHandler(async (req, res) => {
  const { roomId } = req.params;

  const room = await Room.findOne({ roomId });

  if (!room) {
    throw new ApiError(404, "Room does not exist");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, room, "Room fetched successfully"));
});

const deleteRoom = asyncHandler(async (req, res) => {
  const room = await Room.findOneAndDelete({
    roomId: req.params.roomId,
    ownerId: req.user._id,
    isActive: false,
  });

  if (!room) {
    throw new ApiError(404, "Room not found or still active");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Room deleted successfully"));
});

export {
  createRoom,
  joinRoom,
  runCode,
  getRoomsDetails,
  getRoomDetails,
  deleteRoom,
};
