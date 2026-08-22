import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchPatients } from '../../../redux/slices/doctorSlice';
import Toast, { useToast } from '../../../components/ui/Toast';
import { useTranslation } from '../../../hooks/useTranslation';
import PatientHistoryCard from './PatientHistoryCard';
import PatientHistorySection from './PatientHistorySection';
import PatientHistoryAppointments from './PatientHistoryAppointments';
import PatientHistoryMedications from './PatientHistoryMedications';

export default function PatientHistoryPage() {
  const { patientId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { toast, showToast, hideToast } = useToast();
  const { t } = useTranslation();
  const { patients } = useSelector((s) => s.doctor);
  const userType = useSelector((s) => s.auth.userType) || useSelector((s) => s.auth.user?.type);
  const isSecretary = userType === 'secretary';
  const patient = patients.find((p) => p._id === patientId);

  const [activeTab, setActiveTab] = useState('history');
  const [appointmentCount, setAppointmentCount] = useState(0);

  useEffect(() => {
    if (isSecretary) {
      showToast('Las secretarias no tienen acceso al historial de pacientes. Esta función está restringida a los doctores.', 'error');
      navigate('/pacientes', { replace: true });
    }
  }, [isSecretary, navigate, showToast]);

  useEffect(() => {
    if (patientId && !isSecretary && (patients.length === 0 || !patient)) {
      dispatch(fetchPatients());
    }
  }, [patientId, dispatch, patients.length, patient, isSecretary]);

  if (isSecretary) return null;

  return (
    <div className="h-full w-full overflow-y-auto px-4 pt-0 scrollbar-hide">
      <div className="flex gap-6 min-h-full">
        <PatientHistoryCard
          patient={patient}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          appointmentCount={appointmentCount}
          t={t}
        />
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="pb-4 flex-1">
            {activeTab === 'history' && (
              <PatientHistorySection patientId={patientId} patient={patient} showToast={showToast} t={t} />
            )}
            {activeTab === 'appointments' && (
              <PatientHistoryAppointments
                patientId={patientId}
                showToast={showToast}
                t={t}
                onAppointmentsLoaded={setAppointmentCount}
              />
            )}
            {activeTab === 'medications' && (
              <PatientHistoryMedications patientId={patientId} showToast={showToast} t={t} />
            )}
          </div>
        </div>
      </div>

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
