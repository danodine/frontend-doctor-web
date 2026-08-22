import React, { useState, useEffect } from 'react';
import { historyTemplateService } from '../../services/patientHistoryService';

export default function TemplateSelector({ onSelect, onClose }) {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [filteredTemplates, setFilteredTemplates] = useState([]);

  const categories = [
    { value: 'all', label: 'Todas' },
    { value: 'consultation', label: 'Consulta' },
    { value: 'diagnosis', label: 'Diagnóstico' },
    { value: 'treatment', label: 'Tratamiento' },
    { value: 'follow_up', label: 'Seguimiento' },
    { value: 'surgery', label: 'Cirugía' },
    { value: 'lab_results', label: 'Resultados de laboratorio' },
    { value: 'prescription', label: 'Prescripción' },
    { value: 'other', label: 'Otras' },
  ];

  useEffect(() => {
    loadTemplates();
  }, []);

  useEffect(() => {
    filterTemplates();
  }, [templates, searchQuery, selectedCategory]);

  const loadTemplates = async () => {
    try {
      setLoading(true);
      setLoadError(false);
      const data = await historyTemplateService.getTemplates();
      const templatesList = data?.templates || data || [];
      setTemplates(Array.isArray(templatesList) ? templatesList : []);
    } catch (error) {
      console.error('Error loading templates:', error);
      setTemplates([]);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const filterTemplates = () => {
    let filtered = templates;

    // Filter by category
    if (selectedCategory !== 'all') {
      filtered = filtered.filter((t) => t.category === selectedCategory);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.name?.toLowerCase().includes(query) ||
          t.description?.toLowerCase().includes(query)
      );
    }

    setFilteredTemplates(filtered);
  };

  const handleSelect = (template) => {
    onSelect(template);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8" onClick={onClose}>
      <div
        className="w-full max-w-4xl rounded-lg bg-white/95 px-8 py-12 shadow-2xl max-h-[90vh] overflow-y-auto scrollbar-hide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold" style={{ color: '#1C1C1E' }}>
            Seleccionar Plantilla
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-2 transition-colors hover:bg-gray-100"
            style={{ color: '#555' }}
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Search and Filters */}
        <div className="mb-4 space-y-3">
          <input
            type="text"
            placeholder="Buscar plantillas..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border bg-white px-4 py-2 text-sm outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-blue-200"
            style={{ borderColor: '#CCCCCC', color: '#1C1C1E' }}
          />
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat.value}
                onClick={() => setSelectedCategory(cat.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-shadow ${
                  selectedCategory === cat.value
                    ? 'shadow-md'
                    : 'shadow-sm hover:shadow-md'
                }`}
                style={{
                  backgroundColor:
                    selectedCategory === cat.value ? '#70C1E3' : 'rgba(255, 255, 255, 0.9)',
                  color: '#1C1C1E',
                  borderColor: '#CCCCCC',
                  borderWidth: '1px',
                  borderStyle: 'solid',
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Templates List */}
        {loading ? (
          <div className="py-12 text-center text-sm" style={{ color: '#555' }}>
            Cargando plantillas...
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-dashed p-8 text-center" style={{ borderColor: '#DC2626' }}>
            <p className="text-sm" style={{ color: '#DC2626' }}>
              No se pudieron cargar las plantillas. Verifica tu conexión e intenta nuevamente.
            </p>
            <button
              type="button"
              onClick={loadTemplates}
              className="mt-3 rounded-lg px-4 py-2 text-sm font-medium"
              style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}
            >
              Reintentar
            </button>
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center" style={{ borderColor: '#CCCCCC' }}>
            <p className="text-sm" style={{ color: '#555' }}>
              {searchQuery || selectedCategory !== 'all'
                ? 'No se encontraron plantillas con estos filtros'
                : 'No hay plantillas disponibles'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredTemplates.map((template) => (
              <button
                key={template._id}
                onClick={() => handleSelect(template)}
                className="rounded-xl border bg-white/90 p-4 text-left shadow-sm transition-shadow hover:shadow-md"
                style={{ borderColor: '#E5E7EB' }}
              >
                <h3 className="mb-2 text-base font-semibold" style={{ color: '#1C1C1E' }}>
                  {template.name}
                </h3>
                {template.description && (
                  <p className="mb-2 text-sm" style={{ color: '#555' }}>
                    {template.description}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  {template.category && (
                    <span
                      className="rounded-full bg-blue-100 px-2 py-0.5 text-xs"
                      style={{ color: '#1C1C1E' }}
                    >
                      {categories.find((c) => c.value === template.category)?.label || template.category}
                    </span>
                  )}
                  {template.isPublic && (
                    <span
                      className="rounded-full bg-green-100 px-2 py-0.5 text-xs"
                      style={{ color: '#1C1C1E' }}
                    >
                      Pública
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
