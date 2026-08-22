import React from 'react';

export default function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmText = "Confirmar", cancelText = "Cancelar", confirmColor = "#DC2626", children }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-lg bg-white/95 px-8 py-12 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-3 text-lg font-semibold" style={{ color: "#1C1C1E" }}>
          {title || "Confirmar acción"}
        </h3>
        <p className="mb-6 text-sm leading-relaxed" style={{ color: "#555" }}>
          {message}
        </p>
        {children}
        <div className="flex gap-3 justify-end mt-8">
          <button
            onClick={onClose}
            className="rounded-lg px-5 py-3 text-sm font-medium shadow-sm transition-shadow hover:shadow-md"
            style={{
              backgroundColor: "rgba(255, 255, 255, 0.9)",
              color: "#1C1C1E",
              borderColor: "#CCCCCC",
              borderWidth: "1px",
              borderStyle: "solid"
            }}
          >
            {cancelText}
          </button>
          <button
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="rounded-lg px-5 py-3 text-sm font-medium shadow-sm transition-shadow hover:shadow-md text-white"
            style={{ backgroundColor: confirmColor }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
