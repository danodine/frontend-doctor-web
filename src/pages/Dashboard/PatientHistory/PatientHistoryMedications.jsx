import React, { useState, useEffect, useCallback } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import * as patientMedicationsService from '../../../services/patientMedicationsService';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import { getUserFacingErrorMessage } from '../../../utils/errorMessages';

const initialForm = {
  medicationName: '',
  dosage: '',
  frequency: '',
  route: 'oral',
  startDate: '',
  endDate: '',
  instructions: '',
  status: 'active',
};

export default function PatientHistoryMedications({ patientId, showToast, t }) {
  const ph = t?.patientHistory || {};
  const [medications, setMedications] = useState([]);
  const [medicationsLoading, setMedicationsLoading] = useState(false);
  const [medicationStatusFilter, setMedicationStatusFilter] = useState('');
  const [showMedicationModal, setShowMedicationModal] = useState(false);
  const [editingMedication, setEditingMedication] = useState(null);
  const [medicationForm, setMedicationForm] = useState(initialForm);
  const [savingMedication, setSavingMedication] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const loadMedications = useCallback(async () => {
    if (!patientId) return;
    setMedicationsLoading(true);
    try {
      const params = { page: 1, limit: 100 };
      if (medicationStatusFilter) params.status = medicationStatusFilter;
      const { medications: list } = await patientMedicationsService.listMedications(patientId, params);
      setMedications(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Error loading medications:', err);
      if (err?.response?.status !== 429) {
        showToast(ph.errorLoading ?? 'Error al cargar medicamentos', 'error');
      }
      setMedications([]);
    } finally {
      setMedicationsLoading(false);
    }
  }, [patientId, medicationStatusFilter, showToast, ph.errorLoading]);

  useEffect(() => {
    if (patientId) loadMedications();
  }, [patientId, loadMedications]);

  const openCreate = () => {
    setEditingMedication(null);
    setMedicationForm(initialForm);
    setShowMedicationModal(true);
  };

  const openEdit = (med) => {
    setEditingMedication(med);
    setMedicationForm({
      medicationName: med.medicationName || '',
      dosage: med.dosage || '',
      frequency: med.frequency || '',
      route: med.route || 'oral',
      startDate: med.startDate ? format(parseISO(med.startDate), 'yyyy-MM-dd') : '',
      endDate: med.endDate ? format(parseISO(med.endDate), 'yyyy-MM-dd') : '',
      instructions: med.instructions || '',
      status: med.status || 'active',
    });
    setShowMedicationModal(true);
  };

  const saveMedication = async () => {
    if (!medicationForm.medicationName.trim()) {
      showToast(ph.medicationName ? 'Nombre del medicamento requerido' : 'Medication name required', 'error');
      return;
    }
    if (
      medicationForm.startDate &&
      medicationForm.endDate &&
      new Date(medicationForm.endDate) < new Date(medicationForm.startDate)
    ) {
      showToast('La fecha de fin debe ser posterior a la fecha de inicio.', 'error');
      return;
    }
    setSavingMedication(true);
    try {
      if (editingMedication) {
        await patientMedicationsService.updateMedication(editingMedication._id, {
          medicationName: medicationForm.medicationName.trim(),
          dosage: medicationForm.dosage.trim() || undefined,
          frequency: medicationForm.frequency.trim() || undefined,
          route: medicationForm.route || undefined,
          startDate: medicationForm.startDate ? new Date(medicationForm.startDate).toISOString().slice(0, 10) : undefined,
          endDate: medicationForm.endDate ? new Date(medicationForm.endDate).toISOString().slice(0, 10) : undefined,
          instructions: medicationForm.instructions.trim() || undefined,
          status: medicationForm.status,
        });
        showToast(ph.medicationUpdated ?? 'Medicamento actualizado.', 'success');
      } else {
        await patientMedicationsService.createMedication({
          patientId,
          medicationName: medicationForm.medicationName.trim(),
          dosage: medicationForm.dosage.trim() || undefined,
          frequency: medicationForm.frequency.trim() || undefined,
          route: medicationForm.route || undefined,
          startDate: medicationForm.startDate ? new Date(medicationForm.startDate).toISOString().slice(0, 10) : undefined,
          endDate: medicationForm.endDate ? new Date(medicationForm.endDate).toISOString().slice(0, 10) : undefined,
          instructions: medicationForm.instructions.trim() || undefined,
          status: medicationForm.status,
        });
        showToast(ph.medicationCreated ?? 'Medicamento agregado.', 'success');
      }
      setShowMedicationModal(false);
      loadMedications();
    } catch (err) {
      showToast(getUserFacingErrorMessage(err, ph.errorSaving || 'Error al guardar.'), 'error');
    } finally {
      setSavingMedication(false);
    }
  };

  const deleteMedication = (med) => {
    setConfirmDialog({
      message: ph.deleteMedicationConfirm ?? '¿Eliminar este medicamento del registro?',
      onConfirm: async () => {
        try {
          await patientMedicationsService.deleteMedication(med._id);
          showToast(ph.medicationDeleted ?? 'Medicamento eliminado.', 'success');
          loadMedications();
        } catch (err) {
          showToast(getUserFacingErrorMessage(err, ph.errorDeleting || 'Error al eliminar.'), 'error');
        }
        setConfirmDialog(null);
      },
    });
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <select
            value={medicationStatusFilter}
            onChange={(e) => setMedicationStatusFilter(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
            style={{ borderColor: '#E5E7EB', color: '#1C1C1E' }}
          >
            <option value="">{ph.status ?? 'Estado'} (todos)</option>
            <option value="active">{ph.statusActive ?? 'Activo'}</option>
            <option value="completed">{ph.statusCompleted ?? 'Completado'}</option>
            <option value="discontinued">{ph.statusDiscontinued ?? 'Suspendido'}</option>
          </select>
          <button
            onClick={openCreate}
            className="rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition-shadow hover:shadow-md flex items-center gap-2"
            style={{ backgroundColor: '#70C1E3', color: '#1C1C1E' }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            {ph.addMedication ?? 'Agregar medicamento'}
          </button>
        </div>
        {medicationsLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-sm" style={{ color: '#555' }}>{ph.loadingMedications ?? 'Cargando medicamentos...'}</div>
          </div>
        ) : medications.length === 0 ? (
          <div className="rounded-xl border bg-white/90 p-8 text-center" style={{ borderColor: '#E5E7EB' }}>
            <p className="text-sm" style={{ color: '#555' }}>{ph.noMedications ?? 'No hay medicamentos registrados.'}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {medications.map((med) => {
              const startD = med.startDate ? format(parseISO(med.startDate), 'dd/MM/yyyy', { locale: es }) : '';
              const endD = med.endDate ? format(parseISO(med.endDate), 'dd/MM/yyyy', { locale: es }) : '';
              const statusStyle =
                med.status === 'active'
                  ? { bg: '#D1FAE5', color: '#065F46' }
                  : med.status === 'completed'
                    ? { bg: '#E5E7EB', color: '#374151' }
                    : { bg: '#FEE2E2', color: '#991B1B' };
              return (
                <div
                  key={med._id}
                  className="rounded-xl border bg-white/90 p-4 shadow-sm hover:shadow-md transition-shadow flex flex-wrap items-start justify-between gap-3"
                  style={{ borderColor: '#E5E7EB' }}
                >
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold mb-1" style={{ color: '#1C1C1E' }}>{med.medicationName}</h3>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm" style={{ color: '#555' }}>
                      {med.dosage && <span>{med.dosage}</span>}
                      {med.frequency && <span>{med.frequency}</span>}
                      {med.route && <span>{med.route}</span>}
                      {startD && <span>{startD}{endD ? ` – ${endD}` : ''}</span>}
                    </div>
                    {med.instructions && (
                      <p className="text-sm mt-2" style={{ color: '#6B7280' }}>{med.instructions}</p>
                    )}
                    <span
                      className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-xs font-medium"
                      style={{ backgroundColor: statusStyle.bg, color: statusStyle.color }}
                    >
                      {med.status === 'active'
                        ? (ph.statusActive ?? 'Activo')
                        : med.status === 'completed'
                          ? (ph.statusCompleted ?? 'Completado')
                          : (ph.statusDiscontinued ?? 'Suspendido')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(med)}
                      className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
                      title={ph.edit ?? t?.common?.edit ?? 'Editar'}
                    >
                      <svg className="w-4 h-4" style={{ color: '#374151' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMedication(med)}
                      className="p-2 rounded-lg hover:bg-red-50 transition-colors"
                      title={ph.deleteMedication ?? t?.common?.delete ?? 'Eliminar'}
                    >
                      <svg className="w-4 h-4" style={{ color: '#991B1B' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showMedicationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6" onClick={() => setShowMedicationModal(false)}>
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-4" style={{ color: '#1C1C1E' }}>
              {editingMedication ? (ph.edit ?? t?.common?.edit ?? 'Editar') : ph.addMedication ?? 'Agregar medicamento'}
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#374151' }}>{ph.medicationName} *</label>
                <input
                  type="text"
                  value={medicationForm.medicationName}
                  onChange={(e) => setMedicationForm((f) => ({ ...f, medicationName: e.target.value }))}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{ borderColor: '#E5E7EB' }}
                  placeholder="Ej. Ibuprofeno"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#374151' }}>{ph.dosage}</label>
                <input
                  type="text"
                  value={medicationForm.dosage}
                  onChange={(e) => setMedicationForm((f) => ({ ...f, dosage: e.target.value }))}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{ borderColor: '#E5E7EB' }}
                  placeholder="Ej. 400mg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#374151' }}>{ph.frequency}</label>
                <input
                  type="text"
                  value={medicationForm.frequency}
                  onChange={(e) => setMedicationForm((f) => ({ ...f, frequency: e.target.value }))}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{ borderColor: '#E5E7EB' }}
                  placeholder="Ej. Cada 8 horas"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#374151' }}>{ph.route}</label>
                <select
                  value={medicationForm.route}
                  onChange={(e) => setMedicationForm((f) => ({ ...f, route: e.target.value }))}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{ borderColor: '#E5E7EB' }}
                >
                  <option value="oral">{ph.routeOral ?? 'Oral'}</option>
                  <option value="topical">{ph.routeTopical ?? 'Tópico'}</option>
                  <option value="sublingual">{ph.routeSublingual ?? 'Sublingual'}</option>
                  <option value="injection">{ph.routeInjection ?? 'Inyección'}</option>
                  <option value="inhalation">{ph.routeInhalation ?? 'Inhalación'}</option>
                  <option value="other">{ph.routeOther ?? 'Otro'}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#374151' }}>{ph.startDate}</label>
                  <input
                    type="date"
                    value={medicationForm.startDate}
                    onChange={(e) => setMedicationForm((f) => ({ ...f, startDate: e.target.value }))}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    style={{ borderColor: '#E5E7EB' }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: '#374151' }}>{ph.endDate}</label>
                  <input
                    type="date"
                    value={medicationForm.endDate}
                    onChange={(e) => setMedicationForm((f) => ({ ...f, endDate: e.target.value }))}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    style={{ borderColor: '#E5E7EB' }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#374151' }}>{ph.instructions}</label>
                <textarea
                  value={medicationForm.instructions}
                  onChange={(e) => setMedicationForm((f) => ({ ...f, instructions: e.target.value }))}
                  rows={2}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{ borderColor: '#E5E7EB' }}
                  placeholder="Tomar con alimentos"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: '#374151' }}>{ph.status}</label>
                <select
                  value={medicationForm.status}
                  onChange={(e) => setMedicationForm((f) => ({ ...f, status: e.target.value }))}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                  style={{ borderColor: '#E5E7EB' }}
                >
                  <option value="active">{ph.statusActive ?? 'Activo'}</option>
                  <option value="completed">{ph.statusCompleted ?? 'Completado'}</option>
                  <option value="discontinued">{ph.statusDiscontinued ?? 'Suspendido'}</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2 mt-6">
              <button
                type="button"
                onClick={() => setShowMedicationModal(false)}
                className="flex-1 rounded-lg border px-4 py-2 text-sm font-medium"
                style={{ borderColor: '#E5E7EB', color: '#555' }}
              >
                {t?.common?.cancel ?? ph.close ?? 'Cancelar'}
              </button>
              <button
                type="button"
                onClick={saveMedication}
                disabled={savingMedication || !medicationForm.medicationName.trim()}
                className="flex-1 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                style={{ backgroundColor: '#70C1E3' }}
              >
                {savingMedication ? (t?.common?.loading ?? 'Guardando...') : (ph.saveMedication ?? 'Guardar')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDialog}
        onClose={() => setConfirmDialog(null)}
        onConfirm={confirmDialog?.onConfirm || (() => {})}
        message={confirmDialog?.message || ''}
        confirmText="Eliminar"
        cancelText="Cancelar"
        confirmColor="#DC2626"
      />
    </>
  );
}
