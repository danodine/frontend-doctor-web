// src/services/videoCall/dailyService.js
// Wrapper for Daily.co client SDK

// Daily.co SDK - default export is Daily, but we'll use it as DailyIframe
// According to docs: import DailyIframe from '@daily-co/daily-js'
import DailyIframe from "@daily-co/daily-js";

/**
 * Create a Daily.co iframe instance
 * @param {HTMLElement} container - Container element for the iframe
 * @param {Object} options - Daily.co iframe options
 * @returns {Object} Daily.co iframe instance
 */
export const createDailyFrame = async (container, options = {}) => {
  const defaultOptions = {
    showLeaveButton: true,
    iframeStyle: {
      width: "100%",
      height: "100%",
      border: "none",
      borderRadius: "0px", // Remove border radius for full coverage
      position: "absolute",
      top: 0,
      left: 0,
    },
    ...options,
  };

  // Daily.co only allows ONE call instance at a time; calling createFrame() while
  // a previous one is still alive throws "Duplicate DailyIframe instances are not
  // allowed". That happens on retry, re-opening the call overlay, or a teardown
  // that didn't complete. Destroy any lingering instance first (awaiting the
  // async teardown) so the doctor can always (re)join instead of erroring.
  try {
    const existing =
      typeof DailyIframe.getCallInstance === "function"
        ? DailyIframe.getCallInstance()
        : null;
    if (existing && typeof existing.destroy === "function") {
      await existing.destroy();
    }
  } catch {
    // Ignore — best-effort cleanup; createFrame below is what matters.
  }

  // DailyIframe.createFrame() creates a Daily.co iframe instance
  try {
    return DailyIframe.createFrame(container, defaultOptions);
  } catch (err) {
    // Last-resort recovery: if a duplicate instance still exists, tear it down
    // and try once more so the call can start.
    if (String(err?.message || "").includes("Duplicate")) {
      try {
        const ex = DailyIframe.getCallInstance?.();
        if (ex) await ex.destroy();
      } catch {
        // ignore
      }
      return DailyIframe.createFrame(container, defaultOptions);
    }
    throw err;
  }
};

/**
 * Join a Daily.co room
 * @param {Object} dailyInstance - Daily.co iframe instance
 * @param {string} roomUrl - The room URL
 * @param {string} token - The authentication token
 * @param {Object} options - Additional join options
 * @returns {Promise<void>}
 */
export const joinDailyRoom = async (dailyInstance, roomUrl, token, options = {}) => {
  try {
    if (!dailyInstance) {
      throw new Error("Daily.co instance not available");
    }
    if (!roomUrl) {
      throw new Error("Room URL is required");
    }
    if (!token) {
      throw new Error("Token is required");
    }

    // Validate token format (should be a JWT with 3 parts)
    const tokenParts = token.split('.');
    if (tokenParts.length !== 3) {
      console.warn("Warning: Token format may be invalid (expected JWT with 3 parts, got", tokenParts.length, ")");
    }

    // Start the join process - don't wait for it to resolve
    // Daily.co's join() promise may not always resolve, so we rely on the "joined-meeting" event
    // to know when we're actually connected. The join() call initiates the connection.
    const joinPromise = dailyInstance.join({
      url: roomUrl,
      token: token,
      ...options,
    });

    // Handle the promise in the background - don't block
    joinPromise
      .then(() => {
      })
      .catch((err) => {
        // Only log real errors (not timeouts)
        if (!err?.message?.includes('timeout') && !err?.message?.includes('Join timeout')) {
          console.warn("Daily.co join() error:", err?.message || err);
          throw err; // Re-throw real errors
        }
        // Timeout is expected - events will handle connection status
      });

    // Return immediately - don't await
    // The "joined-meeting" event will update the connection status
    return Promise.resolve();
  } catch (error) {
    // Only log unexpected errors (not rate limiting or network issues)
    if (error?.response?.status !== 429 && error?.code !== 'NETWORK_ERROR') {
      console.warn("Error joining Daily.co room:", error?.message || error);
    }
    throw new Error(error?.message || "Error al unirse a la video llamada");
  }
};

/**
 * Leave a Daily.co room
 * @param {Object} dailyInstance - Daily.co iframe instance
 * @returns {Promise<void>}
 */
export const leaveDailyRoom = async (dailyInstance) => {
  try {
    // Check if instance exists and is still valid (not destroyed)
    if (dailyInstance && typeof dailyInstance.leave === 'function') {
      await dailyInstance.leave();
    }
  } catch (error) {
    // Silently handle errors when leaving - iframe might already be destroyed
    // This is expected behavior when component unmounts quickly
    if (error?.message?.includes('postMessage') || error?.message?.includes('null')) {
      // Expected error when iframe is already destroyed - don't log
      return;
    }
    // Only log unexpected errors
    console.warn("Error leaving Daily.co room:", error?.message || error);
  }
};

/**
 * Destroy a Daily.co iframe instance
 * @param {Object} dailyInstance - Daily.co iframe instance
 * @returns {void}
 */
export const destroyDailyFrame = (dailyInstance) => {
  try {
    // Check if instance exists and is still valid (not already destroyed)
    if (dailyInstance && typeof dailyInstance.destroy === 'function') {
      dailyInstance.destroy();
    }
  } catch (error) {
    // Silently handle errors when destroying - instance might already be destroyed
    // This is expected behavior when component unmounts quickly
    if (error?.message?.includes('postMessage') || error?.message?.includes('null')) {
      // Expected error when iframe is already destroyed - don't log
      return;
    }
    // Only log unexpected errors
    console.warn("Error destroying Daily.co frame:", error?.message || error);
  }
};

/**
 * Set up Daily.co event listeners
 * @param {Object} dailyInstance - Daily.co iframe instance
 * @param {Object} callbacks - Event callbacks
 * @returns {Function} Cleanup function to remove listeners
 */
export const setupDailyEventListeners = (dailyInstance, callbacks = {}) => {
  if (!dailyInstance) return () => {};

  const {
    onLeftMeeting,
    onError,
    onParticipantJoined,
    onParticipantLeft,
    onParticipantUpdated,
    onNetworkQualityChange,
    onJoinedMeeting,
  } = callbacks;

  // Joined meeting event (fires when successfully joined)
  if (onJoinedMeeting) {
    dailyInstance.on("joined-meeting", onJoinedMeeting);
  }

  // Left meeting event
  if (onLeftMeeting) {
    dailyInstance.on("left-meeting", onLeftMeeting);
  }

  // Error event
  if (onError) {
    dailyInstance.on("error", onError);
  }

  // Participant events
  if (onParticipantJoined) {
    dailyInstance.on("participant-joined", onParticipantJoined);
  }

  if (onParticipantLeft) {
    dailyInstance.on("participant-left", onParticipantLeft);
  }

  if (onParticipantUpdated) {
    dailyInstance.on("participant-updated", onParticipantUpdated);
  }

  // Network quality event
  if (onNetworkQualityChange) {
    dailyInstance.on("network-quality-change", onNetworkQualityChange);
  }

  // Return cleanup function
  return () => {
    if (dailyInstance) {
      // Only remove listeners that were actually set (not undefined)
      if (onJoinedMeeting) {
        dailyInstance.off("joined-meeting", onJoinedMeeting);
      }
      if (onLeftMeeting) {
        dailyInstance.off("left-meeting", onLeftMeeting);
      }
      if (onError) {
        dailyInstance.off("error", onError);
      }
      if (onParticipantJoined) {
        dailyInstance.off("participant-joined", onParticipantJoined);
      }
      if (onParticipantLeft) {
        dailyInstance.off("participant-left", onParticipantLeft);
      }
      if (onParticipantUpdated) {
        dailyInstance.off("participant-updated", onParticipantUpdated);
      }
      if (onNetworkQualityChange) {
        dailyInstance.off("network-quality-change", onNetworkQualityChange);
      }
    }
  };
};
