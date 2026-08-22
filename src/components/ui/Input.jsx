import React from "react";

function cn(...parts) {
  return parts.filter(Boolean).join(" ");
}

const BASE =
  "w-full bg-white rounded-xl " +
  "px-4 py-3 " +
  "transition focus:outline-none focus:ring-2 focus:border-transparent " +
  "disabled:opacity-50 disabled:cursor-not-allowed";

const SIZES = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-[15px]",
  lg: "h-12 px-5 text-base",
};

export default function Input({
  size = "md",
  className,
  error,
  icon,
  iconPosition = "right",
  iconClickable = false,
  ...props
}) {
  return (
    <div className="w-full">
      <div className="relative w-full">
        <input
          className={cn(
            BASE,
            SIZES[size] || SIZES.md,
            icon && iconPosition === "right" && "pr-10",
            icon && iconPosition === "left" && "pl-10",
            className
          )}
          style={{
            color: '#1C1C1E',
            borderColor: error ? '#FF0000' : '#CCCCCC',
            borderWidth: '1px',
            borderStyle: 'solid',
          }}
          onFocus={(e) => {
            e.target.style.borderColor = error ? '#FF0000' : '#70C1E3';
            e.target.style.boxShadow = `0 0 0 2px ${error ? 'rgba(255, 0, 0, 0.2)' : 'rgba(112, 193, 227, 0.2)'}`;
          }}
          onBlur={(e) => {
            e.target.style.borderColor = error ? '#FF0000' : '#CCCCCC';
            e.target.style.boxShadow = 'none';
          }}
          {...props}
        />
        {icon && (
          <div
            className={cn(
              "absolute top-1/2 -translate-y-1/2 flex items-center justify-center",
              iconClickable ? "pointer-events-auto" : "pointer-events-none",
              iconPosition === "right" ? "right-3" : "left-3"
            )}
          >
            {icon}
          </div>
        )}
      </div>
      {error && (
        <p className="mt-1 text-sm" style={{ color: '#FF0000' }}>{error}</p>
      )}
    </div>
  );
}

