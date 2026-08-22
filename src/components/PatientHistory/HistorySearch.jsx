import React, { useState } from 'react';

export default function HistorySearch({ onSearch, onClear }) {
  const [query, setQuery] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (query.trim()) {
      onSearch(query.trim());
    }
  };

  const handleClear = () => {
    setQuery('');
    onClear();
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="relative">
        <input
          type="text"
          placeholder="Buscar en el historial..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full rounded-lg border bg-white px-4 py-2 pl-10 pr-20 text-sm outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-blue-200"
          style={{
            borderColor: '#E5E7EB',
            color: '#1C1C1E',
          }}
        />
        <svg
          className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2"
          style={{ color: '#A9A9A9' }}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 gap-2">
          {query && (
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg px-3 py-1 text-xs font-medium transition-colors hover:bg-gray-100"
              style={{ color: '#555' }}
            >
              Limpiar
            </button>
          )}
          <button
            type="submit"
            className="rounded-lg px-3 py-1 text-xs font-medium shadow-sm transition-shadow hover:shadow-md"
            style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}
          >
            Buscar
          </button>
        </div>
      </div>
    </form>
  );
}
