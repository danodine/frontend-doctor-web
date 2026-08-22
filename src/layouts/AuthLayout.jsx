import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';

export default function AuthLayout() {
  const location = useLocation();

  return (
    <div className="min-h-screen w-full">
      <div
        key={location.pathname}
        className="animate-fade-in"
        style={{
          animation: 'fadeIn 0.3s ease-in-out',
        }}
      >
      <Outlet />
      </div>
    </div>
  );
}
