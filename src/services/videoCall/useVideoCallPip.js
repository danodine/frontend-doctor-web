// src/services/videoCall/useVideoCallPip.js
// Picture-in-Picture for video call using Document Picture-in-Picture API.
// When the user switches tabs, the call moves to a floating PiP window so they can browse the app.

import { useState, useCallback, useEffect, useRef } from "react";

const PIP_WIDTH = 420;
const PIP_HEIGHT = 320;

export const pipSupported = typeof window !== "undefined" && "documentPictureInPicture" in window;

/**
 * Hook to move the video call container to a Picture-in-Picture window when the user switches tabs.
 * @param {React.RefObject<HTMLElement>} videoWrapperRef - Ref to the div that wraps the Daily iframe (will be moved to PiP)
 * @param {boolean} isInCall - Whether the user is currently in a call
 * @param {Object} options - { autoOpenOnTabSwitch: boolean, width: number, height: number }
 * @returns {{ openPip: () => Promise<void>, closePip: () => void, isPipOpen: boolean, pipSupported: boolean }}
 */
export function useVideoCallPip(videoWrapperRef, isInCall, options = {}) {
  const {
    autoOpenOnTabSwitch = true,
    width = PIP_WIDTH,
    height = PIP_HEIGHT,
  } = options;

  const [isPipOpen, setIsPipOpen] = useState(false);
  const pipWindowRef = useRef(null);
  const placeholderRef = useRef(null);
  const originalParentRef = useRef(null);

  const closePip = useCallback(() => {
    const pipWindow = pipWindowRef.current;
    const wrapper = videoWrapperRef?.current;
    const parent = originalParentRef.current;
    const placeholder = placeholderRef.current;

    if (!wrapper || !parent) return;

    try {
      if (pipWindow && !pipWindow.closed && wrapper.parentNode === pipWindow.document.body) {
        pipWindow.document.body.removeChild(wrapper);
        pipWindow.close();
      }
      if (placeholder && placeholder.parentNode === parent) {
        parent.removeChild(placeholder);
      }
      if (wrapper.parentNode !== parent) {
        parent.appendChild(wrapper);
      }
    } catch (e) {
      // Ignore if already closed or moved
    }
    pipWindowRef.current = null;
    placeholderRef.current = null;
    originalParentRef.current = null;
    setIsPipOpen(false);
  }, [videoWrapperRef]);

  const openPip = useCallback(async () => {
    if (!pipSupported || !videoWrapperRef?.current) return;
    const wrapper = videoWrapperRef.current;
    const parent = wrapper.parentNode;
    if (!parent) return;

    try {
      const pipWindow = await window.documentPictureInPicture.requestWindow({ width, height });
      pipWindowRef.current = pipWindow;
      originalParentRef.current = parent;

      pipWindow.document.documentElement.style.margin = "0";
      pipWindow.document.documentElement.style.padding = "0";
      pipWindow.document.body.style.margin = "0";
      pipWindow.document.body.style.padding = "0";
      pipWindow.document.body.style.background = "#000";
      pipWindow.document.body.style.width = "100%";
      pipWindow.document.body.style.height = "100%";
      pipWindow.document.body.style.overflow = "hidden";

      parent.removeChild(wrapper);
      wrapper.style.width = "100%";
      wrapper.style.height = "100%";
      wrapper.style.minHeight = "0";
      pipWindow.document.body.appendChild(wrapper);

      const placeholder = document.createElement("div");
      placeholder.className = "flex items-center justify-center rounded-xl border-2 border-dashed bg-gray-100/80 p-6 text-center";
      placeholder.style.minHeight = "200px";
      placeholder.style.borderColor = "#E5E7EB";
      placeholder.style.color = "#555";
      placeholder.innerHTML = `
        <div>
          <p class="text-sm font-medium mb-1">Llamada en ventana flotante</p>
          <p class="text-xs">Puedes navegar por la app. La llamada sigue en la ventana PiP.</p>
        </div>
      `;
      parent.appendChild(placeholder);
      placeholderRef.current = placeholder;

      const onPipClose = () => {
        pipWindow.removeEventListener("pagehide", onPipClose);
        closePip();
      };
      pipWindow.addEventListener("pagehide", onPipClose);

      setIsPipOpen(true);
    } catch (err) {
      console.warn("Picture-in-Picture failed:", err?.message || err);
    }
  }, [videoWrapperRef, width, height, closePip]);

  // Auto-open PiP when user switches tab (tab hidden) and they're in a call
  useEffect(() => {
    if (!pipSupported || !autoOpenOnTabSwitch || !isInCall) return;

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden" && !pipWindowRef.current && videoWrapperRef?.current) {
        openPip();
      }
      if (document.visibilityState === "visible" && pipWindowRef.current) {
        closePip();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [pipSupported, autoOpenOnTabSwitch, isInCall, openPip, closePip, videoWrapperRef]);

  // When returning to tab, close PiP (handled above). When call ends, close PiP.
  useEffect(() => {
    if (!isInCall && isPipOpen) {
      closePip();
    }
  }, [isInCall, isPipOpen, closePip]);

  // Cleanup on unmount: move wrapper back and close PiP
  useEffect(() => {
    return () => {
      closePip();
    };
  }, [closePip]);

  return { openPip, closePip, isPipOpen, pipSupported };
}
