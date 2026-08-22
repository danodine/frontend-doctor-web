// src/components/ErrorBoundary.jsx
// React Error Boundary to catch and display errors gracefully

import React from "react";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // Log error to console for debugging
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    this.setState({
      error,
      errorInfo,
    });

    // You can also log the error to an error reporting service here
    // Example: logErrorToService(error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    // Navigate to dashboard using window.location (works outside Router context)
    window.location.href = "/dashboard";
  };

  render() {
    if (this.state.hasError) {
      // Custom fallback UI
      return (
        <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: "#F9FAFB" }}>
          <div className="max-w-md w-full bg-white rounded-lg shadow-xl px-8 py-12 text-center">
            <div className="text-6xl mb-4">⚠️</div>
            <h1 className="text-2xl font-bold mb-2" style={{ color: "#1C1C1E" }}>
              Algo salió mal
            </h1>
            <p className="text-sm mb-6" style={{ color: "#555" }}>
              Ha ocurrido un error inesperado. Por favor, intenta nuevamente o regresa al inicio.
            </p>
            
            {process.env.NODE_ENV === "development" && this.state.error && (
              <details className="mb-6 text-left">
                <summary className="text-xs font-medium cursor-pointer mb-2" style={{ color: "#555" }}>
                  Detalles del error (solo en desarrollo)
                </summary>
                <pre className="text-xs p-3 rounded bg-gray-100 overflow-auto max-h-40" style={{ color: "#1C1C1E" }}>
                  {this.state.error.toString()}
                  {this.state.errorInfo?.componentStack}
                </pre>
              </details>
            )}

            <div className="flex flex-col gap-3">
              <button
                onClick={this.handleReset}
                className="px-6 py-3 rounded-lg text-sm font-medium transition-colors"
                style={{
                  backgroundColor: "#70C1E3",
                  color: "#1C1C1E",
                }}
              >
                Ir al Inicio
              </button>
              <button
                onClick={() => window.location.reload()}
                className="px-6 py-3 rounded-lg text-sm font-medium transition-colors"
                style={{
                  backgroundColor: "#F9FAFB",
                  color: "#1C1C1E",
                  border: "1px solid #E5E7EB",
                }}
              >
                Recargar Página
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// Export the ErrorBoundary directly (no wrapper needed)
export default ErrorBoundary;
