// RequiereAuth.js
import React, { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { initAuth } from "../redux/slices/authSlice";

export default function RequireAuth({ children }) {
  const dispatch = useDispatch();
  const { token, user, loading, error } = useSelector((s) => s.auth);
  const loc = useLocation();

  useEffect(() => {
    if (token && !user && !loading.fetchMe) {
      dispatch(initAuth());
    }
  }, [dispatch, token, user, loading.fetchMe]);

  if (!token) return <Navigate to="/login" replace state={{ from: loc }} />;
  if (loading.fetchMe && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div
          className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
          style={{ borderColor: "#70C1E3" }}
        ></div>
      </div>
    );
  }
  if (error.fetchMe && !user) {
    return <Navigate to="/login" replace state={{ from: loc }} />;
  }
  return children;
}
