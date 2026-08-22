import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchPatients } from "../../redux/slices/doctorSlice";
import api from "../../utils/axiosInstance";
import {
  getConversations,
  getOrCreateConversation,
  createNewConversation,
  getMessages,
  sendMessage as sendMessageApi,
  markConversationAsRead,
  deleteConversation as deleteConversationApi,
} from "../../services/chatService";
import { Trash2 } from "lucide-react";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import {
  connectChat,
  disconnectChat,
  onNewMessage,
  offNewMessage,
  onMessageRead,
  offMessageRead,
} from "../../services/chatSocket";
import { getProfileImageUrlFromUser, getInitials } from "../../utils/helpers";
import AuthedAvatar from "../../components/AuthedAvatar";
import { parseUTC } from "../../utils/dateUtils";
import { useTranslation } from "../../hooks/useTranslation";
import { format, isToday, isYesterday } from "date-fns";
import Toast, { useToast } from "../../components/ui/Toast";
import { getUserFacingErrorMessage } from "../../utils/errorMessages";
import { PLATFORM } from "../../constants/config";

const MESSAGES_PAGE_SIZE = 50;
const CONVERSATIONS_DISPLAY_LIMIT = 50;
const FALLBACK_POLL_MS = PLATFORM.chatFallbackPollMs; // socket handles real-time; this is a safety net
const CONVERSATIONS_DEBOUNCE_MS = 2000;

function formatMessageTime(dateStr) {
  const d = parseUTC(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  if (isToday(d)) return format(d, "HH:mm");
  if (isYesterday(d)) return "Ayer, " + format(d, "HH:mm");
  return format(d, "dd/MM/yyyy HH:mm");
}

function formatListTime(dateStr) {
  const d = parseUTC(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  if (isToday(d)) return format(d, "HH:mm");
  if (isYesterday(d)) return "Ayer";
  return format(d, "dd/MM/yyyy");
}

function sortConversations(list) {
  return list.slice().sort((a, b) => {
    const aTime = a.lastMessage?.createdAt || a.updatedAt || a.createdAt || "";
    const bTime = b.lastMessage?.createdAt || b.updatedAt || b.createdAt || "";
    return parseUTC(bTime).getTime() - parseUTC(aTime).getTime();
  });
}

export default function Chat() {
  const { t } = useTranslation();
  const c = t.common || {};
  const chatT = t.chat || {};
  const dispatch = useDispatch();
  const authUser = useSelector((s) => s.auth.user);
  const userType = useSelector((s) => s.auth.userType) || authUser?.type;
  const { patients, patientsLoading } = useSelector((s) => s.doctor);
  const { toast, showToast, hideToast } = useToast();

  const doctorId = authUser?.id ?? authUser?._id ?? null;
  const isDoctor = userType === "doctor";
  const isSecretary = userType === "secretary";
  const canUseChat = isDoctor || isSecretary;

  const [conversations, setConversations] = useState([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [deletingConversationId, setDeletingConversationId] = useState(null);
  const selectedConvIdRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [messagesTotal, setMessagesTotal] = useState(0);
  const [messagesPage, setMessagesPage] = useState(1);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputBody, setInputBody] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [createChatOpen, setCreateChatOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const pollTimerRef = useRef(null);
  const convDebounceRef = useRef(null);
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;

  // Secretary state
  const [secretaryDoctors, setSecretaryDoctors] = useState([]);
  const [secretaryDoctorsLoading, setSecretaryDoctorsLoading] = useState(false);
  const [secretarySelectedDoctorId, setSecretarySelectedDoctorId] = useState("");
  const [secretaryPatients, setSecretaryPatients] = useState([]);
  const [secretaryPatientsLoading, setSecretaryPatientsLoading] = useState(false);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  // ── Conversation list (debounced refresh) ──

  const loadConversations = useCallback(async (showSpinner = false) => {
    if (showSpinner) setConversationsLoading(true);
    try {
      const { conversations: list } = await getConversations();
      const sorted = sortConversations(list || []).slice(0, CONVERSATIONS_DISPLAY_LIMIT);
      setConversations(sorted);
    } catch (err) {
      console.error("[Chat] loadConversations:", err);
    } finally {
      if (showSpinner) setConversationsLoading(false);
    }
  }, []);

  const refreshConversationsDebounced = useCallback(() => {
    if (convDebounceRef.current) clearTimeout(convDebounceRef.current);
    convDebounceRef.current = setTimeout(() => loadConversations(false), CONVERSATIONS_DEBOUNCE_MS);
  }, [loadConversations]);

  useEffect(() => {
    loadConversations(true);
  }, [loadConversations]);

  // Doctor: load linked patients
  useEffect(() => {
    if (isDoctor && !patients?.length) dispatch(fetchPatients());
  }, [isDoctor, dispatch, patients?.length]);

  // Secretary: load linked doctors
  useEffect(() => {
    if (!isSecretary || !createChatOpen) return;
    setSecretaryDoctorsLoading(true);
    api
      .get("/secretaries/me/doctors")
      .then(({ data }) => {
        const list = data?.data?.doctors ?? data?.doctors ?? data?.data ?? data ?? [];
        setSecretaryDoctors(Array.isArray(list) ? list : []);
        setSecretarySelectedDoctorId("");
        setSecretaryPatients([]);
      })
      .catch(() => setSecretaryDoctors([]))
      .finally(() => setSecretaryDoctorsLoading(false));
  }, [isSecretary, createChatOpen]);

  // Secretary: load patients for selected doctor
  useEffect(() => {
    if (!isSecretary || !secretarySelectedDoctorId) {
      setSecretaryPatients([]);
      return;
    }
    setSecretaryPatientsLoading(true);
    api
      .get(`/doctors/${secretarySelectedDoctorId}/patients`, { params: { page: 1, limit: 200 } })
      .then(({ data }) => {
        const list = data?.data?.patients ?? data?.patients ?? data?.data ?? data ?? [];
        setSecretaryPatients(Array.isArray(list) ? list : []);
      })
      .catch(() => setSecretaryPatients([]))
      .finally(() => setSecretaryPatientsLoading(false));
  }, [isSecretary, secretarySelectedDoctorId]);

  const otherParty = useMemo(() => {
    if (!selectedConversation) return null;
    if (isDoctor || isSecretary) return selectedConversation.patient;
    return selectedConversation.doctor;
  }, [selectedConversation, isDoctor, isSecretary]);

  // ── Open a conversation ──

  const openConversation = useCallback((conv) => {
    setSelectedConversation(conv);
    selectedConvIdRef.current = conv._id;
    setMessages([]);
    setMessagesPage(1);
    setMessagesTotal(0);
    markConversationAsRead(conv._id).catch(() => {});
    // Clear unread locally so badge disappears instantly
    setConversations((prev) =>
      prev.map((c) => (c._id === conv._id ? { ...c, unreadCount: 0 } : c))
    );
  }, []);

  // ── Load messages (merge mode for polls, replace for initial load) ──

  const loadMessages = useCallback(
    async (conversationId, page = 1, prependOlder = false) => {
      if (!conversationId) return;
      setMessagesLoading(true);
      try {
        const { messages: list, total } = await getMessages(conversationId, {
          page,
          limit: MESSAGES_PAGE_SIZE,
        });
        if (prependOlder && (list?.length ?? 0) > 0) {
          setMessages((prev) => [...(list || []), ...prev]);
        } else if (!prependOlder) {
          setMessages(list || []);
        }
        setMessagesTotal(total ?? (list?.length ?? 0));
        setMessagesPage(page);
        if (!prependOlder) setTimeout(scrollToBottom, 100);
      } catch (err) {
        console.error("[Chat] loadMessages:", err);
      } finally {
        setMessagesLoading(false);
      }
    },
    [scrollToBottom]
  );

  // Load messages when conversation changes
  useEffect(() => {
    if (!selectedConversation?._id) return;
    loadMessages(selectedConversation._id, 1);
  }, [selectedConversation?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Socket.IO real-time ──

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token || !canUseChat) return;
    connectChat(token);

    const handleNewMessage = ({ conversationId, message }) => {
      if (!conversationId || !message) return;

      // If the open conversation received a new message, append it (dedupe by _id)
      if (selectedConvIdRef.current === conversationId) {
        setMessages((prev) => {
          const exists = prev.some((m) => m._id === message._id);
          if (exists) return prev;
          return [...prev, message];
        });
        setMessagesTotal((prev) => prev + 1);
        setTimeout(scrollToBottom, 50);
        markConversationAsRead(conversationId).catch(() => {});
      }

      // Update conversation list: bump last message and unread
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c._id === conversationId);
        if (idx === -1) {
          // Conversation not in list yet; do a full refresh
          refreshConversationsDebounced();
          return prev;
        }
        const updated = prev.map((c) => {
          if (c._id !== conversationId) return c;
          const isOpen = selectedConvIdRef.current === conversationId;
          return {
            ...c,
            lastMessage: { body: message.body, createdAt: message.createdAt },
            updatedAt: message.createdAt,
            unreadCount: isOpen ? 0 : (c.unreadCount || 0) + 1,
          };
        });
        return sortConversations(updated);
      });
    };

    const handleMessageRead = ({ conversationId }) => {
      if (!conversationId) return;
      if (selectedConvIdRef.current === conversationId) {
        setMessages((prev) => prev.map((m) => ({ ...m, isNew: false })));
      }
      setConversations((prev) =>
        prev.map((c) =>
          c._id === conversationId ? { ...c, unreadCount: 0 } : c
        )
      );
    };

    onNewMessage(handleNewMessage);
    onMessageRead(handleMessageRead);

    return () => {
      offNewMessage(handleNewMessage);
      offMessageRead(handleMessageRead);
      disconnectChat();
    };
  }, [canUseChat, scrollToBottom, refreshConversationsDebounced]);

  // ── Fallback poll (long interval, merge-based) ──

  useEffect(() => {
    if (!selectedConversation?._id) return;
    pollTimerRef.current = setInterval(async () => {
      try {
        const { messages: list, total } = await getMessages(selectedConversation._id, {
          page: 1,
          limit: MESSAGES_PAGE_SIZE,
        });
        if (!list?.length) return;
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m._id));
          const newMsgs = list.filter((m) => !existingIds.has(m._id));
          if (newMsgs.length === 0) return prev;
          return [...prev, ...newMsgs];
        });
        setMessagesTotal(total ?? list.length);
      } catch {
        // silent
      }
    }, FALLBACK_POLL_MS);
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [selectedConversation?._id]);

  // ── Send message ──

  const handleSend = useCallback(async () => {
    const body = (inputBody || "").trim();
    const conversationId = selectedConversation?._id;
    if (!body || !conversationId || sending) return;
    setSending(true);
    setInputBody("");
    try {
      const res = await sendMessageApi(conversationId, { body });
      const newMessage = res?.message;
      const fallbackSenderType = isSecretary ? "secretary" : "doctor";
      const messageToAdd = newMessage && (newMessage.body != null || newMessage._id)
        ? newMessage
        : {
            _id: `temp-${Date.now()}`,
            body,
            senderType: fallbackSenderType,
            createdAt: new Date().toISOString(),
            sender: authUser ? { fullName: authUser.fullName || authUser.name } : {},
          };
      // Append (dedupe: socket may have already delivered it)
      setMessages((prev) => {
        const exists = prev.some((m) => m._id === messageToAdd._id);
        if (exists) return prev;
        return [...prev, messageToAdd];
      });
      setMessagesTotal((prev) => prev + 1);
      setTimeout(scrollToBottom, 50);

      // Update conversation list locally (no full refetch)
      setConversations((prev) => {
        const updated = prev.map((c) => {
          if (c._id !== conversationId) return c;
          return {
            ...c,
            lastMessage: { body: messageToAdd.body, createdAt: messageToAdd.createdAt },
            updatedAt: messageToAdd.createdAt,
          };
        });
        return sortConversations(updated);
      });
    } catch (err) {
      console.error("[Chat] sendMessage:", err);
      setInputBody(body);
      showToast(getUserFacingErrorMessage(err, "No se pudo enviar el mensaje. Intenta nuevamente."), "error");
    } finally {
      setSending(false);
    }
  }, [inputBody, selectedConversation?._id, sending, scrollToBottom, authUser, isSecretary, showToast]);

  // ── Create chat ──

  const handleCreateChat = useCallback(
    async (patient, doctorIdForSecretary = null) => {
      const docId = isSecretary ? doctorIdForSecretary : doctorId;
      if (!docId || !patient?._id) return;
      setCreateChatOpen(false);
      setSecretarySelectedDoctorId("");
      setSecretaryPatients([]);
      try {
        // W13: always start a NEW thread instead of reopening the same one.
        const { conversation } = await createNewConversation({
          doctorId: docId,
          patientId: patient._id,
        });
        if (conversation) {
          setSelectedConversation(conversation);
          selectedConvIdRef.current = conversation._id;
          setMessages([]);
          setMessagesPage(1);
          await loadMessages(conversation._id, 1);
          await loadConversations(false);
        }
      } catch (err) {
        console.error("[Chat] createNewConversation:", err);
        showToast(getUserFacingErrorMessage(err, "No se pudo iniciar la conversación. Intenta nuevamente."), "error");
      }
    },
    [doctorId, isSecretary, loadMessages, loadConversations, showToast]
  );

  // ── Delete conversation (doctor-only) ──

  const performDeleteConversation = useCallback(
    async (conversationId) => {
      setConfirmDialog(null);
      setDeletingConversationId(conversationId);
      try {
        await deleteConversationApi(conversationId);
        setConversations((prev) => prev.filter((c) => c._id !== conversationId));
        if (selectedConvIdRef.current === conversationId) {
          setSelectedConversation(null);
          selectedConvIdRef.current = null;
          setMessages([]);
        }
        showToast(chatT.conversationDeleted || "Conversación eliminada.", "success");
      } catch (err) {
        showToast(getUserFacingErrorMessage(err, "No se pudo eliminar la conversación. Intenta nuevamente."), "error");
      } finally {
        setDeletingConversationId(null);
      }
    },
    [showToast, chatT.conversationDeleted]
  );

  const handleDeleteConversation = useCallback(
    (conversationId) => {
      setConfirmDialog({
        message:
          chatT.confirmDeleteConversation ||
          "¿Eliminar esta conversación? Esta acción no se puede deshacer y se perderán todos los mensajes.",
        confirmText: chatT.delete || "Eliminar",
        cancelText: chatT.cancel || "Cancelar",
        confirmColor: "#DC2626",
        onClose: () => setConfirmDialog(null),
        onConfirm: () => performDeleteConversation(conversationId),
      });
    },
    [chatT.confirmDeleteConversation, chatT.delete, chatT.cancel, performDeleteConversation]
  );

  // ── Derived data ──

  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase().trim();
    return conversations.filter((conv) => {
      const patient = conv.patient;
      const doctor = conv.doctor;
      return (
        (patient?.fullName || "").toLowerCase().includes(q) ||
        (patient?.email || "").toLowerCase().includes(q) ||
        (doctor?.fullName || "").toLowerCase().includes(q) ||
        (doctor?.email || "").toLowerCase().includes(q)
      );
    });
  }, [conversations, searchQuery]);

  const patientOptions = useMemo(() => {
    if (isSecretary) return [];
    // W13: show ALL linked patients — a doctor can start a new thread even with
    // a patient they already have a conversation with (no longer filtered out).
    return (patients || []).filter((p) => p._id);
  }, [patients, isSecretary]);

  const groupedMessages = useMemo(() => {
    const groups = [];
    let currentDate = null;
    for (const msg of messages) {
      const d = msg.createdAt ? parseUTC(msg.createdAt) : null;
      const dateKey = d ? format(d, "yyyy-MM-dd") : null;
      if (dateKey && dateKey !== currentDate) {
        currentDate = dateKey;
        groups.push({ type: "date", key: dateKey, label: formatListTime(msg.createdAt) });
      }
      groups.push({ type: "message", key: msg._id, message: msg });
    }
    return groups;
  }, [messages]);

  if (!canUseChat) {
    return (
      <div className="flex h-full items-center justify-center rounded-2xl bg-white/90 p-8 shadow-xl">
        <p className="text-gray-600">{chatT.onlyDoctors || "El chat está disponible solo para doctores y secretarias."}</p>
      </div>
    );
  }

  return (
    <div className="flex h-full gap-4">
      {/* Conversation list */}
      <div
        className={`${selectedConversation ? 'hidden lg:flex' : 'flex'} w-full lg:w-80 shrink-0 flex-col rounded-2xl bg-white/95 shadow-xl lg:min-w-[280px]`}
      >
        <div className="border-b border-gray-200/60 p-4">
          <h2 className="mb-3 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
            {chatT.chats || "Chats"}
          </h2>
          {isDoctor && (
            <button
              type="button"
              onClick={() => setCreateChatOpen(true)}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium text-white transition shadow-md hover:opacity-95"
              style={{
                background: "linear-gradient(135deg, rgba(81, 232, 239, 1), rgba(67, 144, 246, 0.9))",
              }}
            >
              <span>+</span>
              {chatT.createNewChat || "Nuevo chat"}
            </button>
          )}
          {isSecretary && (
            <button
              type="button"
              onClick={() => setCreateChatOpen(true)}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium text-white transition shadow-md hover:opacity-95"
              style={{
                background: "linear-gradient(135deg, rgba(81, 232, 239, 1), rgba(67, 144, 246, 0.9))",
              }}
            >
              <span>+</span>
              {chatT.openChat || "Abrir chat"}
            </button>
          )}
          <input
            type="text"
            placeholder={c.search || "Buscar"}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-gray-50/80 px-3 py-2 text-sm outline-none placeholder:text-gray-400 focus:border-blue-300 focus:ring-1 focus:ring-blue-200"
            style={{ color: "#1C1C1E" }}
          />
        </div>
        <div className="flex-1 overflow-y-auto">
          {conversationsLoading ? (
            <div className="flex justify-center py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" />
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-4 text-center text-sm" style={{ color: "#555" }}>
              {chatT.noConversations || "No hay conversaciones. Crea un chat con un paciente."}
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {filteredConversations.map((conv) => {
                const patient = conv.patient;
                const doctor = conv.doctor;
                const displayName = (patient?.fullName || patient?.name) || "—";
                const avatarUrl = getProfileImageUrlFromUser(patient);
                const last = conv.lastMessage;
                const isSelected = selectedConversation?._id === conv._id;
                const subtitle = isSecretary ? (doctor?.fullName || doctor?.name || "—") : (chatT.withPatient || "Paciente");
                const unreadCount = Math.max(0, Number(conv.unreadCount) || 0);
                return (
                  <li key={conv._id}>
                    <button
                      type="button"
                      onClick={() => openConversation(conv)}
                      className={`flex w-full items-start gap-3 p-3 text-left transition ${
                        isSelected ? "bg-blue-50/80" : "hover:bg-gray-50/80"
                      }`}
                    >
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-200">
                        <AuthedAvatar
                          src={avatarUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          fallback={
                            <span
                              className="flex h-full w-full items-center justify-center text-sm font-medium"
                              style={{ color: "#555" }}
                            >
                              {getInitials(displayName)}
                            </span>
                          }
                        />
                        {unreadCount > 0 && (
                          <span
                            className="absolute -right-0.5 -top-0.5 flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold text-white"
                            style={{ backgroundColor: "#2563eb" }}
                            aria-label={chatT.unreadCount ?? "Mensajes sin leer"}
                          >
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium" style={{ color: "#1C1C1E" }}>
                          {displayName}
                        </div>
                        <div className="truncate text-xs" style={{ color: "#555" }}>
                          {last?.body ?? (isSecretary ? `Dr. ${subtitle}` : (chatT.noMessagesYet || "Sin mensajes"))}
                        </div>
                      </div>
                      {last?.createdAt && (
                        <span className="shrink-0 text-xs" style={{ color: "#888" }}>
                          {formatListTime(last.createdAt)}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Message area */}
      <div className={`${selectedConversation ? 'flex' : 'hidden lg:flex'} flex-1 flex-col rounded-2xl bg-white/95 shadow-xl min-w-0`}>
        {!selectedConversation ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8" style={{ color: "#555" }}>
            <p className="text-sm">{chatT.selectConversation || "Selecciona una conversación o crea un nuevo chat."}</p>
          </div>
        ) : (
          <>
            <div
              className="flex items-center gap-3 border-b border-gray-200/60 px-4 py-3"
              style={{ color: "#1C1C1E" }}
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedConversation(null);
                  selectedConvIdRef.current = null;
                }}
                className="shrink-0 rounded-lg p-2 hover:bg-gray-100 lg:hidden"
                aria-label={c.back || "Volver"}
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-200">
                {otherParty && (
                  <AuthedAvatar
                    src={getProfileImageUrlFromUser(otherParty)}
                    alt=""
                    className="h-full w-full object-cover"
                    fallback={
                      <span className="flex h-full w-full items-center justify-center text-sm font-medium" style={{ color: "#555" }}>
                        {getInitials(otherParty.fullName || otherParty.name || "")}
                      </span>
                    }
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {otherParty?.fullName || otherParty?.name || "—"}
                </div>
                <div className="text-xs" style={{ color: "#555" }}>
                  {isSecretary && selectedConversation?.doctor
                    ? (chatT.withDoctor || "Con") + " " + (selectedConversation.doctor.fullName || selectedConversation.doctor.name || "—")
                    : (chatT.withPatient || "Paciente")}
                </div>
              </div>
              {isDoctor && (
                <button
                  type="button"
                  onClick={() => handleDeleteConversation(selectedConversation._id)}
                  disabled={deletingConversationId === selectedConversation._id}
                  className="flex-shrink-0 rounded-lg p-2 transition-colors hover:bg-red-50 disabled:opacity-50"
                  style={{ color: "#991b1b" }}
                  title={chatT.deleteConversation || "Eliminar conversación"}
                  aria-label={chatT.deleteConversation || "Eliminar conversación"}
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {messagesLoading && messages.length === 0 ? (
                <div className="flex justify-center py-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" />
                </div>
              ) : (
                <>
                  {messagesTotal > messages.length && (
                    <div className="flex justify-center py-2">
                      <button
                        type="button"
                        onClick={() => loadMessages(selectedConversation._id, messagesPage + 1, true)}
                        disabled={messagesLoading}
                        className="text-sm font-medium hover:underline disabled:opacity-50"
                        style={{ color: "#2563eb" }}
                      >
                        {chatT.loadOlder || "Cargar mensajes anteriores"}
                      </button>
                    </div>
                  )}
                  {groupedMessages.map((item) =>
                    item.type === "date" ? (
                      <div key={item.key} className="flex justify-center py-2">
                        <span className="rounded-full bg-gray-100 px-3 py-1 text-xs" style={{ color: "#555" }}>
                          {item.label}
                        </span>
                      </div>
                    ) : (
                      <div
                        key={item.message._id}
                        className={`flex ${
                          item.message.senderType === "doctor" || item.message.senderType === "secretary"
                            ? "justify-end"
                            : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${item.message.isNew ? "ring-1 ring-blue-400/60 ring-offset-1 ring-offset-white" : ""}`}
                          style={
                            item.message.senderType === "doctor"
                              ? {
                                  background: "linear-gradient(135deg, rgba(81, 232, 239, 0.9), rgba(67, 144, 246, 0.7))",
                                  color: "#1C1C1E",
                                }
                              : item.message.senderType === "secretary"
                                ? { backgroundColor: "rgba(251, 191, 36, 0.25)", color: "#1C1C1E", border: "1px solid rgba(251, 191, 36, 0.5)" }
                                : { backgroundColor: "#f1f5f9", color: "#1C1C1E" }
                          }
                        >
                          {item.message.isNew && (
                            <span className="mb-1 inline-block text-xs font-medium" style={{ color: "#2563eb" }}>
                              {chatT.newMessage || "Nuevo"}
                            </span>
                          )}
                          {item.message.senderType === "secretary" && (item.message.sender?.fullName || item.message.sender?.name) && (
                            <div className="mb-0.5 text-xs font-medium opacity-90">
                              {item.message.sender.fullName || item.message.sender.name} ({chatT.secretary || "Secretaria"})
                            </div>
                          )}
                          <div>{item.message.body}</div>
                          <div className="mt-1 text-right text-xs opacity-80">
                            {formatMessageTime(item.message.createdAt)}
                          </div>
                        </div>
                      </div>
                    )
                  )}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            <div className="border-t border-gray-200/60 p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  placeholder={chatT.typeMessage || "Escribe un mensaje..."}
                  value={inputBody}
                  onChange={(e) => setInputBody(e.target.value)}
                  className="flex-1 rounded-xl border border-gray-200 bg-gray-50/80 px-4 py-2.5 text-sm outline-none placeholder:text-gray-400 focus:border-blue-300 focus:ring-1 focus:ring-blue-200"
                  style={{ color: "#1C1C1E" }}
                />
                <button
                  type="submit"
                  disabled={sending || !inputBody.trim()}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow transition disabled:opacity-50 hover:opacity-95"
                  style={{
                    background: "linear-gradient(135deg, rgba(81, 232, 239, 1), rgba(67, 144, 246, 0.9))",
                  }}
                  aria-label={chatT.send || "Enviar"}
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </button>
              </form>
            </div>
          </>
        )}
      </div>

      {/* Create new chat modal (doctor) / Open chat modal (secretary) */}
      {createChatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => {
            setCreateChatOpen(false);
            setSecretarySelectedDoctorId("");
            setSecretaryPatients([]);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-4 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
              {isSecretary ? (chatT.openChat || "Abrir chat") : (chatT.createNewChat || "Nuevo chat")}
            </h3>
            {isSecretary ? (
              <>
                <label className="mb-2 block text-sm font-medium" style={{ color: "#1C1C1E" }}>
                  {chatT.selectDoctor || "Doctor"}
                </label>
                <select
                  value={secretarySelectedDoctorId}
                  onChange={(e) => setSecretarySelectedDoctorId(e.target.value)}
                  className="mb-4 w-full rounded-xl border border-gray-200 bg-gray-50/80 px-3 py-2 text-sm outline-none focus:border-blue-300"
                  style={{ color: "#1C1C1E" }}
                >
                  <option value="">—</option>
                  {secretaryDoctors.map((d) => (
                    <option key={d._id} value={d._id}>{d.fullName || d.name || d.email || d._id}</option>
                  ))}
                </select>
                {secretaryDoctorsLoading ? (
                  <div className="flex justify-center py-8">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" />
                  </div>
                ) : !secretarySelectedDoctorId ? (
                  <p className="text-sm" style={{ color: "#555" }}>{chatT.selectDoctorFirst || "Selecciona un doctor."}</p>
                ) : secretaryPatientsLoading ? (
                  <div className="flex justify-center py-8">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" />
                  </div>
                ) : secretaryPatients.length === 0 ? (
                  <p className="text-sm" style={{ color: "#555" }}>{chatT.noPatientsForDoctor || "Este doctor no tiene pacientes vinculados."}</p>
                ) : (
                  <ul className="max-h-64 overflow-y-auto divide-y divide-gray-100">
                    {secretaryPatients.map((p) => (
                      <li key={p._id}>
                        <button
                          type="button"
                          onClick={() => handleCreateChat(p, secretarySelectedDoctorId)}
                          className="flex w-full items-center gap-3 p-3 text-left hover:bg-gray-50 rounded-xl"
                        >
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-200">
                            <AuthedAvatar
                              src={getProfileImageUrlFromUser(p)}
                              alt=""
                              className="h-full w-full object-cover"
                              fallback={
                                <span className="flex h-full w-full items-center justify-center text-sm" style={{ color: "#555" }}>
                                  {getInitials(p.fullName || p.name)}
                                </span>
                              }
                            />
                          </div>
                          <div>
                            <div className="font-medium" style={{ color: "#1C1C1E" }}>{p.fullName || p.name || "—"}</div>
                            <div className="text-xs" style={{ color: "#555" }}>{p.email}</div>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <>
                {patientsLoading ? (
                  <div className="flex justify-center py-8">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" />
                  </div>
                ) : patientOptions.length === 0 ? (
                  <p className="text-sm" style={{ color: "#555" }}>
                    {chatT.allPatientsHaveChat || "Todos tus pacientes vinculados ya tienen una conversación contigo, o no hay pacientes."}
                  </p>
                ) : (
                  <ul className="max-h-64 overflow-y-auto divide-y divide-gray-100">
                    {patientOptions.map((p) => (
                      <li key={p._id}>
                        <button
                          type="button"
                          onClick={() => handleCreateChat(p)}
                          className="flex w-full items-center gap-3 p-3 text-left hover:bg-gray-50 rounded-xl"
                        >
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-200">
                            <AuthedAvatar
                              src={getProfileImageUrlFromUser(p)}
                              alt=""
                              className="h-full w-full object-cover"
                              fallback={
                                <span className="flex h-full w-full items-center justify-center text-sm" style={{ color: "#555" }}>
                                  {getInitials(p.fullName || p.name)}
                                </span>
                              }
                            />
                          </div>
                          <div>
                            <div className="font-medium" style={{ color: "#1C1C1E" }}>{p.fullName || p.name || "—"}</div>
                            <div className="text-xs" style={{ color: "#555" }}>{p.email}</div>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setCreateChatOpen(false);
                  setSecretarySelectedDoctorId("");
                  setSecretaryPatients([]);
                }}
                className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium hover:bg-gray-50"
                style={{ color: "#1C1C1E" }}
              >
                {c.close || "Cerrar"}
              </button>
            </div>
          </div>
        </div>
      )}
      <Toast toast={toast} onClose={hideToast} />
      <ConfirmDialog
        open={!!confirmDialog}
        onClose={confirmDialog?.onClose || (() => setConfirmDialog(null))}
        onConfirm={confirmDialog?.onConfirm || (() => {})}
        message={confirmDialog?.message || ""}
        confirmText={confirmDialog?.confirmText || "Confirmar"}
        cancelText={confirmDialog?.cancelText || "Cancelar"}
        confirmColor={confirmDialog?.confirmColor || "#DC2626"}
      />
    </div>
  );
}
