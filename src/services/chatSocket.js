/**
 * Socket.IO client for real-time chat.
 * Connects to the backend's Socket.IO namespace on the same host as the REST API.
 * Auth: JWT passed via `auth.token` in the handshake.
 *
 * Events listened:
 *   chat:newMessage   – { conversationId, message }
 *   chat:messageRead  – { conversationId, readBy, readAt }
 *
 * Usage:
 *   import { connectChat, disconnectChat, onNewMessage, offNewMessage, ... } from './chatSocket';
 *   connectChat(token);
 *   onNewMessage((payload) => { ... });
 *   // on unmount / logout:
 *   disconnectChat();
 */
import { io } from "socket.io-client";
import { BASE_URL } from "../../config";

let socket = null;

export function connectChat(token) {
  if (socket?.connected) return socket;
  if (socket) {
    socket.auth = { token };
    socket.connect();
    return socket;
  }
  socket = io(BASE_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionDelay: 2000,
    reconnectionDelayMax: 10000,
    reconnectionAttempts: Infinity,
  });
  socket.on("connect", () => {
  });
  socket.on("disconnect", (reason) => {
  });
  socket.on("connect_error", (err) => {
    console.warn("[ChatSocket] connect_error", err.message);
  });
  return socket;
}

export function disconnectChat() {
  if (!socket) return;
  socket.disconnect();
  socket = null;
}

export function getChatSocket() {
  return socket;
}

export function isConnected() {
  return !!socket?.connected;
}

/** Update the token (e.g. after refresh) so reconnections use the new one. */
export function updateToken(token) {
  if (socket) socket.auth = { token };
}

// ── event helpers ──

export function onNewMessage(cb) {
  socket?.on("chat:newMessage", cb);
}
export function offNewMessage(cb) {
  socket?.off("chat:newMessage", cb);
}

export function onMessageRead(cb) {
  socket?.on("chat:messageRead", cb);
}
export function offMessageRead(cb) {
  socket?.off("chat:messageRead", cb);
}
