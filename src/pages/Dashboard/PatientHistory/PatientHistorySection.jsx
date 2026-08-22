import React, { useState, useEffect, useCallback, useRef } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { patientHistoryService } from '../../../services/patientHistoryService';
import RichTextEditor from '../../../components/PatientHistory/RichTextEditor';
import TemplateSelector from '../../../components/PatientHistory/TemplateSelector';
import VersionHistoryViewer from '../../../components/PatientHistory/VersionHistoryViewer';
import AttachmentUpload from '../../../components/PatientHistory/AttachmentUpload';
import PDFExport from '../../../components/PatientHistory/PDFExport';
import HistorySearch from '../../../components/PatientHistory/HistorySearch';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import { parseUTC } from '../../../utils/dateUtils';
import { capitalizeTag, formatDateNice, getRelativeTime } from './utils';

function renderContent(content) {
  if (!content) return <p className="text-sm text-gray-500">Sin contenido</p>;
  if (content.type === 'markdown') {
    return (
      <div className="prose prose-sm max-w-none" style={{ color: '#1C1C1E' }}>
        <pre className="whitespace-pre-wrap text-sm leading-relaxed font-sans">{content.body}</pre>
      </div>
    );
  }
  if (content.type === 'structured' && content.blocks) {
    return (
      <div className="space-y-4">
        {content.blocks.map((block, idx) => {
          switch (block.type) {
            case 'heading': {
              const HeadingTag = `h${block.level || 1}`;
              const headingSizes = { 1: 'text-2xl', 2: 'text-xl', 3: 'text-lg', 4: 'text-base', 5: 'text-sm', 6: 'text-xs' };
              return (
                <HeadingTag
                  key={idx}
                  className={`font-bold mb-2 mt-4 first:mt-0 ${headingSizes[block.level || 1] || 'text-lg'}`}
                  style={{ color: '#1C1C1E' }}
                >
                  {block.text}
                </HeadingTag>
              );
            }
            case 'paragraph':
              return (
                <p key={idx} className="text-sm leading-relaxed mb-3" style={{ color: '#1C1C1E' }}>
                  {block.text}
                </p>
              );
            case 'list': {
              const ListTag = block.listType === 'ordered' ? 'ol' : 'ul';
              const listStyle = block.listType === 'ordered' ? 'list-decimal' : 'list-disc';
              return (
                <ListTag key={idx} className={`ml-6 ${listStyle} space-y-2 text-sm`} style={{ color: '#1C1C1E' }}>
                  {block.items?.map((item, i) => (
                    <li key={i} className="leading-relaxed">{item}</li>
                  ))}
                </ListTag>
              );
            }
            case 'table':
              return (
                <div key={idx} className="overflow-x-auto my-4">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-gray-50">
                        {block.table?.headers?.map((h, i) => (
                          <th key={i} className="border px-4 py-2 text-left font-semibold" style={{ borderColor: '#E5E7EB', color: '#1C1C1E' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.table?.rows?.map((row, i) => (
                        <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                          {row.map((cell, j) => (
                            <td key={j} className="border px-4 py-2" style={{ borderColor: '#E5E7EB', color: '#1C1C1E' }}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            case 'divider':
              return <hr key={idx} className="my-4" style={{ borderColor: '#E5E7EB' }} />;
            default:
              return null;
          }
        })}
      </div>
    );
  }
  return <p className="text-sm text-gray-500">Formato no soportado</p>;
}

export default function PatientHistorySection({ patientId, patient, showToast, t }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchResults, setSearchResults] = useState(null);
  const [selectedEntryForModal, setSelectedEntryForModal] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showTemplateSelector, setShowTemplateSelector] = useState(false);
  const [showVersionViewer, setShowVersionViewer] = useState(false);
  const [showAttachmentUpload, setShowAttachmentUpload] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [currentEntry, setCurrentEntry] = useState({
    title: '',
    content: { type: 'structured', blocks: [] },
    tags: [],
    attachments: [],
  });
  const [pendingAttachmentCallback, setPendingAttachmentCallback] = useState(null);
  const [tagsInput, setTagsInput] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);
  const historyLoadingRef = useRef(false);
  const historyLoadedRef = useRef(false);
  const lastPatientIdRef = useRef(null);

  const loadHistory = useCallback(async (forceReload = false) => {
    if (!patientId) return;
    if (!forceReload && (historyLoadingRef.current || (historyLoadedRef.current && lastPatientIdRef.current === patientId))) return;
    historyLoadingRef.current = true;
    if (!forceReload) lastPatientIdRef.current = patientId;
    try {
      if (!forceReload) setLoading(true);
      const data = await patientHistoryService.getHistory(patientId, { page: 1, limit: 100, sort: '-createdAt' });
      const entriesList = data?.entries || data || [];
      setEntries(Array.isArray(entriesList) ? entriesList : []);
      historyLoadedRef.current = true;
    } catch (error) {
      console.error('Error loading history:', error);
      if (error?.response?.status !== 429) {
        showToast('Error al cargar el historial: ' + (error?.response?.data?.message || error.message), 'error');
      }
      if (!forceReload) setEntries([]);
      historyLoadedRef.current = false;
    } finally {
      if (!forceReload) setLoading(false);
      historyLoadingRef.current = false;
    }
  }, [patientId, showToast]);

  useEffect(() => {
    if (lastPatientIdRef.current !== patientId) {
      historyLoadedRef.current = false;
      historyLoadingRef.current = false;
    }
    if (patientId) loadHistory();
  }, [patientId, loadHistory]);

  const handleSearch = async (query) => {
    try {
      const data = await patientHistoryService.searchHistory(patientId, query);
      let results = data?.entries || data || [];
      results = Array.isArray(results) ? results : [];
      const queryLower = query.toLowerCase();
      const localMatches = entries.filter((entry) => {
        const titleMatch = entry.title?.toLowerCase().includes(queryLower);
        const tagMatch = entry.tags?.some((tag) => tag.toLowerCase().includes(queryLower));
        const contentMatch = JSON.stringify(entry.content).toLowerCase().includes(queryLower);
        return titleMatch || tagMatch || contentMatch;
      });
      localMatches.forEach((entry) => {
        if (!results.find((e) => e._id === entry._id)) results.push(entry);
      });
      setSearchResults(results);
      showToast(`Se encontraron ${results.length} resultados`, 'success');
    } catch (error) {
      const queryLower = (query || '').toLowerCase();
      const localResults = entries.filter((entry) => {
        const titleMatch = entry.title?.toLowerCase().includes(queryLower);
        const tagMatch = entry.tags?.some((tag) => tag.toLowerCase().includes(queryLower));
        const contentMatch = JSON.stringify(entry.content).toLowerCase().includes(queryLower);
        return titleMatch || tagMatch || contentMatch;
      });
      setSearchResults(localResults);
      showToast(`Se encontraron ${localResults.length} resultados (búsqueda local)`, 'info');
    }
  };

  const handleClearSearch = () => setSearchResults(null);

  const handleCreateEntry = () => {
    const now = new Date();
    const dateStr = format(now, 'dd/MM/yyyy', { locale: es });
    const patientName = patient?.fullName || 'Paciente';
    setCurrentEntry({
      title: `${patientName} - ${dateStr}`,
      content: { type: 'structured', blocks: [] },
      tags: [],
      attachments: [],
    });
    setTagsInput('');
    setShowCreateModal(true);
  };

  const handleEditEntry = (entry) => {
    setSelectedEntry(entry);
    const tags = entry.tags || [];
    setCurrentEntry({
      title: entry.title || '',
      content: entry.content || { type: 'structured', blocks: [] },
      tags,
      attachments: entry.attachments || [],
    });
    setTagsInput(tags.join(', '));
    setShowEditModal(true);
  };

  const handleSaveEntry = async () => {
    if (!currentEntry.title.trim()) {
      showToast('El título es requerido', 'error');
      return;
    }
    setSavingEntry(true);
    try {
      const capitalizedTags = (currentEntry.tags || []).map((tag) => capitalizeTag(tag));
      if (showEditModal && selectedEntry) {
        await patientHistoryService.updateEntry(selectedEntry._id, {
          title: currentEntry.title,
          content: currentEntry.content,
          tags: capitalizedTags,
          reason: 'Actualización desde la interfaz',
        });
        showToast('Entrada actualizada exitosamente', 'success');
        setShowEditModal(false);
      } else {
        await patientHistoryService.createEntry({
          patientId,
          title: currentEntry.title,
          content: currentEntry.content,
          tags: capitalizedTags,
          attachments: currentEntry.attachments,
        });
        showToast('Entrada creada exitosamente', 'success');
        setShowCreateModal(false);
      }
      setCurrentEntry({ title: '', content: { type: 'structured', blocks: [] }, tags: [], attachments: [] });
      setTagsInput('');
      await loadHistory(true);
    } catch (error) {
      showToast('Error al guardar: ' + (error?.response?.data?.message || error.message), 'error');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntry = (entry) => {
    setConfirmDialog({
      message: `¿Estás seguro de eliminar la entrada "${entry.title}"?`,
      onConfirm: async () => {
        try {
          await patientHistoryService.deleteEntry(entry._id, 'Eliminado desde la interfaz');
          showToast('Entrada eliminada exitosamente', 'success');
          await loadHistory(true);
        } catch (error) {
          showToast('Error al eliminar: ' + (error?.response?.data?.message || error.message), 'error');
        }
        setConfirmDialog(null);
      },
    });
  };

  const handleTemplateSelect = (template) => {
    setCurrentEntry({ ...currentEntry, content: template.content || { type: 'structured', blocks: [] } });
  };

  const handleAttachmentAdd = (callback) => {
    setPendingAttachmentCallback(callback);
    setShowAttachmentUpload(true);
  };

  const handleAttachmentComplete = (attachment) => {
    if (pendingAttachmentCallback) {
      pendingAttachmentCallback(attachment._id);
      setPendingAttachmentCallback(null);
    }
    setCurrentEntry({ ...currentEntry, attachments: [...(currentEntry.attachments || []), attachment] });
    setShowAttachmentUpload(false);
  };

  const displayEntries = searchResults ?? entries;

  return (
    <>
      <div className="mb-6 rounded-xl border bg-white/95 p-4 shadow-sm" style={{ borderColor: '#E5E7EB' }}>
        <div className="flex items-center gap-4">
          <div className="flex-1">
            <HistorySearch onSearch={handleSearch} onClear={handleClearSearch} />
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <PDFExport patientId={patientId} type="history" />
            <button
              onClick={handleCreateEntry}
              className="rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md flex items-center gap-2"
              style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Nueva Entrada
            </button>
          </div>
        </div>
      </div>

      <div className="pb-4 flex-1">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-sm" style={{ color: '#555' }}>Cargando historial...</div>
          </div>
        ) : displayEntries.length === 0 ? (
          <div className="rounded-xl border bg-white/90 p-8 text-center" style={{ borderColor: '#E5E7EB' }}>
            <p className="text-sm" style={{ color: '#555' }}>
              {searchResults ? 'No se encontraron resultados' : 'No hay entradas en el historial'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {displayEntries.map((entry) => {
              const entryDate = entry.createdAt ? parseUTC(entry.createdAt) : null;
              const relativeTime = entryDate ? getRelativeTime(entryDate) : '';
              const formattedDate = entryDate ? formatDateNice(entryDate) : '';
              const getPreview = () => {
                if (!entry.content?.blocks) return '';
                const firstBlock = entry.content.blocks.find((b) => b.type === 'paragraph' || b.type === 'heading');
                if (firstBlock?.text) return firstBlock.text.length > 120 ? firstBlock.text.substring(0, 120) + '...' : firstBlock.text;
                return '';
              };
              const preview = getPreview();
              return (
                <div key={entry._id}>
                  <div
                    className="rounded-xl border bg-white/90 p-5 shadow-sm hover:shadow-md transition-all cursor-pointer"
                    style={{ borderColor: '#E5E7EB' }}
                    onClick={() => setSelectedEntryForModal(entry)}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="mb-3">
                          <h3 className="text-lg font-semibold mb-2" style={{ color: '#1C1C1E' }}>{entry.title}</h3>
                          <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: '#555' }}>
                            <span className="flex items-center gap-1">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                              </svg>
                              {entry.doctor ? (entry.doctor.fullName || entry.doctor.email) : 'Médico anterior'}
                            </span>
                            <span className="flex items-center gap-1">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                              {formattedDate}
                            </span>
                            {relativeTime && <span style={{ color: '#9CA3AF' }}>{relativeTime}</span>}
                            {entry.version > 1 && (
                              <span className="px-2 py-0.5 rounded-full text-xs" style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}>v{entry.version}</span>
                            )}
                          </div>
                        </div>
                        {entry.tags?.length > 0 && (
                          <div className="mb-3 flex flex-wrap gap-2">
                            {entry.tags.map((tag, idx) => (
                              <span key={idx} className="rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: '#DBEAFE', color: '#1E40AF' }}>{tag}</span>
                            ))}
                          </div>
                        )}
                        {preview && <p className="text-sm mb-3 line-clamp-2" style={{ color: '#555' }}>{preview}</p>}
                        {entry.attachments?.length > 0 && (
                          <div className="mb-2">
                            <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: '#70C1E3' }}>
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                              </svg>
                              {entry.attachments.length} adjunto{entry.attachments.length > 1 ? 's' : ''}
                            </span>
                          </div>
                        )}
                        <span className="text-xs font-medium" style={{ color: '#70C1E3' }}>Ver detalles →</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Entry detail modal */}
      {selectedEntryForModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 sm:p-8" onClick={() => setSelectedEntryForModal(null)}>
          <div className="w-full max-w-4xl rounded-lg bg-white shadow-2xl max-h-[90vh] overflow-y-auto scrollbar-hide px-8 py-12" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b p-6 rounded-t-lg" style={{ borderColor: '#E5E7EB' }}>
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1">
                  <h2 className="text-2xl font-bold mb-2" style={{ color: '#1C1C1E' }}>{selectedEntryForModal.title}</h2>
                  <div className="flex flex-wrap items-center gap-3 text-sm" style={{ color: '#555' }}>
                    <span className="flex items-center gap-1">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                      {selectedEntryForModal.doctor ? (selectedEntryForModal.doctor.fullName || selectedEntryForModal.doctor.email) : 'Médico anterior'}
                    </span>
                    {selectedEntryForModal.createdAt && (
                      <span className="flex items-center gap-1">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        {formatDateNice(selectedEntryForModal.createdAt)}
                      </span>
                    )}
                    {selectedEntryForModal.version > 1 && (
                      <span className="px-2 py-0.5 rounded-full text-xs" style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}>v{selectedEntryForModal.version}</span>
                    )}
                  </div>
                  {selectedEntryForModal.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {selectedEntryForModal.tags.map((tag, idx) => (
                        <span key={idx} className="rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: '#DBEAFE', color: '#1E40AF' }}>{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <button
                    onClick={async () => {
                      try {
                        const blob = await patientHistoryService.exportEntryPDF(selectedEntryForModal._id);
                        const url = window.URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `historial-entrada-${Date.now()}.pdf`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        window.URL.revokeObjectURL(url);
                        showToast('PDF exportado exitosamente', 'success');
                      } catch (error) {
                        showToast('Error al exportar PDF: ' + (error?.response?.data?.message || error.message), 'error');
                      }
                    }}
                    className="p-2 rounded-lg transition-colors hover:bg-gray-100"
                    title="Exportar PDF"
                    style={{ color: '#555' }}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => {
                      setSelectedEntryForModal(null);
                      handleEditEntry(selectedEntryForModal);
                    }}
                    className="p-2 rounded-lg transition-colors hover:bg-gray-100"
                    title="Editar"
                    style={{ color: '#555' }}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <button onClick={() => setSelectedEntryForModal(null)} className="p-2 rounded-lg transition-colors hover:bg-gray-100" title="Cerrar" style={{ color: '#555' }}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
            <div className="p-6">
              <div className="rounded-lg bg-gray-50 p-6 mb-4">{renderContent(selectedEntryForModal.content)}</div>
              {selectedEntryForModal.attachments?.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold mb-3" style={{ color: '#1C1C1E' }}>Adjuntos ({selectedEntryForModal.attachments.length})</h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedEntryForModal.attachments.map((att, idx) => (
                      <a
                        key={idx}
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:opacity-80"
                        style={{ backgroundColor: '#E0E7FF', color: '#3730A3' }}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                        </svg>
                        {att.filename || 'Archivo'}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit modal */}
      {(showCreateModal || showEditModal) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 sm:p-8">
          <div className="w-full max-w-4xl rounded-lg bg-white/95 px-8 py-12 shadow-2xl max-h-[90vh] overflow-y-auto scrollbar-hide">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold" style={{ color: '#1C1C1E' }}>{showEditModal ? 'Editar Entrada' : 'Nueva Entrada'}</h2>
              <button onClick={() => { setShowCreateModal(false); setShowEditModal(false); }} className="rounded-lg p-2 transition-colors hover:bg-gray-100" style={{ color: '#555' }}>
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium" style={{ color: '#555' }}>Título</label>
                <input
                  type="text"
                  value={currentEntry.title}
                  onChange={(e) => setCurrentEntry({ ...currentEntry, title: e.target.value })}
                  placeholder="Título de la entrada..."
                  className="w-full rounded-xl border bg-white px-4 py-2 text-sm outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-blue-200"
                  style={{ borderColor: '#CCCCCC', color: '#1C1C1E' }}
                />
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="block text-sm font-medium" style={{ color: '#555' }}>Contenido</label>
                  <button onClick={() => setShowTemplateSelector(true)} className="rounded-lg px-3 py-1 text-xs font-medium shadow-sm transition-shadow hover:shadow-md" style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}>Usar Plantilla</button>
                </div>
                <RichTextEditor content={currentEntry.content} onChange={(content) => setCurrentEntry({ ...currentEntry, content })} onAttachmentAdd={handleAttachmentAdd} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium" style={{ color: '#555' }}>Etiquetas (separadas por comas)</label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => {
                    const inputValue = e.target.value;
                    setTagsInput(inputValue);
                    const tagsArray = inputValue.split(',').map((t) => capitalizeTag(t.trim())).filter(Boolean);
                    setCurrentEntry({ ...currentEntry, tags: tagsArray });
                  }}
                  placeholder="consulta, diagnóstico, tratamiento..."
                  className="w-full rounded-xl border bg-white px-4 py-2 text-sm outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-blue-200"
                  style={{ borderColor: '#CCCCCC', color: '#1C1C1E' }}
                />
                {currentEntry.tags?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {currentEntry.tags.map((tag, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs" style={{ color: '#1C1C1E' }}>
                        {tag}
                        <button
                          type="button"
                          onClick={() => {
                            const newTags = currentEntry.tags.filter((_, i) => i !== idx);
                            setCurrentEntry({ ...currentEntry, tags: newTags });
                            setTagsInput(newTags.join(', '));
                          }}
                          className="ml-1 hover:text-red-600"
                        >×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {showAttachmentUpload && <AttachmentUpload onUploadComplete={handleAttachmentComplete} onCancel={() => setShowAttachmentUpload(false)} />}
              <div className="flex justify-end gap-2">
                <button onClick={() => { setShowCreateModal(false); setShowEditModal(false); }} disabled={savingEntry} className="rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-60 disabled:cursor-not-allowed" style={{ backgroundColor: 'rgba(255, 255, 255, 0.9)', color: '#1C1C1E', borderColor: '#CCCCCC', borderWidth: '1px', borderStyle: 'solid' }}>Cancelar</button>
                <button onClick={handleSaveEntry} disabled={savingEntry} className="rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-70 disabled:cursor-not-allowed flex items-center gap-2 min-w-[7rem] justify-center" style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}>
                  {savingEntry ? (
                    <>
                      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
                      Guardando...
                    </>
                  ) : (
                    'Guardar'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showTemplateSelector && <TemplateSelector onSelect={handleTemplateSelect} onClose={() => setShowTemplateSelector(false)} />}
      {showVersionViewer && selectedEntry && <VersionHistoryViewer entryId={selectedEntry._id} onClose={() => { setShowVersionViewer(false); setSelectedEntry(null); }} />}

      <ConfirmDialog open={!!confirmDialog} onClose={() => setConfirmDialog(null)} onConfirm={confirmDialog?.onConfirm || (() => {})} message={confirmDialog?.message || ''} confirmText="Eliminar" cancelText="Cancelar" confirmColor="#DC2626" />
    </>
  );
}
