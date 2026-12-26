import {
  addParticipant,
  getParticipants,
  disconnectTimers,
} from "../../memory/roomParticipants.js";

import { roomCreated, userJoined, getTimeline } from "../../memory/timeline.js";

import generateGuestName from "../../utils/generateGuestName.js";
import generateColor from "../../utils/generateColors.js";

import { latestCode } from "./codeChange.handler.js";
import { latestLanguage } from "./languageChange.handler.js";

import { Room } from "../../models/room.model.js";

const sendRoomState = (socket, roomId, hasOthers) => {
  if (latestCode[roomId] !== undefined) {
    // the server's copy is always available
    socket.emit("sync-code", {
      code: latestCode[roomId],
      language: latestLanguage[roomId] || "javascript",
    });
    return;
  }
  if (latestLanguage[roomId]) {
    socket.emit("language-change", { language: latestLanguage[roomId] });
  }
  if (hasOthers) socket.to(roomId).emit("request-sync-code", socket.id);
};

const joinRoom = (socket, io) => {
  socket.on("join-room", async (payload) => {
    const { roomId, userId, name } = payload || {};
    if (typeof roomId !== "string" || typeof userId !== "string") return;

    try {
      const exists = await Room.exists({ roomId, isActive: true });
      if (!exists) {
        socket.emit("kicked", { message: "Room not found or closed" });
        return;
      }
    } catch (error) {
      console.error("Join failed:", error);
      return;
    }

    if (!socket.connected) return; // they left while we were checking

    const participants = getParticipants(roomId);
    const alreadyJoined = participants.find((p) => p.userId === userId);

    // ROOM FULL CHECK
    if (!alreadyJoined && participants.length >= 10) {
      socket.emit("room-full");
      return;
    }

    // RECONNECT CASE
    if (alreadyJoined) {
      alreadyJoined.socketId = socket.id;

      socket.join(roomId);

      if (disconnectTimers[userId]) {
        clearTimeout(disconnectTimers[userId]);
        delete disconnectTimers[userId];
      }

      console.log("user reconnected:", socket.id);

      // send timeline history
      socket.emit("timeline-history", getTimeline(roomId));

      const roomParticipants = getParticipants(roomId);

      // if other users exist → ask them to sync
      sendRoomState(socket, roomId, roomParticipants.length > 1);

      socket.nsp.to(roomId).emit("participants", roomParticipants);

      console.log(roomParticipants);

      return;
    }

    // NEW USER
    socket.join(roomId);

    const participant = {
      socketId: socket.id,
      userId,
      name: name || generateGuestName(),
      color: generateColor(roomId),
    };

    const isFirstUser = participants.length === 0;

    addParticipant(roomId, participant);

    const updatedParticipants = getParticipants(roomId);

    let event;

    // ROOM CREATION
    if (isFirstUser) {
      event = roomCreated(roomId, participant);
    } else {
      event = userJoined(roomId, participant);
    }

    if (event) {
      io.to(roomId).emit("timeline-event", event);
      console.log(event);
    }

    // send timeline history to the new user
    socket.emit("timeline-history", getTimeline(roomId));

    // CODE SYNC LOGIC
    sendRoomState(socket, roomId, updatedParticipants.length > 1);

    socket.nsp.to(roomId).emit("participants", updatedParticipants);

    console.log(updatedParticipants);
  });
};

export default joinRoom;
