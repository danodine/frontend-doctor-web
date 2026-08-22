import React from "react";

function cn(...parts) {
  return parts.filter(Boolean).join(" ");
}

const BASE =
  "inline-flex items-center justify-center gap-2 font-semibold select-none " +
  "transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 " +
  "disabled:opacity-50 disabled:pointer-events-none";

const SIZES = {
  sm: "h-9 px-4 text-sm rounded-lg",
  md: "h-11 px-5 text-[15px] rounded-xl",
  lg: "h-12 px-6 text-[16px] rounded-2xl",
};

// Important: variants are tuned to NEVER blend into the gradient background.
// - secondary uses dark text (not white) for contrast on #70C1E3.
// - includes subtle border + shadow to pop against bright backgrounds.
const VARIANTS = {
  primary: "shadow-md ring-offset-white hover:brightness-95 active:brightness-90",
  secondary: "shadow-md ring-offset-white hover:brightness-95 active:brightness-90 border border-white/50",
  outline: "shadow-sm ring-offset-white border hover:bg-white",
  ghost: "ring-offset-white hover:bg-white/30 active:bg-white/40",
};

export default function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
  type = "button",
  ...props
}) {
  const getVariantStyles = () => {
    switch (variant) {
      case 'secondary':
        return {
          backgroundColor: '#70C1E3',
          color: '#1C1C1E',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
        };
      case 'outline':
        return {
          backgroundColor: 'rgba(255, 255, 255, 0.8)',
          color: '#1C1C1E',
          borderColor: '#CCCCCC',
          borderWidth: '1px',
          borderStyle: 'solid',
          boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        };
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          color: '#1C1C1E',
        };
      default: // primary
        return {
          backgroundColor: '#2563EB',
          color: '#FFFFFF',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
        };
    }
  };

  return (
    <button
      type={type}
      className={cn(
        BASE,
        SIZES[size] || SIZES.md,
        VARIANTS[variant] || VARIANTS.primary,
        fullWidth && "w-full",
        className
      )}
      style={getVariantStyles()}
      {...props}
    />
  );
}


