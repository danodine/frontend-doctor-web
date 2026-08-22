// src/components/CustomResourceCalendar.jsx
import React, { useCallback, useMemo, useState, useRef, useEffect } from "react";
import {
  format,
  startOfWeek,
  endOfWeek,
  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  addMinutes,
  addHours,
  addDays as addDaysFn,
  isSameDay,
  isToday,
  isSameMonth,
  eachHourOfInterval,
  eachMinuteOfInterval,
  isWithinInterval,
  parseISO,
} from "date-fns";
import { es, enUS } from "date-fns/locale";
import { parseUTC } from "../utils/dateUtils";
import { getAppointmentStatusStyle } from "../constants/config";

// M18: for family bookings the appointment is under the account holder but is
// FOR a guest (family member). Show the guest's name plus their relation, e.g.
// "Ana Pérez (hija)", so staff know who is actually attending.
const guestDisplayName = (gp) => {
  if (!gp?.fullName) return null;
  return gp.relationship ? `${gp.fullName} (${gp.relationship})` : gp.fullName;
};

const HOURS = Array.from({ length: 24 }, (_, i) => i); // 0:00 to 23:00 (24 hours)
const SLOT_HEIGHT = 60; // pixels per hour (base height for an un-crowded hour)
// W11: minimum readable height for one appointment when an hour is expanded to
// stack several overlapping appointments.
const MIN_EVENT_HEIGHT = 46;
const LONG_PRESS_MS = 500; // drag starts only after long press; short press opens appointment

// Calendar slot background colors (distinct for past, vacation, outside working hours)
const PAST_BG = "rgba(203, 213, 225, 0.4)"; // slate-300 — past days/slots
const VACATION_BG = "rgba(254, 202, 202, 0.5)"; // red-100 — vacation days
const OUTSIDE_WORKING_BG = "rgba(226, 232, 240, 0.45)"; // slate-200 — outside working hours

// Scheduled video call events (separate from appointments)
const SCHEDULED_VIDEO_CALL_BG = "rgba(34, 197, 94, 0.95)"; // green
const SCHEDULED_VIDEO_CALL_BORDER = "rgba(34, 197, 94, 1)";

// Standardized status colors come from the central platform config (S21/S22):
// 🔴 red = cancelled, 🟢 green = active/confirmed. Thin local alias so the
// existing call sites in this file keep the same name.
// S10: pass the whole appointment so a moved-but-confirmed one reads
// "Reprogramada" (rescheduled) rather than "Agendada".
const getStatusConfig = (appt) =>
  getAppointmentStatusStyle(appt?.status, { rescheduled: !!appt?.rescheduledAt });

// Returns the same background color used for an event card (for tooltip styling)
const getEventCardColor = (event, resource, clinicColorMap) => {
  const isVideoCall = event?.extendedProps?.isScheduledVideoCall;
  let color = isVideoCall ? SCHEDULED_VIDEO_CALL_BG : (resource?.extendedProps?.color || "#6366f1");
  if (!isVideoCall && resource?.extendedProps?.isCombined && event?.extendedProps?.actualResourceId) {
    const actualResId = event.extendedProps.actualResourceId;
    if (clinicColorMap[actualResId]) {
      color = clinicColorMap[actualResId];
    } else {
      const colors = [
        "#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
        "#06b6d4", "#ec4899", "#84cc16"
      ];
      const colorIdx = actualResId.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
      color = colors[colorIdx];
    }
  }
  if (!isVideoCall && !resource && event?.extendedProps?.actualResourceId != null) {
    const actualResId = event.extendedProps?.actualResourceId || event.resourceId;
    color = clinicColorMap[actualResId] || "#6366f1";
  }
  if (!isVideoCall && !resource && !event?.extendedProps?.actualResourceId) {
    const actualResId = event?.resourceId;
    color = (actualResId && clinicColorMap[actualResId]) ? clinicColorMap[actualResId] : "#6366f1";
  }
  const eventEnd = parseUTC(event.end);
  const isPast = eventEnd < new Date();
  return isPast ? "#9CA3AF" : color;
};

export default function CustomResourceCalendar({
  resources = [],
  events = [],
  onEventClick,
  onSlotClick,
  onEventDrop,
  onEventResize,
  onDropRejected, // (message: string) => void — called when drop is invalid (past, vacation, outside working hours)
  date = new Date(),
  onDateChange,
  view = "week", // 'day' | 'week' | 'month'
  clinicColorMap = {}, // Map of clinic/doctor IDs to their colors
  vacations = [], // Array of vacation periods
  workingHours = [], // Array of { weekday, startTime, endTime } for grey blocks
  locale = es, // date-fns locale for day/month names
}) {
  const [draggedEvent, setDraggedEvent] = useState(null);
  const [resizingEvent, setResizingEvent] = useState(null);
  const [resizeStartY, setResizeStartY] = useState(0);
  const [dragOffset, setDragOffset] = useState(0); // Current drag offset in pixels (Y)
  const [dragOffsetX, setDragOffsetX] = useState(0); // Horizontal drag offset for cross-day move
  const [resizeOffset, setResizeOffset] = useState(0); // Current resize offset in pixels
  const hasMovedRef = useRef(false); // Track if user actually dragged/resized (use ref for synchronous access)
  const longPressTimerRef = useRef(null);
  const longPressFiredRef = useRef(false);
  const shortPressHandledRef = useRef(false); // avoid double fire of onEventClick when we handle short press in document listener
  const calendarRef = useRef(null);
  const scrollContainerRef = useRef(null); // Scrollable area for week/day view (center current time line)
  const [currentTime, setCurrentTime] = useState(new Date()); // Current time for timeline indicator
  const [hoveredEventInfo, setHoveredEventInfo] = useState(null); // { event, cardColor } for tooltip
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const hoverDelayRef = useRef(null);
  const TOOLTIP_OFFSET = 14;

  const weekStart = startOfWeek(date, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(date, { weekStartsOn: 1 });
  const monthStart = startOfMonth(date);
  const monthEnd = endOfMonth(date);
  const monthStartWeek = startOfWeek(monthStart, { weekStartsOn: 1 });
  const monthEndWeek = endOfWeek(monthEnd, { weekStartsOn: 1 });

  // Check if a date is within any vacation period
  const isVacationDay = useCallback((day) => {
    if (!vacations || vacations.length === 0) return false;
    const dayDate = startOfDay(day);
    return vacations.some((vacation) => {
      try {
        // Handle both ISO string and Date object formats
        const startDate = vacation.startDate instanceof Date 
          ? vacation.startDate 
          : parseISO(vacation.startDate);
        const endDate = vacation.endDate instanceof Date 
          ? vacation.endDate 
          : parseISO(vacation.endDate);
        
        const start = startOfDay(startDate);
        const end = endOfDay(endDate);
        const isWithin = isWithinInterval(dayDate, { start, end });
        if (isWithin) {
        }
        return isWithin;
      } catch (err) {
        console.error("Error checking vacation date:", err, vacation);
        return false;
      }
    });
  }, [vacations]);

  // Parse "HH:mm" or "HH:mm:ss" to minutes from midnight
  const timeToMinutes = useCallback((timeStr) => {
    if (!timeStr || typeof timeStr !== "string") return 0;
    const parts = timeStr.trim().split(":");
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    return h * 60 + m;
  }, []);

  // Check if (day, hour) slot falls within any working schedule for that weekday
  const isWorkingHour = useCallback((day, hour) => {
    if (!workingHours || workingHours.length === 0) return false;
    const weekday = day.getDay(); // 0=Sun, 1=Mon, ... 6=Sat
    const slotStartMinutes = hour * 60;
    const slotEndMinutes = (hour + 1) * 60;
    return workingHours.some((s) => {
      if (s.weekday !== weekday) return false;
      const startMins = timeToMinutes(s.startTime);
      const endMins = timeToMinutes(s.endTime);
      return slotStartMinutes < endMins && slotEndMinutes > startMins;
    });
  }, [workingHours, timeToMinutes]);

  // Check if day is in the past (before today)
  const isPastDay = useCallback((day) => {
    const dayStart = startOfDay(day);
    const todayStart = startOfDay(new Date());
    return dayStart < todayStart;
  }, []);

  // Check if (day, hour) slot is in the past (that hour has already passed)
  const isPastSlot = useCallback((day, hour) => {
    const slotEnd = new Date(day);
    slotEnd.setHours(hour + 1, 0, 0, 0);
    return slotEnd.getTime() <= Date.now();
  }, []);
  
  const days = useMemo(() => {
    if (view === "month") {
      // For month view, show all days from the first week to the last week of the month
      const daysArray = [];
      let currentDay = new Date(monthStartWeek);
      while (currentDay <= monthEndWeek) {
        daysArray.push(new Date(currentDay));
        currentDay = addDaysFn(currentDay, 1);
      }
      return daysArray;
    }
    // For week/day view, show days in the current week
    const daysArray = [];
    let currentDay = new Date(weekStart);
    while (currentDay <= weekEnd) {
      daysArray.push(new Date(currentDay));
      currentDay = addDaysFn(currentDay, 1);
    }
    return daysArray;
  }, [weekStart, weekEnd, monthStartWeek, monthEndWeek, view]);

  const displayDays = view === "day" ? [date] : days;

  // Group events by resource and day
  // When showing "ALL", events from different clinics/doctors will overlap
  const eventsByResource = useMemo(() => {
    const grouped = {};
    resources.forEach((resource) => {
      grouped[resource.id] = {};
      days.forEach((day) => {
        grouped[resource.id][format(day, "yyyy-MM-dd")] = [];
      });
    });

    events.forEach((event) => {
      const eventStart = parseUTC(event.start);
      const eventEnd = parseUTC(event.end);
      const resourceId = event.resourceId;
      const dayKey = format(eventStart, "yyyy-MM-dd");

      if (grouped[resourceId] && grouped[resourceId][dayKey]) {
        grouped[resourceId][dayKey].push({
          ...event,
          startTime: eventStart,
          endTime: eventEnd,
        });
      }
    });

    // Sort events by start time, then by actual resource ID for consistent ordering
    Object.keys(grouped).forEach((resourceId) => {
      Object.keys(grouped[resourceId]).forEach((dayKey) => {
        grouped[resourceId][dayKey].sort((a, b) => {
          const timeDiff = a.startTime - b.startTime;
          if (timeDiff !== 0) return timeDiff;
          // If same time, sort by actual resource ID for consistent overlap
          const aResId = a.extendedProps?.actualResourceId || a.resourceId;
          const bResId = b.extendedProps?.actualResourceId || b.resourceId;
          return aResId.localeCompare(bResId);
        });
      });
    });

    return grouped;
  }, [events, resources, days]);

  // W11: the shared per-hour height of the grid. An hour grows past the base
  // SLOT_HEIGHT when the busiest column has several appointments starting in
  // it, so they can stack (vertically expand) instead of overlapping. Shared
  // across the hour gutter AND every column so the whole grid stays aligned.
  const hourHeights = useMemo(() => {
    const heights = new Array(24).fill(SLOT_HEIGHT);
    const maxByHour = new Array(24).fill(0);
    Object.values(eventsByResource || {}).forEach((byDay) => {
      Object.values(byDay || {}).forEach((evs) => {
        const counts = new Array(24).fill(0);
        (evs || []).forEach((ev) => {
          const h = parseUTC(ev.start).getHours();
          if (h >= 0 && h < 24) counts[h] += 1;
        });
        for (let h = 0; h < 24; h += 1) {
          if (counts[h] > maxByHour[h]) maxByHour[h] = counts[h];
        }
      });
    });
    for (let h = 0; h < 24; h += 1) {
      if (maxByHour[h] > 1) {
        heights[h] = Math.max(SLOT_HEIGHT, maxByHour[h] * MIN_EVENT_HEIGHT);
      }
    }
    return heights;
  }, [eventsByResource]);

  // Cumulative y-offset of the top of each hour (hourTops[24] = full height).
  const hourTops = useMemo(() => {
    const tops = new Array(25).fill(0);
    for (let h = 1; h <= 24; h += 1) tops[h] = tops[h - 1] + hourHeights[h - 1];
    return tops;
  }, [hourHeights]);

  const minutesToY = useCallback(
    (mins) => {
      const clamped = Math.max(0, Math.min(24 * 60, mins));
      const h = Math.min(23, Math.floor(clamped / 60));
      const frac = (clamped - h * 60) / 60;
      return hourTops[h] + frac * hourHeights[h];
    },
    [hourTops, hourHeights],
  );

  const getEventPosition = (event, columnEvents = []) => {
    const start = parseUTC(event.start);
    const end = parseUTC(event.end);
    const startMinutes = start.getHours() * 60 + start.getMinutes();
    const endMinutes = end.getHours() * 60 + end.getMinutes();
    const h = start.getHours();
    // W11: appointments that share this start hour (in this column) stack
    // inside the hour's expanded height instead of overlapping.
    const sameHour = columnEvents.filter(
      (e) => parseUTC(e.start).getHours() === h,
    );
    if (sameHour.length > 1) {
      const idx = Math.max(
        0,
        sameHour.findIndex((e) => (e.id ?? e._id) === (event.id ?? event._id)),
      );
      const slice = hourHeights[h] / sameHour.length;
      return { top: hourTops[h] + idx * slice, height: Math.max(slice - 2, 24) };
    }
    const top = minutesToY(startMinutes);
    const height = Math.max(minutesToY(endMinutes) - top, 40);
    return { top, height };
  };

  const handlePointerDownForDrag = useCallback((e, event) => {
    e.preventDefault();
    hasMovedRef.current = false;
    longPressFiredRef.current = false;
    shortPressHandledRef.current = false;
    const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
    const clientY = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      longPressTimerRef.current = null;
      longPressFiredRef.current = true;
      setHoveredEventInfo(null);
      setDraggedEvent({ event, startX: clientX, startY: clientY });
      setDragOffset(0);
      setDragOffsetX(0);
    }, LONG_PRESS_MS);
    const onUp = () => {
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("touchend", onUp);
      document.removeEventListener("touchcancel", onUp);
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      if (!longPressFiredRef.current) {
        shortPressHandledRef.current = true;
        onEventClick?.(event);
      }
    };
    document.addEventListener("mouseup", onUp);
    document.addEventListener("touchend", onUp);
    document.addEventListener("touchcancel", onUp);
  }, [onEventClick]);

  const handleMouseDown = (e, event, type = "drag") => {
    e.preventDefault();
    hasMovedRef.current = false; // Reset movement flag
    if (type === "drag") {
      handlePointerDownForDrag(e, event);
      return;
    }
    if (type === "resize") {
      setHoveredEventInfo(null);
      setResizingEvent({ event, startY: e.clientY });
      setResizeStartY(e.clientY);
      setResizeOffset(0); // Reset offset
    }
  };

  const getClientXY = useCallback((e) => {
    const x = e.clientX ?? e.touches?.[0]?.clientX ?? e.changedTouches?.[0]?.clientX ?? 0;
    const y = e.clientY ?? e.touches?.[0]?.clientY ?? e.changedTouches?.[0]?.clientY ?? 0;
    return { clientX: x, clientY: y };
  }, []);

  const handleMouseMove = useCallback(
    (e) => {
      const { clientX, clientY } = getClientXY(e);
      if (draggedEvent) {
        if (e.touches) e.preventDefault?.();
        const deltaY = clientY - draggedEvent.startY;
        const deltaX = clientX - draggedEvent.startX;
        setDragOffset(deltaY);
        setDragOffsetX(deltaX);
        if (Math.abs(deltaY) > 5 || Math.abs(deltaX) > 5) {
          hasMovedRef.current = true;
        }
      } else if (resizingEvent) {
        const deltaY = clientY - resizeStartY;
        setResizeOffset(deltaY);
        if (Math.abs(deltaY) > 5) {
          hasMovedRef.current = true;
        }
      }
    },
    [draggedEvent, resizingEvent, resizeStartY, getClientXY]
  );

  const handleMouseUp = useCallback(
    (e) => {
      const { clientX, clientY } = getClientXY(e);
      if (draggedEvent && onEventDrop) {
        const origStart = parseUTC(draggedEvent.event.start);
        const origEnd = parseUTC(draggedEvent.event.end);
        const durationMs = origEnd - origStart;
        const container = scrollContainerRef.current;
        let newStart;
        let newEnd;
        if (view === "week" && container && displayDays.length > 0) {
          const rect = container.getBoundingClientRect();
          const relX = clientX - rect.left;
          const relY = clientY - rect.top + container.scrollTop;
          const timeColWidth = 96;
          if (relX < timeColWidth) {
            newStart = addMinutes(origStart, Math.round((clientY - draggedEvent.startY) / (SLOT_HEIGHT / 60)));
            newEnd = addMinutes(newStart, durationMs / 60000);
          } else {
            const totalResourceWidth = rect.width - timeColWidth;
            const resourceWidth = totalResourceWidth / resources.length;
            const resourceIndex = Math.max(0, Math.min(Math.floor((relX - timeColWidth) / resourceWidth), resources.length - 1));
            const localX = (relX - timeColWidth) - resourceIndex * resourceWidth;
            const dayColumnWidth = resourceWidth / displayDays.length;
            const dayIndex = Math.max(0, Math.min(Math.floor(localX / dayColumnWidth), displayDays.length - 1));
            const hourFloat = relY / SLOT_HEIGHT;
            const hourIndex = Math.max(0, Math.min(Math.floor(hourFloat), 23));
            const dropDay = displayDays[dayIndex];
            newStart = new Date(dropDay);
            newStart.setHours(hourIndex, origStart.getMinutes(), 0, 0);
            newEnd = addMinutes(newStart, durationMs / 60000);
          }
        } else {
          const deltaY = clientY - draggedEvent.startY;
          const deltaMinutes = Math.round(deltaY / (SLOT_HEIGHT / 60));
          newStart = addMinutes(origStart, deltaMinutes);
          newEnd = addMinutes(newStart, durationMs / 60000);
        }
        const now = new Date();
        const dropDay = new Date(newStart.getFullYear(), newStart.getMonth(), newStart.getDate());
        const outsideWorkingHours = workingHours?.length > 0 && !isWorkingHour(dropDay, newStart.getHours());
        if (newStart < now) {
          onDropRejected?.("No se puede mover la cita a una fecha u hora pasada.");
        } else if (isVacationDay(dropDay)) {
          onDropRejected?.("No se puede mover la cita a un día de vacaciones.");
        } else if (outsideWorkingHours) {
          onDropRejected?.("No se puede mover la cita fuera del horario de trabajo.");
        } else {
          onEventDrop({
            event: draggedEvent.event,
            start: newStart,
            end: newEnd,
          });
        }
      } else if (resizingEvent && onEventResize) {
        const deltaY = clientY - resizeStartY;
        const deltaMinutes = Math.round(deltaY / (SLOT_HEIGHT / 60));
        const newEnd = addMinutes(
          parseUTC(resizingEvent.event.end),
          deltaMinutes
        );

        onEventResize({
          event: resizingEvent.event,
          start: parseUTC(resizingEvent.event.start),
          end: newEnd,
        });
      }
      setDraggedEvent(null);
      setResizingEvent(null);
      setDragOffset(0);
      setDragOffsetX(0);
      setResizeOffset(0);
    },
    [draggedEvent, resizingEvent, resizeStartY, onEventDrop, onEventResize, onDropRejected, view, displayDays, resources.length, isVacationDay, isWorkingHour, workingHours, getClientXY]
  );

  useEffect(() => {
    if (draggedEvent || resizingEvent) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.addEventListener("touchmove", handleMouseMove, { passive: false });
      document.addEventListener("touchend", handleMouseUp);
      document.addEventListener("touchcancel", handleMouseUp);
      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
        document.removeEventListener("touchmove", handleMouseMove);
        document.removeEventListener("touchend", handleMouseUp);
        document.removeEventListener("touchcancel", handleMouseUp);
      };
    }
  }, [draggedEvent, resizingEvent, handleMouseMove, handleMouseUp]);

  const HOVER_DELAY_MS = 200;
  const handleEventMouseEnter = useCallback((e, event, cardColor) => {
    if (hoverDelayRef.current) clearTimeout(hoverDelayRef.current);
    setTooltipPosition({ x: e.clientX + TOOLTIP_OFFSET, y: e.clientY + TOOLTIP_OFFSET });
    hoverDelayRef.current = setTimeout(() => {
      hoverDelayRef.current = null;
      setHoveredEventInfo({ event, cardColor });
    }, HOVER_DELAY_MS);
  }, []);
  const handleEventMouseLeave = useCallback(() => {
    if (hoverDelayRef.current) {
      clearTimeout(hoverDelayRef.current);
      hoverDelayRef.current = null;
    }
    setHoveredEventInfo(null);
  }, []);
  const handleEventMouseMove = useCallback((e) => {
    if (hoveredEventInfo) {
      setTooltipPosition({ x: e.clientX + TOOLTIP_OFFSET, y: e.clientY + TOOLTIP_OFFSET });
    }
  }, [hoveredEventInfo]);

  // Update current time every minute for timeline indicator
  useEffect(() => {
    const updateTime = () => {
      setCurrentTime(new Date());
    };
    
    // Update immediately
    updateTime();
    
    // Update every minute
    const interval = setInterval(updateTime, 60000);
    
    return () => clearInterval(interval);
  }, []);

  // Center the scroll so the current time (red line) is visible when viewing today in day/week view
  useEffect(() => {
    if (view !== "day" && view !== "week") return;
    if (!isToday(date)) return;
    const id = setTimeout(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const pos = getTimelinePosition();
      const center = el.clientHeight / 2;
      const targetScroll = pos.top - center + SLOT_HEIGHT / 2;
      el.scrollTop = Math.max(0, Math.min(targetScroll, el.scrollHeight - el.clientHeight));
    }, 50);
    return () => clearTimeout(id);
  }, [view, date]);

  // Calculate timeline position (full 24 hours)
  const getTimelinePosition = useCallback(() => {
    const now = currentTime;
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const totalMinutes = hours * 60 + minutes;
    const top = minutesToY(totalMinutes);
    return { top, hours, minutes };
  }, [currentTime, minutesToY]);

  const handleSlotClick = (resourceId, day, hour, minute = 0) => {
    if (onSlotClick) {
      const slotDate = new Date(day);
      slotDate.setHours(hour, minute, 0, 0);
      onSlotClick({
        resourceId,
        start: slotDate,
        end: addMinutes(slotDate, 30),
      });
    }
  };

  // Month view: show a grid calendar
  if (view === "month") {
    const weekRows = [];
    for (let i = 0; i < days.length; i += 7) {
      weekRows.push(days.slice(i, i + 7));
    }

    return (
      <div
        ref={calendarRef}
        className="flex flex-col h-full bg-white overflow-hidden"
      >
        {/* Header with day names */}
        <div className="flex border-b flex-shrink-0" style={{ borderColor: "rgba(0,0,0,0.1)" }}>
          <div className="w-32 flex-shrink-0 p-3 font-semibold text-sm" style={{ color: "#1C1C1E" }}>
            {resources.length > 0 ? resources[0].title : ""}
          </div>
          <div className="flex-1 flex">
            {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((dayName) => (
              <div
                key={dayName}
                className="flex-1 p-2 text-center text-xs font-semibold border-r last:border-r-0"
                style={{
                  borderColor: "rgba(0,0,0,0.05)",
                  color: "#1C1C1E",
                }}
              >
                {dayName}
              </div>
            ))}
          </div>
        </div>

        {/* Month grid */}
        <div className="flex-1 overflow-y-auto">
          {weekRows.map((week, weekIdx) => (
            <div key={weekIdx} className="flex border-b" style={{ borderColor: "rgba(0,0,0,0.05)" }}>
              <div className="w-32 flex-shrink-0 p-2 text-xs text-center" style={{ color: "#555" }}>
                Sem {format(week[0], "w", { locale })}
              </div>
              <div className="flex-1 flex">
                {week.map((day) => {
                  // Get all events for this day across all resources
                  const dayEvents = events.filter((event) => {
                    const eventDate = parseUTC(event.start);
                    return isSameDay(eventDate, day);
                  });
                  const isCurrentMonth = isSameMonth(day, date);
                  const isTodayDate = isToday(day);
                  const isVacation = isVacationDay(day);
                  const pastDay = isPastDay(day);

                  return (
                    <div
                      key={format(day, "yyyy-MM-dd")}
                      className="flex-1 border-r last:border-r-0 p-2 min-h-[100px] cursor-pointer hover:bg-gray-50 transition-colors relative"
                      style={{
                        borderColor: "rgba(0,0,0,0.05)",
                        backgroundColor: pastDay
                          ? PAST_BG
                          : isVacation
                          ? VACATION_BG
                          : isTodayDate
                          ? "rgba(112, 193, 227, 0.15)"
                          : "transparent",
                        opacity: isCurrentMonth ? 1 : 0.4,
                      }}
                      onClick={() => {
                        if (onSlotClick) {
                          onSlotClick({
                            resourceId: resources[0]?.id || "default",
                            start: startOfDay(day),
                            end: endOfDay(day),
                          });
                        }
                      }}
                    >
                      <div
                        className="text-xs font-semibold mb-1"
                        style={{
                          color: isTodayDate ? "#70C1E3" : "#1C1C1E",
                        }}
                      >
                        {format(day, "d")}
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((event) => {
                          const isVideoCall = event.extendedProps?.isScheduledVideoCall;
                          const actualResId = event.extendedProps?.actualResourceId || event.resourceId;
                          const color = isVideoCall ? SCHEDULED_VIDEO_CALL_BG : (clinicColorMap[actualResId] || "#6366f1");
                          const eventEnd = parseUTC(event.end);
                          const isPast = eventEnd < new Date();
                          const pastBackgroundColor = isPast ? "#9CA3AF" : color;
                          const pastOpacity = isPast ? 0.5 : 1;
                          return (
                            <div
                              key={event.id}
                              className="text-xs px-1 py-0.5 rounded truncate cursor-pointer"
                              style={{
                                backgroundColor: pastBackgroundColor,
                                opacity: pastOpacity,
                                color: "#ffffff",
                              }}
                              onMouseEnter={(e) => handleEventMouseEnter(e, event, pastBackgroundColor)}
                              onMouseLeave={handleEventMouseLeave}
                              onMouseMove={handleEventMouseMove}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!hasMovedRef.current) onEventClick?.(event);
                              }}
                            >
                              {isVideoCall ? (
                                <>
                                  <div className="font-semibold">
                                    {format(parseUTC(event.start), "HH:mm")} Video call
                                  </div>
                                  {(event._participantName || guestDisplayName(event.extendedProps?.resource?.guestPatient)) && (
                                    <div className="text-[10px] opacity-90 truncate">
                                      {event._participantName || guestDisplayName(event.extendedProps?.resource?.guestPatient)}
                                    </div>
                                  )}
                                </>
                              ) : (
                                (() => {
                                  const appt = event.extendedProps?.resource;
                                  const appointmentTypeName = appt?.appointmentType?.name;
                                  const patientName = appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.patientName;
                                  const statusConfig = getStatusConfig(appt);
                                  const displayTitle = appointmentTypeName || event.title;
                                  return (
                                    <>
                                      <div className="font-semibold">
                                        {format(parseUTC(event.start), "HH:mm")} {displayTitle}
                                      </div>
                                      {patientName && patientName !== displayTitle && (
                                        <div className="text-xs opacity-90 truncate">{patientName}</div>
                                      )}
                                      <div className="flex items-center gap-1.5 mt-0.5">
                                        <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: statusConfig.color }} />
                                        <span className="text-[10px] opacity-90 truncate" style={{ color: statusConfig.color }}>{statusConfig.label}</span>
                                      </div>
                                    </>
                                  );
                                })()
                              )}
                            </div>
                          );
                        })}
                        {dayEvents.length > 3 && (
                          <div className="text-xs" style={{ color: "#555" }}>
                            +{dayEvents.length - 3} más
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      {hoveredEventInfo && (() => {
        const event = hoveredEventInfo.event;
        const cardColor = hoveredEventInfo.cardColor;
        const isVideoCall = event?.extendedProps?.isScheduledVideoCall;
        const appt = event?.extendedProps?.resource;
        return (
          <div
            role="tooltip"
            className="rounded-lg shadow-md px-3 py-2 text-xs min-w-[180px] border border-white/20"
            style={{
              position: "fixed",
              left: tooltipPosition.x,
              top: tooltipPosition.y,
              backgroundColor: cardColor,
              color: "#ffffff",
              zIndex: 9999,
              pointerEvents: "none",
            }}
          >
            {isVideoCall ? (
              <>
                <div className="font-semibold">Video call</div>
                {(appt?.patient?.firstName && appt?.patient?.lastName
                  ? `${appt.patient.firstName} ${appt.patient.lastName}`.trim()
                  : appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.guestPatient?.name || event._participantName) && (
                  <div className="opacity-90 truncate mt-0.5">
                    {appt?.patient?.firstName && appt?.patient?.lastName
                      ? `${appt.patient.firstName} ${appt.patient.lastName}`.trim()
                      : appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.guestPatient?.name || event._participantName}
                  </div>
                )}
                <div className="opacity-90 mt-0.5">
                  {format(parseUTC(event.start), "HH:mm")} - {format(parseUTC(event.end), "HH:mm")}
                </div>
                <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-white/20">
                  <span className="text-[10px] opacity-90">
                    {appt?.status === "scheduled" ? "Programada" : appt?.status || "Programada"}
                  </span>
                </div>
              </>
            ) : (
              (() => {
                const appointmentTypeName = appt?.appointmentType?.name;
                const patientName = appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.patientName;
                const statusConfig = getStatusConfig(appt);
                const displayTitle = appointmentTypeName || event.title;
                return (
                  <>
                    <div className="font-semibold truncate">{displayTitle}</div>
                    {patientName && patientName !== displayTitle && (
                      <div className="opacity-90 truncate mt-0.5">{patientName}</div>
                    )}
                    <div className="opacity-90 mt-0.5">
                      {format(parseUTC(event.start), "HH:mm")} - {format(parseUTC(event.end), "HH:mm")}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-white/20">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: statusConfig.color }} />
                      <span className="text-[10px] opacity-90 truncate" style={{ color: statusConfig.color }}>{statusConfig.label}</span>
                    </div>
                  </>
                );
              })()
            )}
          </div>
        );
      })()}
    </div>
  );
  }

  return (
    <div
      ref={calendarRef}
      className="flex flex-col h-full bg-white overflow-hidden"
    >
      {/* Header with resource names and days */}
      <div className="flex border-b flex-shrink-0" style={{ borderColor: "rgba(0,0,0,0.1)" }}>
        <div className="w-24 flex-shrink-0 p-3 font-semibold text-sm" style={{ color: "#1C1C1E" }}>
          Hora
        </div>
        {resources.map((resource) => (
          <div
            key={resource.id}
            className="flex-1 border-l"
            style={{ borderColor: "rgba(0,0,0,0.1)" }}
          >
            {view === "week" && (
              <div className="flex border-b" style={{ borderColor: "rgba(0,0,0,0.05)" }}>
                {displayDays.map((day) => (
                  <div
                    key={format(day, "yyyy-MM-dd")}
                    className="flex-1 p-2 text-center text-xs border-r last:border-r-0"
                    style={{
                      borderColor: "rgba(0,0,0,0.05)",
                      color: "#555",
                      fontWeight: isToday(day) ? 600 : 400,
                    }}
                  >
                    <div>{format(day, "EEE", { locale })}</div>
                    <div>{format(day, "d")}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Calendar Grid - ref for scroll-to-current-time */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
        <div className="flex relative">
          {/* Time column */}
          <div className="w-24 flex-shrink-0">
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="border-b flex items-start justify-end pr-2 pt-1"
                style={{
                  height: `${hourHeights[hour]}px`,
                  borderColor: "rgba(0,0,0,0.05)",
                  color: "#555",
                  fontSize: "12px",
                }}
              >
                {String(hour).padStart(2, "0")}:00
              </div>
            ))}
          </div>

          {/* Resource columns */}
          {resources.map((resource) => (
            <div
              key={resource.id}
              className="flex-1 border-l relative"
              style={{ borderColor: "rgba(0,0,0,0.05)" }}
            >
              {/* For week view, create sub-columns for each day */}
              {view === "week" ? (
                displayDays.map((day, dayIdx) => {
                  const isVacation = isVacationDay(day);
                  const isTodayDate = isToday(day);
                  const timelinePos = isTodayDate ? getTimelinePosition() : null;
                  
                  return (
                    <div
                      key={format(day, "yyyy-MM-dd")}
                      className="absolute top-0 bottom-0 border-r last:border-r-0"
                      style={{
                        left: `${(dayIdx / displayDays.length) * 100}%`,
                        width: `${100 / displayDays.length}%`,
                        borderColor: "rgba(0,0,0,0.05)",
                      }}
                    >
                      {/* Time slots - distinct colors for past, vacation, outside working hours */}
                      {HOURS.map((hour) => {
                        const isWorking = isWorkingHour(day, hour);
                        const pastDay = isPastDay(day);
                        const pastSlot = isPastSlot(day, hour);
                        const slotBg =
                          pastDay || pastSlot
                            ? PAST_BG
                            : isVacation
                            ? VACATION_BG
                            : !isWorking
                            ? OUTSIDE_WORKING_BG
                            : "transparent";
                        return (
                          <div
                            key={hour}
                            className="border-b cursor-pointer hover:bg-gray-50 transition-colors"
                            style={{
                              height: `${hourHeights[hour]}px`,
                              borderColor: "rgba(0,0,0,0.05)",
                              backgroundColor: slotBg,
                            }}
                            onClick={() => handleSlotClick(resource.id, day, hour)}
                          />
                        );
                      })}

                      {/* Current time indicator - only show for today */}
                      {timelinePos && (
                        <div
                          className="absolute left-0 right-0 pointer-events-none z-30"
                          style={{
                            top: `${timelinePos.top}px`,
                          }}
                        >
                          {/* Red line */}
                          <div
                            className="absolute left-0 right-0 h-0.5"
                            style={{
                              backgroundColor: "#EF4444",
                              boxShadow: "0 0 4px rgba(239, 68, 68, 0.5)",
                            }}
                          />
                          {/* Circle indicator on the left */}
                          <div
                            className="absolute -left-2 top-1/2 transform -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white shadow-md"
                            style={{
                              backgroundColor: "#EF4444",
                              boxShadow: "0 2px 4px rgba(0, 0, 0, 0.2)",
                            }}
                          />
                        </div>
                      )}

                    {/* Events for this resource and day */}
                    {(eventsByResource[resource.id]?.[format(day, "yyyy-MM-dd")] || []).map(
                      (event, eventIdx) => {
                        const { top, height } = getEventPosition(
                          event,
                          eventsByResource[resource.id]?.[format(day, "yyyy-MM-dd")] || [],
                        );
                        const isVideoCall = event.extendedProps?.isScheduledVideoCall;
                        // Scheduled video calls: green background
                        let color = isVideoCall ? SCHEDULED_VIDEO_CALL_BG : (resource.extendedProps?.color || "#6366f1");
                        let opacity = 1;
                        let zIndex = 10;
                        
                        // If this is a combined view (ALL), get color from actual resource (unless video call)
                        if (!isVideoCall && resource.extendedProps?.isCombined && event.extendedProps?.actualResourceId) {
                          // Use color from the map if available, otherwise use hash-based color
                          const actualResId = event.extendedProps.actualResourceId;
                          if (clinicColorMap[actualResId]) {
                            color = clinicColorMap[actualResId];
                          } else {
                            // Fallback to hash-based color
                            const colors = [
                              "#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", 
                              "#06b6d4", "#ec4899", "#84cc16"
                            ];
                            const colorIdx = actualResId.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
                            color = colors[colorIdx];
                          }
                          // Make overlapping events semi-transparent
                          opacity = 0.75;
                          zIndex = 10 + eventIdx;
                        }

                        const isDragging = draggedEvent?.event?.id === event.id;
                        const isResizing = resizingEvent?.event?.id === event.id;
                        const isActive = isDragging || isResizing;
                        const isVideoCallEvent = event.extendedProps?.isScheduledVideoCall;
                        const eventEnd = parseUTC(event.end);
                        const isPast = eventEnd < new Date();
                        const currentHeight = isResizing ? Math.max(height + resizeOffset, 40) : Math.max(height, 40);
                        const dragTransform = isDragging ? `translate(${dragOffsetX}px, ${dragOffset}px) scale(1.05)` : (isActive ? 'scale(1.05)' : 'scale(1)');
                        const pastBackgroundColor = isPast ? "#9CA3AF" : color;
                        const pastOpacity = isPast ? 0.5 : (isActive ? 0.7 : opacity);
                        return (
                          <div
                            key={event.id}
                            className={`absolute left-1 right-1 rounded-lg shadow-md flex flex-col justify-center px-2 ${isVideoCallEvent ? "cursor-pointer" : "cursor-move"}`}
                            style={{
                              top: `${top}px`,
                              height: `${currentHeight}px`,
                              transform: dragTransform,
                              backgroundColor: pastBackgroundColor,
                              opacity: pastOpacity,
                              color: "#ffffff",
                              zIndex: isActive ? 1000 : zIndex,
                              boxShadow: isActive 
                                ? '0 10px 25px -5px rgba(0, 0, 0, 0.3), 0 8px 10px -6px rgba(0, 0, 0, 0.2)' 
                                : '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                              border: isActive ? '2px solid rgba(255, 255, 255, 0.8)' : 'none',
                              transition: isDragging ? 'none' : (isActive ? 'transform 0.2s ease-out, box-shadow 0.2s ease-out, border 0.2s ease-out, opacity 0.2s ease-out' : 'all 0.2s ease-out'),
                            }}
                            onMouseEnter={(e) => handleEventMouseEnter(e, event, pastBackgroundColor)}
                            onMouseLeave={handleEventMouseLeave}
                            onMouseMove={handleEventMouseMove}
                            onMouseDown={isVideoCallEvent ? undefined : (e) => handleMouseDown(e, event, "drag")}
                            onTouchStart={isVideoCallEvent ? undefined : (e) => handlePointerDownForDrag(e, event)}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (shortPressHandledRef.current) {
                                shortPressHandledRef.current = false;
                                return;
                              }
                              if (!hasMovedRef.current) onEventClick?.(event);
                            }}
                          >
                            {(() => {
                              const isVideoCall = event.extendedProps?.isScheduledVideoCall;
                              const appt = event.extendedProps?.resource;
                              if (isVideoCall) {
                                const participantName = appt?.patient?.firstName && appt?.patient?.lastName
                                  ? `${appt.patient.firstName} ${appt.patient.lastName}`.trim()
                                  : appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.guestPatient?.name || event._participantName;
                                return (
                                  <>
                                    <div className="text-xs font-semibold truncate">
                                      Video call
                                    </div>
                                    {participantName && (
                                      <div className="text-xs opacity-90 truncate">
                                        {participantName}
                                      </div>
                                    )}
                                    <div className="text-xs opacity-90">
                                      {format(parseUTC(event.start), "HH:mm")} - {format(parseUTC(event.end), "HH:mm")}
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-white/20">
                                      <span className="text-[10px] opacity-90 truncate">
                                        {appt?.status === "scheduled" ? "Programada" : appt?.status || "Programada"}
                                      </span>
                                    </div>
                                  </>
                                );
                              }
                              const appointmentTypeName = appt?.appointmentType?.name;
                              const patientName = appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.patientName;
                              const appointmentStatus = appt?.status;
                              const statusConfig = getStatusConfig(appointmentStatus);
                              const displayTitle = appointmentTypeName || event.title;
                              return (
                                <>
                                  <div className="text-xs font-semibold truncate">{displayTitle}</div>
                                  {patientName && patientName !== displayTitle && <div className="text-xs opacity-90 truncate">{patientName}</div>}
                                  <div className="text-xs opacity-90">{format(parseUTC(event.start), "HH:mm")} - {format(parseUTC(event.end), "HH:mm")}</div>
                                  <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-white/20">
                                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: statusConfig.color }} />
                                    <span className="text-[10px] opacity-90 truncate" style={{ color: statusConfig.color }}>{statusConfig.label}</span>
                                  </div>
                                </>
                              );
                            })()}
                            {!isVideoCallEvent && (
                              <div
                                className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize hover:bg-white/30 rounded-b-lg transition-all duration-150"
                                style={{ backgroundColor: isResizing ? 'rgba(255, 255, 255, 0.5)' : 'transparent' }}
                                onMouseDown={(e) => { e.stopPropagation(); handleMouseDown(e, event, "resize"); }}
                              />
                            )}
                          </div>
                        );
                      }
                    )}
                    </div>
                  );
                })
              ) : (
                // Day view - single column
                <>
                  {/* Time slots - distinct colors for past, vacation, outside working hours */}
                  {HOURS.map((hour) => {
                    const isVacation = isVacationDay(date);
                    const isWorking = isWorkingHour(date, hour);
                    const pastDay = isPastDay(date);
                    const pastSlot = isPastSlot(date, hour);
                    const slotBg =
                      pastDay || pastSlot
                        ? PAST_BG
                        : isVacation
                        ? VACATION_BG
                        : !isWorking
                        ? OUTSIDE_WORKING_BG
                        : "transparent";
                    return (
                      <div
                        key={hour}
                        className="border-b cursor-pointer hover:bg-gray-50 transition-colors"
                        style={{
                          height: `${hourHeights[hour]}px`,
                          borderColor: "rgba(0,0,0,0.05)",
                          backgroundColor: slotBg,
                        }}
                        onClick={() => handleSlotClick(resource.id, date, hour)}
                      />
                    );
                  })}

                  {/* Current time indicator - only show for today */}
                  {isToday(date) && (() => {
                    const timelinePos = getTimelinePosition();
                    return timelinePos ? (
                      <div
                        className="absolute left-0 right-0 pointer-events-none z-30"
                        style={{
                          top: `${timelinePos.top}px`,
                        }}
                      >
                        {/* Red line */}
                        <div
                          className="absolute left-0 right-0 h-0.5"
                          style={{
                            backgroundColor: "#EF4444",
                            boxShadow: "0 0 4px rgba(239, 68, 68, 0.5)",
                          }}
                        />
                        {/* Circle indicator on the left */}
                        <div
                          className="absolute -left-2 top-1/2 transform -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white shadow-md"
                          style={{
                            backgroundColor: "#EF4444",
                            boxShadow: "0 2px 4px rgba(0, 0, 0, 0.2)",
                          }}
                        />
                      </div>
                    ) : null;
                  })()}

                  {/* Events for this resource */}
                  {(eventsByResource[resource.id]?.[format(date, "yyyy-MM-dd")] || []).map(
                    (event, eventIdx) => {
                      const { top, height } = getEventPosition(
                        event,
                        eventsByResource[resource.id]?.[format(date, "yyyy-MM-dd")] || [],
                      );
                      const isVideoCallDay = event.extendedProps?.isScheduledVideoCall;
                      let color = isVideoCallDay ? SCHEDULED_VIDEO_CALL_BG : (resource.extendedProps?.color || "#6366f1");
                      let opacity = 1;
                      let zIndex = 10;
                      
                      if (!isVideoCallDay && resource.extendedProps?.isCombined && event.extendedProps?.actualResourceId) {
                        const actualResId = event.extendedProps.actualResourceId;
                        const colors = [
                          "#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", 
                          "#06b6d4", "#ec4899", "#84cc16"
                        ];
                        const colorIdx = actualResId.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
                        color = colors[colorIdx];
                        opacity = 0.75;
                        zIndex = 10 + eventIdx;
                      }

                      const eventEnd = parseUTC(event.end);
                      const isPast = eventEnd < new Date();
                      const isDragging = draggedEvent?.event?.id === event.id;
                      const isResizing = resizingEvent?.event?.id === event.id;
                      const isActive = isDragging || isResizing;
                      const isVideoCallEventDay = event.extendedProps?.isScheduledVideoCall;
                      const currentHeight = isResizing ? Math.max(height + resizeOffset, 40) : Math.max(height, 40);
                      const dragTransform = isDragging ? `translate(${dragOffsetX}px, ${dragOffset}px) scale(1.05)` : (isActive ? 'scale(1.05)' : 'scale(1)');
                      const pastBackgroundColor = isPast ? "#9CA3AF" : color;
                      const pastOpacity = isPast ? 0.5 : (isActive ? 0.7 : opacity);
                      return (
                        <div
                          key={event.id}
                          className={`absolute left-1 right-1 rounded-lg shadow-md flex flex-col justify-center px-2 ${isVideoCallEventDay ? "cursor-pointer" : "cursor-move"}`}
                          style={{
                            top: `${top}px`,
                            height: `${currentHeight}px`,
                            transform: dragTransform,
                            backgroundColor: pastBackgroundColor,
                            opacity: pastOpacity,
                            color: "#ffffff",
                            zIndex: isActive ? 1000 : zIndex,
                            boxShadow: isActive 
                              ? '0 10px 25px -5px rgba(0, 0, 0, 0.3), 0 8px 10px -6px rgba(0, 0, 0, 0.2)' 
                              : '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                            border: isActive ? '2px solid rgba(255, 255, 255, 0.8)' : 'none',
                            transition: isDragging ? 'none' : (isActive ? 'transform 0.2s ease-out, box-shadow 0.2s ease-out, border 0.2s ease-out, opacity 0.2s ease-out' : 'all 0.2s ease-out'),
                          }}
                          onMouseEnter={(e) => handleEventMouseEnter(e, event, pastBackgroundColor)}
                          onMouseLeave={handleEventMouseLeave}
                          onMouseMove={handleEventMouseMove}
                          onMouseDown={isVideoCallEventDay ? undefined : (e) => handleMouseDown(e, event, "drag")}
                          onTouchStart={isVideoCallEventDay ? undefined : (e) => handlePointerDownForDrag(e, event)}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (shortPressHandledRef.current) {
                              shortPressHandledRef.current = false;
                              return;
                            }
                            if (!hasMovedRef.current) onEventClick?.(event);
                          }}
                          >
                            {(() => {
                              const isVideoCall = event.extendedProps?.isScheduledVideoCall;
                              const appt = event.extendedProps?.resource;
                              if (isVideoCall) {
                                const participantName = appt?.patient?.firstName && appt?.patient?.lastName
                                  ? `${appt.patient.firstName} ${appt.patient.lastName}`.trim()
                                  : appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.guestPatient?.name || event._participantName;
                                return (
                                  <>
                                    <div className="text-xs font-semibold truncate">Video call</div>
                                    {participantName && <div className="text-xs opacity-90 truncate">{participantName}</div>}
                                    <div className="text-xs opacity-90">{format(parseUTC(event.start), "HH:mm")} - {format(parseUTC(event.end), "HH:mm")}</div>
                                    <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-white/20">
                                      <span className="text-[10px] opacity-90 truncate">{appt?.status === "scheduled" ? "Programada" : appt?.status || "Programada"}</span>
                                    </div>
                                  </>
                                );
                              }
                              const appointmentTypeName = appt?.appointmentType?.name;
                              const patientName = appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.patientName;
                              const appointmentStatus = appt?.status;
                              const statusConfig = getStatusConfig(appointmentStatus);
                              const displayTitle = appointmentTypeName || event.title;
                              return (
                                <>
                                  <div className="text-xs font-semibold truncate">{displayTitle}</div>
                                  {patientName && patientName !== displayTitle && <div className="text-xs opacity-90 truncate">{patientName}</div>}
                                  <div className="text-xs opacity-90">{format(parseUTC(event.start), "HH:mm")} - {format(parseUTC(event.end), "HH:mm")}</div>
                                  <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-white/20">
                                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: statusConfig.color }} />
                                    <span className="text-[10px] opacity-90 truncate" style={{ color: statusConfig.color }}>{statusConfig.label}</span>
                                  </div>
                                </>
                              );
                            })()}
                          {!isVideoCallEventDay && (
                            <div
                              className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize hover:bg-white/30 rounded-b-lg"
                              onMouseDown={(e) => { e.stopPropagation(); handleMouseDown(e, event, "resize"); }}
                            />
                          )}
                        </div>
                      );
                    }
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>
      {hoveredEventInfo && (() => {
        const event = hoveredEventInfo.event;
        const cardColor = hoveredEventInfo.cardColor;
        const isVideoCall = event?.extendedProps?.isScheduledVideoCall;
        const appt = event?.extendedProps?.resource;
        return (
          <div
            role="tooltip"
            className="rounded-lg shadow-md px-3 py-2 text-xs min-w-[180px] border border-white/20"
            style={{
              position: "fixed",
              left: tooltipPosition.x,
              top: tooltipPosition.y,
              backgroundColor: cardColor,
              color: "#ffffff",
              zIndex: 9999,
              pointerEvents: "none",
            }}
          >
            {isVideoCall ? (
              <>
                <div className="font-semibold">Video call</div>
                {(appt?.patient?.firstName && appt?.patient?.lastName
                  ? `${appt.patient.firstName} ${appt.patient.lastName}`.trim()
                  : appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.guestPatient?.name || event._participantName) && (
                  <div className="opacity-90 truncate mt-0.5">
                    {appt?.patient?.firstName && appt?.patient?.lastName
                      ? `${appt.patient.firstName} ${appt.patient.lastName}`.trim()
                      : appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.guestPatient?.name || event._participantName}
                  </div>
                )}
                <div className="opacity-90 mt-0.5">
                  {format(parseUTC(event.start), "HH:mm")} - {format(parseUTC(event.end), "HH:mm")}
                </div>
                <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-white/20">
                  <span className="text-[10px] opacity-90">
                    {appt?.status === "scheduled" ? "Programada" : appt?.status || "Programada"}
                  </span>
                </div>
              </>
            ) : (
              (() => {
                const appointmentTypeName = appt?.appointmentType?.name;
                const patientName = appt?.patient?.fullName || guestDisplayName(appt?.guestPatient) || appt?.patientName;
                const statusConfig = getStatusConfig(appt);
                const displayTitle = appointmentTypeName || event.title;
                return (
                  <>
                    <div className="font-semibold truncate">{displayTitle}</div>
                    {patientName && patientName !== displayTitle && (
                      <div className="opacity-90 truncate mt-0.5">{patientName}</div>
                    )}
                    <div className="opacity-90 mt-0.5">
                      {format(parseUTC(event.start), "HH:mm")} - {format(parseUTC(event.end), "HH:mm")}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-white/20">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: statusConfig.color }} />
                      <span className="text-[10px] opacity-90 truncate" style={{ color: statusConfig.color }}>{statusConfig.label}</span>
                    </div>
                  </>
                );
              })()
            )}
          </div>
        );
      })()}
    </div>
  );
}


