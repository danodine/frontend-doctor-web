import React from "react";
import PropTypes from "prop-types";

// A browser-consistent 24-hour time picker. `<input type="time">` renders its
// native UI in the OS locale — Safari shows 12h AM/PM, Chrome shows 24h — with
// no reliable way to force the format. Two native <select>s instead always show
// 24h and a real dropdown selector (no manual typing) in every browser.
//
// Value is an "HH:mm" string (24h), matching what <input type="time"> produced.

const pad = (n) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));

export default function TimeSelect({ value, onChange, ariaLabel = "Hora", minuteStep = 1, disabled = false }) {
  const [hh = "", mm = ""] = (value || "").split(":");
  const minutes = [];
  for (let m = 0; m < 60; m += minuteStep) minutes.push(pad(m));
  // Keep the currently-stored minute selectable even if it isn't on the step grid.
  if (mm && !minutes.includes(mm)) minutes.push(mm);
  minutes.sort();

  const selectClass = "rounded-xl px-3 py-3 border bg-white";
  const selectStyle = { borderColor: "#CCCCCC", color: "#1C1C1E" };

  const handleHour = (h) => onChange(h ? `${h}:${mm || "00"}` : "");
  const handleMinute = (m) => onChange(`${hh || "00"}:${m}`);

  return (
    <div className="flex items-center gap-2 w-full">
      <select
        value={hh}
        onChange={(e) => handleHour(e.target.value)}
        disabled={disabled}
        aria-label={`${ariaLabel} (horas)`}
        className={`${selectClass} flex-1`}
        style={selectStyle}
      >
        <option value="" disabled>HH</option>
        {HOURS.map((h) => (
          <option key={h} value={h}>{h}</option>
        ))}
      </select>
      <span style={{ color: "#555", fontWeight: 600 }}>:</span>
      <select
        value={mm}
        onChange={(e) => handleMinute(e.target.value)}
        disabled={disabled}
        aria-label={`${ariaLabel} (minutos)`}
        className={`${selectClass} flex-1`}
        style={selectStyle}
      >
        <option value="" disabled>MM</option>
        {minutes.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
    </div>
  );
}

TimeSelect.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  ariaLabel: PropTypes.string,
  minuteStep: PropTypes.number,
  disabled: PropTypes.bool,
};
