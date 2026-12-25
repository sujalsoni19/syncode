import api from "./axios.js";

export const getPistonStatus = () => api.get("/api/v1/rooms/piston-status");

export const createRoom = () => api.post("/api/v1/rooms");

export const joinRoom = (roomId) => api.post("/api/v1/rooms/room", { roomId });

export const runCode = (roomId, data) =>
  api.post(`/api/v1/rooms/room/${roomId}/run`, data);

export const getRoomDetails = () => api.get("/api/v1/rooms");

export const getSingleRoomDetails = (roomId) =>
  api.get(`/api/v1/rooms/room/${roomId}`);

export const deleteRoom = (roomId) =>
  api.delete(`/api/v1/rooms/room/${roomId}`);
