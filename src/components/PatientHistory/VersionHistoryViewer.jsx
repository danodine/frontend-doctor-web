import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { patientHistoryService } from '../../services/patientHistoryService';
import { parseUTC } from '../../utils/dateUtils';

export default function VersionHistoryViewer({ entryId, onClose }) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [viewMode, setViewMode] = useState('list'); // 'list' or 'compare'

  useEffect(() => {
    loadVersions();
  }, [entryId]);

  const loadVersions = async () => {
    try {
      setLoading(true);
      const data = await patientHistoryService.getVersions(entryId);
      const versionsList = data?.versions || data || [];
      setVersions(Array.isArray(versionsList) ? versionsList : []);
      if (versionsList.length > 0) {
        setSelectedVersion(versionsList[0]);
      }
    } catch (error) {
      console.error('Error loading versions:', error);
      setVersions([]);
    } finally {
      setLoading(false);
    }
  };

  const renderContent = (content) => {
    if (!content) return <p className="text-sm text-gray-500">Sin contenido</p>;
    
    if (content.type === 'markdown') {
      return (
        <pre className="whitespace-pre-wrap text-sm" style={{ color: '#1C1C1E' }}>
          {content.body}
        </pre>
      );
    }

    if (content.type === 'structured' && content.blocks) {
      return (
        <div className="space-y-2">
          {content.blocks.map((block, idx) => {
            switch (block.type) {
              case 'heading':
                const HeadingTag = `h${block.level || 1}`;
                return (
                  <HeadingTag
                    key={idx}
                    className="font-semibold"
                    style={{
                      fontSize: `${24 - (block.level || 1) * 2}px`,
                      color: '#1C1C1E',
                    }}
                  >
                    {block.text}
                  </HeadingTag>
                );
              case 'paragraph':
                return (
                  <p key={idx} className="text-sm" style={{ color: '#1C1C1E' }}>
                    {block.text}
                  </p>
                );
              case 'list':
                const ListTag = block.listType === 'ordered' ? 'ol' : 'ul';
                return (
                  <ListTag key={idx} className="ml-4 list-disc text-sm" style={{ color: '#1C1C1E' }}>
                    {block.items?.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ListTag>
                );
              case 'table':
                return (
                  <table key={idx} className="w-full border-collapse text-sm">
                    <thead>
                      <tr>
                        {block.table?.headers?.map((h, i) => (
                          <th
                            key={i}
                            className="border px-2 py-1 text-left font-semibold"
                            style={{ borderColor: '#E5E7EB', color: '#1C1C1E' }}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.table?.rows?.map((row, i) => (
                        <tr key={i}>
                          {row.map((cell, j) => (
                            <td
                              key={j}
                              className="border px-2 py-1"
                              style={{ borderColor: '#E5E7EB', color: '#1C1C1E' }}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              case 'divider':
                return <hr key={idx} className="my-2" style={{ borderColor: '#E5E7EB' }} />;
              default:
                return null;
            }
          })}
        </div>
      );
    }

    return <p className="text-sm text-gray-500">Formato no soportado</p>;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8" onClick={onClose}>
      <div
        className="w-full max-w-6xl rounded-lg bg-white/95 px-8 py-12 shadow-2xl max-h-[90vh] overflow-y-auto scrollbar-hide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold" style={{ color: '#1C1C1E' }}>
            Historial de Versiones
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

        {loading ? (
          <div className="py-12 text-center text-sm" style={{ color: '#555' }}>
            Cargando versiones...
          </div>
        ) : versions.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center" style={{ borderColor: '#CCCCCC' }}>
            <p className="text-sm" style={{ color: '#555' }}>
              No hay versiones disponibles
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Versions List */}
            <div className="lg:col-span-1">
              <div className="space-y-2">
                {versions.map((version) => (
                  <button
                    key={version._id}
                    onClick={() => setSelectedVersion(version)}
                    className={`w-full rounded-lg border p-3 text-left transition-shadow ${
                      selectedVersion?._id === version._id
                        ? 'shadow-md'
                        : 'shadow-sm hover:shadow-md'
                    }`}
                    style={{
                      backgroundColor:
                        selectedVersion?._id === version._id ? '#70C1E3' : 'rgba(255, 255, 255, 0.9)',
                      borderColor: '#E5E7EB',
                    }}
                  >
                    <div className="mb-1 text-sm font-semibold" style={{ color: '#1C1C1E' }}>
                      Versión {version.version}
                    </div>
                    <div className="mb-1 text-xs" style={{ color: '#555' }}>
                      {version.changeType === 'created' ? 'Creado' : 'Editado'}
                    </div>
                    {version.editedBy && (
                      <div className="mb-1 text-xs" style={{ color: '#555' }}>
                        Por: {version.editedBy.fullName || version.editedBy.email}
                      </div>
                    )}
                    {version.reason && (
                      <div className="mb-1 text-xs italic" style={{ color: '#555' }}>
                        {version.reason}
                      </div>
                    )}
                    <div className="text-xs" style={{ color: '#555' }}>
                      {format(parseUTC(version.createdAt), "dd/MM/yyyy HH:mm", { locale: es })}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Version Content */}
            <div className="lg:col-span-2">
              {selectedVersion ? (
                <div className="space-y-4">
                  <div className="rounded-xl border bg-white/90 p-4" style={{ borderColor: '#E5E7EB' }}>
                    <h3 className="mb-2 text-lg font-semibold" style={{ color: '#1C1C1E' }}>
                      Versión {selectedVersion.version}
                    </h3>
                    {selectedVersion.changes && (
                      <div className="mb-4 space-y-2">
                        <div className="text-sm font-medium" style={{ color: '#555' }}>
                          Campos modificados:
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {selectedVersion.changes.fieldsChanged?.map((field, idx) => (
                            <span
                              key={idx}
                              className="rounded-full bg-blue-100 px-2 py-0.5 text-xs"
                              style={{ color: '#1C1C1E' }}
                            >
                              {field}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {selectedVersion.content && (
                      <div className="space-y-2">
                        <div className="text-sm font-medium" style={{ color: '#555' }}>
                          Contenido:
                        </div>
                        {renderContent(selectedVersion.content)}
                      </div>
                    )}
                  </div>

                  {/* Compare View */}
                  {selectedVersion.changes && viewMode === 'compare' && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="rounded-xl border bg-red-50/50 p-4" style={{ borderColor: '#E5E7EB' }}>
                        <h4 className="mb-2 text-sm font-semibold text-red-700">Antes</h4>
                        {selectedVersion.changes.before?.content && (
                          <div>{renderContent(selectedVersion.changes.before.content)}</div>
                        )}
                      </div>
                      <div className="rounded-xl border bg-green-50/50 p-4" style={{ borderColor: '#E5E7EB' }}>
                        <h4 className="mb-2 text-sm font-semibold text-green-700">Después</h4>
                        {selectedVersion.changes.after?.content && (
                          <div>{renderContent(selectedVersion.changes.after.content)}</div>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedVersion.changes && (
                    <button
                      onClick={() => setViewMode(viewMode === 'list' ? 'compare' : 'list')}
                      className="rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md"
                      style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}
                    >
                      {viewMode === 'list' ? 'Ver Comparación' : 'Ver Lista'}
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed p-8 text-center" style={{ borderColor: '#CCCCCC' }}>
                  <p className="text-sm" style={{ color: '#555' }}>
                    Selecciona una versión para ver los detalles
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
