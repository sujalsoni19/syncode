import { findParticipantRoom } from "../../memory/roomParticipants.js";

const lastSent = new Map();

const codeOutput = (socket, io) => {
  socket.on("code-output", (payload) => {
    const roomId = findParticipantRoom(socket.id);
    const { output, stdin, executedBy } = payload || {};

    if (!roomId || typeof output !== "string") return;

    const now = Date.now();
    if (now - (lastSent.get(socket.id) || 0) < 1000) return;
    lastSent.set(socket.id, now);

    io.to(roomId).emit("code-output", {
      output: output.slice(0, 66000),
      stdin: String(stdin || "").slice(0, 5000),
      executedBy: String(executedBy || "Guest").slice(0, 50),
    });
  });

  socket.on("disconnect", () => lastSent.delete(socket.id));
};

export default codeOutput;