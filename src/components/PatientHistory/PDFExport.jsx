import React, { useState } from 'react';
import { patientHistoryService } from '../../services/patientHistoryService';
import Toast, { useToast } from '../ui/Toast';
import { getUserFacingErrorMessage } from '../../utils/errorMessages';

export default function PDFExport({ entryId, patientId, type = 'entry' }) {
  const { toast, showToast, hideToast } = useToast();
  const [loading, setLoading] = useState(false);

  const handleExport = async () => {
    setLoading(true);
    try {
      let blob;
      if (type === 'entry') {
        blob = await patientHistoryService.exportEntryPDF(entryId);
      } else {
        blob = await patientHistoryService.exportHistoryPDF(patientId);
      }

      // Create download link
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `historial-${type === 'entry' ? 'entrada' : 'completo'}-${Date.now()}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error exporting PDF:', error);
      showToast(getUserFacingErrorMessage(error, 'Error al exportar el PDF.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={handleExport}
        disabled={loading}
        className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md disabled:opacity-50"
        style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}
      >
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
        {loading ? 'Exportando...' : 'Exportar PDF'}
      </button>
      <Toast toast={toast} onClose={hideToast} />
    </>
  );
}
