import React from 'react';
import { useNavigate } from 'react-router-dom';
import { getInitials } from '../../../utils/helpers';
import { calculateAge } from './utils';

export default function PatientHistoryCard({
  patient,
  activeTab,
  setActiveTab,
  appointmentCount = 0,
  t,
}) {
  const navigate = useNavigate();
  const ph = t?.patientHistory || {};
  const patientAge = patient?.birthDate ? calculateAge(patient.birthDate) : null;
  const patientInitials = patient ? getInitials(patient.fullName || patient.name || 'P') : 'P';

  return (
    <div className="w-72 flex-shrink-0">
      <div
        className="sticky top-0 h-full rounded-2xl border bg-white/95 p-5 shadow-lg relative flex flex-col overflow-y-auto"
        style={{ borderColor: '#E5E7EB' }}
      >
        <button
          onClick={() => navigate('/pacientes')}
          className="absolute top-4 left-4 p-2 rounded-lg hover:bg-gray-100 transition-colors"
          style={{ color: '#555' }}
          title="Volver"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="text-center mb-3 pt-6">
          <div
            className="w-24 h-24 rounded-full flex items-center justify-center font-bold text-white text-2xl mx-auto mb-3"
            style={{ backgroundColor: '#70C1E3' }}
          >
            {patientInitials}
          </div>
          <h1 className="text-xl font-bold mb-1" style={{ color: '#1C1C1E' }}>
            {patient?.fullName || patient?.name || 'Paciente'}
          </h1>
          {patientAge != null && (
            <p className="text-sm" style={{ color: '#555' }}>
              {patientAge} años
            </p>
          )}
        </div>

        <div className="space-y-2 mb-3">
          {patient?.email && (
            <div className="flex items-start gap-2">
              <svg className="w-5 h-5 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#70C1E3' }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium mb-0.5" style={{ color: '#9CA3AF' }}>Email</p>
                <p className="text-sm break-words" style={{ color: '#1C1C1E' }}>{patient.email}</p>
              </div>
            </div>
          )}
          {patient?.phone && (
            <div className="flex items-start gap-2">
              <svg className="w-5 h-5 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#70C1E3' }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium mb-0.5" style={{ color: '#9CA3AF' }}>Teléfono</p>
                <p className="text-sm" style={{ color: '#1C1C1E' }}>{patient.phone}</p>
              </div>
            </div>
          )}
          {patient?.documentId && (
            <div className="flex items-start gap-2">
              <svg className="w-5 h-5 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#70C1E3' }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
              </svg>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium mb-0.5" style={{ color: '#9CA3AF' }}>Documento</p>
                <p className="text-sm" style={{ color: '#1C1C1E' }}>{patient.documentId}</p>
              </div>
            </div>
          )}
        </div>

        <div className="mb-3 flex-1 overflow-y-auto">
          <h3 className="text-sm font-semibold mb-2" style={{ color: '#555' }}>Información de Salud</h3>
          <div className="space-y-2">
            <div>
              <label className="text-xs font-medium" style={{ color: '#9CA3AF' }}>Peso (kg)</label>
              <p className="text-sm mt-0.5" style={{ color: '#9CA3AF' }}>{patient?.weight || 'No disponible'}</p>
            </div>
            <div>
              <label className="text-xs font-medium" style={{ color: '#9CA3AF' }}>Altura (cm)</label>
              <p className="text-sm mt-0.5" style={{ color: '#9CA3AF' }}>{patient?.height || 'No disponible'}</p>
            </div>
            <div>
              <label className="text-xs font-medium" style={{ color: '#9CA3AF' }}>Tipo de Sangre</label>
              <p className="text-sm mt-0.5" style={{ color: '#9CA3AF' }}>{patient?.bloodType || 'No disponible'}</p>
            </div>
            <div>
              <label className="text-xs font-medium" style={{ color: '#9CA3AF' }}>Condiciones Médicas</label>
              <p className="text-sm mt-0.5" style={{ color: '#9CA3AF' }}>
                {patient?.medicalConditions?.length > 0 ? patient.medicalConditions.join(', ') : 'No disponible'}
              </p>
            </div>
            <div>
              <label className="text-xs font-medium" style={{ color: '#9CA3AF' }}>Alergias</label>
              <p className="text-sm mt-0.5" style={{ color: '#9CA3AF' }}>
                {patient?.allergies?.length > 0 ? patient.allergies.join(', ') : 'No disponible'}
              </p>
            </div>
          </div>
        </div>

        <div className="border-t pt-3 mt-auto flex-shrink-0" style={{ borderColor: '#E5E7EB' }}>
          <div className="space-y-1">
            <button
              onClick={() => setActiveTab('history')}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'history' ? '' : 'hover:bg-gray-50'}`}
              style={activeTab === 'history' ? { backgroundColor: '#DBEAFE', color: '#1E40AF' } : { color: '#555' }}
            >
              {ph.clinicalHistory ?? 'Historia Clínica'}
            </button>
            <button
              onClick={() => setActiveTab('appointments')}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'appointments' ? '' : 'hover:bg-gray-50'}`}
              style={activeTab === 'appointments' ? { backgroundColor: '#DBEAFE', color: '#1E40AF' } : { color: '#555' }}
            >
              {ph.appointments ?? 'Citas'} ({appointmentCount})
            </button>
            <button
              onClick={() => setActiveTab('medications')}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'medications' ? '' : 'hover:bg-gray-50'}`}
              style={activeTab === 'medications' ? { backgroundColor: '#DBEAFE', color: '#1E40AF' } : { color: '#555' }}
            >
              {ph.medications ?? 'Medicamentos'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
