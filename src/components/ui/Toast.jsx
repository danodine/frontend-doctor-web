import React, { useEffect, useState } from 'react';

export function useToast() {
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'error') => {
    setToast({ message, type, id: Date.now() });
  };

  const hideToast = () => {
    setToast(null);
  };

  return { toast, showToast, hideToast };
}

export default function Toast({ toast, onClose }) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (toast) {
      setIsVisible(true);
      const timer = setTimeout(() => {
        setIsVisible(false);
        setTimeout(() => {
          if (onClose) onClose();
        }, 300);
      }, 5000);
      return () => clearTimeout(timer);
    } else {
      setIsVisible(false);
    }
  }, [toast]);

  if (!toast) return null;

  const bgColor = toast.type === 'error' 
    ? 'bg-red-50' 
    : toast.type === 'success' 
    ? 'bg-emerald-50' 
    : toast.type === 'warning'
    ? 'bg-amber-50'
    : 'bg-blue-50';
  
  const textColor = toast.type === 'error'
    ? '#DC2626'
    : toast.type === 'success'
    ? '#34B233'
    : toast.type === 'warning'
    ? '#B45309'
    : '#1C1C1E';

  const borderColor = toast.type === 'error'
    ? 'border-red-200'
    : toast.type === 'success'
    ? 'border-emerald-200'
    : toast.type === 'warning'
    ? 'border-amber-200'
    : 'border-blue-200';

  return (
    <div
      className={`fixed top-4 right-4 z-50 rounded-xl shadow-lg p-4 min-w-[300px] max-w-[500px] transition-all duration-300 ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
      } ${bgColor} ${borderColor} border`}
      style={{ borderWidth: '1px' }}
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 mt-0.5">
          {toast.type === 'error' && (
            <svg
              className="w-5 h-5"
              style={{ color: textColor }}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          )}
          {toast.type === 'success' && (
            <svg
              className="w-5 h-5"
              style={{ color: textColor }}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
          )}
          {toast.type === 'warning' && (
            <svg
              className="w-5 h-5"
              style={{ color: textColor }}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          )}
        </div>
        <div className="flex-1">
          <p className="text-sm font-medium" style={{ color: textColor }}>
            {toast.message}
          </p>
        </div>
        <button
          onClick={() => {
            setIsVisible(false);
            setTimeout(() => onClose(), 300);
          }}
          className="flex-shrink-0 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
