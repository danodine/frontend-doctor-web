// src/pages/Dashboard/SecretaryStatistics.jsx
import React, { useEffect, useState, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchSecretaryStatistics } from "../../redux/slices/statisticsSlice";
import StatCard from "../../components/charts/StatCard";
import ChartCard from "../../components/charts/ChartCard";
import StatusPieChart from "../../components/charts/StatusPieChart";
import PaymentMethodPieChart from "../../components/charts/PaymentMethodPieChart";
import BarChart from "../../components/charts/BarChart";
import Toast, { useToast } from "../../components/ui/Toast";
import { useTranslation } from "../../hooks/useTranslation";

export default function SecretaryStatistics() {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const s = t.statistics || {};
  const { toast, hideToast } = useToast();
  const { secretaryStats, loading, error } = useSelector((state) => state.statistics);
  const [dateRange] = useState({ startDate: null, endDate: null });

  useEffect(() => {
    dispatch(fetchSecretaryStatistics(dateRange));
  }, [dispatch, dateRange.startDate, dateRange.endDate]);

  // Prepare data for charts
  const statusData = useMemo(() => {
    if (!secretaryStats?.appointments?.allTime) return {};
    return {
      completed: secretaryStats.appointments.allTime.completed || 0,
      cancelled: secretaryStats.appointments.allTime.cancelled || 0,
    };
  }, [secretaryStats]);

  const timePeriodData = useMemo(() => {
    if (!secretaryStats?.appointments) return [];
    return [
      { name: s.today, value: secretaryStats.appointments.today?.total || 0 },
      { name: s.thisWeek, value: secretaryStats.appointments.thisWeek?.total || 0 },
      { name: s.thisMonth, value: secretaryStats.appointments.thisMonth?.total || 0 },
      { name: s.total, value: secretaryStats.appointments.allTime?.total || 0 },
    ];
  }, [secretaryStats, s.today, s.thisWeek, s.thisMonth, s.total]);

  const paymentMethodData = useMemo(() => {
    const by = secretaryStats?.appointments?.allTime?.byPaymentMethod;
    if (!by || typeof by !== "object") return null;
    return {
      card: Number(by.card) || 0,
      cash: Number(by.cash) || 0,
      transfer: Number(by.transfer) || 0,
      other: Number(by.other) || 0,
    };
  }, [secretaryStats]);

  const paymentMethodLabels = useMemo(
    () => (s.card != null ? { card: s.card, cash: s.cash, transfer: s.transfer, other: s.other } : {}),
    [s.card, s.cash, s.transfer, s.other]
  );

  if (loading && !secretaryStats) {
    return (
      <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
        <div className="flex items-center justify-center h-64">
          <div className="text-sm" style={{ color: "#555" }}>
            {s.loadingStats}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
        <div className="rounded-2xl bg-red-50 p-4 text-sm" style={{ color: "#991b1b" }}>
          {s.errorLoading} {error}
        </div>
      </div>
    );
  }

  const stats = secretaryStats || {};
  const appointments = stats.appointments || {};

  return (
    <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
      {/* Header */}
      <div className="sticky top-0 z-10 mb-6 rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full">
        <h1 className="text-xl sm:text-2xl font-bold" style={{ color: "#1C1C1E" }}>
          {s.title}
        </h1>
        <p className="text-sm mt-1" style={{ color: "#555" }}>
          {s.secretarySubtitle}
        </p>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <StatCard
          title={s.totalAppointments}
          value={appointments.allTime?.total || 0}
          subtitle={s.totalAppointmentsAllDoctors}
        />
        <StatCard
          title={s.appointmentsThisMonth}
          value={appointments.thisMonth?.total || 0}
        />
        <StatCard
          title={s.completedAppointments}
          value={appointments.allTime?.completed || 0}
        />
        <StatCard
          title={s.createdByYou}
          value={appointments.createdBySecretary || 0}
          subtitle={s.createdByYouSubtitle}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 mb-6">
        {/* Status Distribution Pie Chart */}
        <ChartCard title={s.statusDistribution} subtitle={s.completedVsCancelled}>
          <StatusPieChart data={statusData} />
        </ChartCard>

        {/* Time Period Comparison */}
        <ChartCard title={s.appointmentsByPeriodTitle} subtitle={s.periodComparisonSubtitle}>
          <BarChart
            data={timePeriodData}
            dataKey="value"
            xKey="name"
            colors={["#70C1E3"]}
          />
        </ChartCard>
      </div>

      {/* Payment by method */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 mb-6">
        <ChartCard title={s.paymentsByMethod} subtitle={s.paymentByMethodSubtitle}>
          <PaymentMethodPieChart
            data={paymentMethodData}
            labels={paymentMethodLabels}
            emptyMessage={s.noPaymentData}
          />
        </ChartCard>
      </div>

      {/* Detailed Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <StatCard
          title={s.todayLabel}
          value={appointments.today?.total || 0}
        />
        <StatCard
          title="Citas Esta Semana"
          value={appointments.thisWeek?.total || 0}
        />
        <StatCard
          title="Citas Próximas"
          value={appointments.upcoming?.total || 0}
        />
        <StatCard
          title="Doctores Asociados"
          value={stats.doctors?.total || 0}
        />
      </div>

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
