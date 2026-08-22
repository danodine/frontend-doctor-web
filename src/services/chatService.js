/**
 * Doctor–Patient Chat API service.
 * Base: /api/chat. Auth: Bearer token (doctor or patient).
 * @see Documentation/CHAT_API.md
 */
import api from "../utils/axiosInstance";

const BASE = "/chat";

/**
 * List conversations for the current user (with lastMessage for preview).
 * @returns {Promise<{ conversations: Array }>}
 */
export async function getConversations() {
  const { data } = await api.get(`${BASE}/conversations`);
  const conversations = data?.data?.conversations ?? data?.conversations ?? [];
  return { conversations };
}

/**
 * Get or create a conversation with a doctor (as patient) or patient (as doctor).
 * @param {{ doctorId: string, patientId: string }} payload
 * @returns {Promise<{ conversation: { _id: string, doctor: object, patient: object } }>}
 */
export async function getOrCreateConversation(payload) {
  const { data } = await api.post(`${BASE}/conversations`, payload);
  const conversation = data?.data?.conversation ?? data?.conversation;
  return { conversation };
}

/**
 * Always create a NEW conversation thread with a patient (W13) — never reuses
 * an existing one. Doctor/secretary only.
 * @param {{ doctorId: string, patientId: string }} payload
 * @returns {Promise<{ conversation: object }>}
 */
export async function createNewConversation(payload) {
  const { data } = await api.post(`${BASE}/conversations/new`, payload);
  const conversation = data?.data?.conversation ?? data?.conversation;
  return { conversation };
}

/**
 * Get one conversation by ID.
 * @param {string} conversationId
 * @returns {Promise<{ conversation: object }>}
 */
export async function getConversation(conversationId) {
  const { data } = await api.get(`${BASE}/conversations/${conversationId}`);
  const conversation = data?.data?.conversation ?? data?.conversation;
  return { conversation };
}

/**
 * Mark a conversation as read for the current user (sets last-read to now).
 * Optional: if you always load messages when opening the thread, GET messages already marks as read.
 * Use this to clear the badge without loading messages, or to mark as read as soon as the user opens the thread.
 * @param {string} conversationId
 * @returns {Promise<{ conversation?: object }>}
 */
export async function markConversationAsRead(conversationId) {
  const { data } = await api.patch(`${BASE}/conversations/${conversationId}/read`);
  const conversation = data?.data?.conversation ?? data?.conversation;
  return { conversation };
}

/**
 * List messages (oldest first). Use page/limit for pagination; increase page for "load more".
 * @param {string} conversationId
 * @param {{ page?: number, limit?: number }} params
 * @returns {Promise<{ messages: Array, total?: number }>}
 */
export async function getMessages(conversationId, params = {}) {
  const page = params.page ?? 1;
  const limit = params.limit ?? 50;
  const { data } = await api.get(
    `${BASE}/conversations/${conversationId}/messages`,
    { params: { page, limit } }
  );
  const messages = data?.data?.messages ?? data?.messages ?? [];
  const total = data?.data?.total ?? data?.total;
  return { messages, total };
}

/**
 * Delete a conversation (and all its messages). Doctor-only — the backend rejects
 * this for secretaries and patients even though both can read/write the conversation.
 * @param {string} conversationId
 * @returns {Promise<void>}
 */
export async function deleteConversation(conversationId) {
  await api.delete(`${BASE}/conversations/${conversationId}`);
}

/**
 * Send a text message.
 * @param {string} conversationId
 * @param {{ body: string }} payload
 * @returns {Promise<{ message: object }>}
 */
export async function sendMessage(conversationId, payload) {
  const { data } = await api.post(
    `${BASE}/conversations/${conversationId}/messages`,
    payload
  );
  const raw = data?.data?.message ?? data?.message ?? data?.data ?? data;
  const message = raw && typeof raw === "object" && (raw.body != null || raw._id != null) ? raw : null;
  return { message };
}
