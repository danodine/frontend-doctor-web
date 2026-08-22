// src/contexts/ActiveVideoCallContext.jsx
// Keeps the active video call state at layout level so the call does not unmount when switching routes.

import React, { createContext, useContext, useState, useRef, useCallback } from "react";

const ActiveVideoCallContext = createContext(null);

export function ActiveVideoCallProvider({ children }) {
  const [activeRoomId, setActiveRoomIdState] = useState(null);
  const leaveCallRef = useRef(null);

  const setActiveRoomId = useCallback((roomId) => {
    setActiveRoomIdState(roomId);
    if (!roomId) leaveCallRef.current = null;
  }, []);

  const registerLeaveCall = useCallback((leaveCallFn) => {
    leaveCallRef.current = leaveCallFn;
  }, []);

  const leaveAndClose = useCallback(async () => {
    if (leaveCallRef.current) {
      try {
        await leaveCallRef.current();
      } catch (_) {}
    }
    setActiveRoomIdState(null);
    leaveCallRef.current = null;
  }, []);

  const value = {
    activeRoomId,
    setActiveRoomId,
    registerLeaveCall,
    leaveAndClose,
  };

  return (
    <ActiveVideoCallContext.Provider value={value}>
      {children}
    </ActiveVideoCallContext.Provider>
  );
}

export function useActiveVideoCall() {
  const ctx = useContext(ActiveVideoCallContext);
  if (!ctx) {
    throw new Error("useActiveVideoCall must be used within ActiveVideoCallProvider");
  }
  return ctx;
}

export function useActiveVideoCallOptional() {
  return useContext(ActiveVideoCallContext);
}
