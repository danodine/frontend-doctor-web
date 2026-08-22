// src/pages/Dashboard/DoctorStatistics.jsx
import React, { useEffect, useState, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchDoctorStatistics } from "../../redux/slices/statisticsSlice";
import StatCard from "../../components/charts/StatCard";
import ChartCard from "../../components/charts/ChartCard";
import StatusPieChart from "../../components/charts/StatusPieChart";
import PaymentMethodPieChart from "../../components/charts/PaymentMethodPieChart";
import BarChart from "../../components/charts/BarChart";
import ProgressBar from "../../components/charts/ProgressBar";
import Toast, { useToast } from "../../components/ui/Toast";
import { useTranslation } from "../../hooks/useTranslation";

export default function DoctorStatistics() {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const s = t.statistics || {};
  const { toast, hideToast } = useToast();
  const { doctorStats, loading, error } = useSelector((state) => state.statistics);
  const [dateRange] = useState({ startDate: null, endDate: null });

  useEffect(() => {
    dispatch(fetchDoctorStatistics(dateRange));
  }, [dispatch, dateRange.startDate, dateRange.endDate]);

  // Prepare data for charts
  const statusData = useMemo(() => {
    if (!doctorStats?.appointments?.allTime?.byStatus) return {};
    const byStatus = doctorStats.appointments.allTime.byStatus;
    
    // Debug: Log the raw byStatus data to see what we're working with
    
    // Ensure cancelled is included - it might be in cancelledBreakdown or as a total
    const statusData = { ...byStatus };
    
    // Calculate cancelled from all possible sources
    // 1. Direct "cancelled" field (if appointments have status "cancelled")
    // 2. cancelledBreakdown (sum of all cancellation types)
    // Use whichever is greater or available
    let totalCancelled = 0;
    
    // First, check direct cancelled field
    if (byStatus.cancelled !== undefined && byStatus.cancelled !== null) {
      totalCancelled = Number(byStatus.cancelled) || 0;
    }
    
    // Then, check breakdown and use the larger value
    if (byStatus.cancelledBreakdown) {
      const breakdown = byStatus.cancelledBreakdown;
      const breakdownTotal = 
        (Number(breakdown.byPatient) || 0) +
        (Number(breakdown.byDoctor) || 0) +
        (Number(breakdown.bySecretary) || 0) +
        (Number(breakdown.byClinic) || 0);
      
      
      // Use the larger value (breakdown is usually more accurate, but direct field might include appointments with just "cancelled" status)
      totalCancelled = Math.max(totalCancelled, breakdownTotal);
    }
    
    statusData.cancelled = totalCancelled;
    
    // Remove cancelledBreakdown from statusData as it's not a status itself
    delete statusData.cancelledBreakdown;
    
    
    return statusData;
  }, [doctorStats]);

  const timePeriodData = useMemo(() => {
    if (!doctorStats?.appointments) return [];
    return [
      { name: s.today, value: doctorStats.appointments.today?.total || 0 },
      { name: s.thisWeek, value: doctorStats.appointments.thisWeek?.total || 0 },
      { name: s.thisMonth, value: doctorStats.appointments.thisMonth?.total || 0 },
      { name: s.total, value: doctorStats.appointments.allTime?.total || 0 },
    ];
  }, [doctorStats, s.today, s.thisWeek, s.thisMonth, s.total]);

  const trendsData = useMemo(() => {
    if (!doctorStats?.appointments?.trends) return [];
    const trends = doctorStats.appointments.trends;
    return [
      {
        name: s.lastMonth,
        value: trends.thisMonthVsLastMonth?.lastMonth || 0,
      },
      {
        name: s.thisMonth,
        value: trends.thisMonthVsLastMonth?.thisMonth || 0,
      },
    ];
  }, [doctorStats, s.lastMonth, s.thisMonth]);

  const ratesData = useMemo(() => {
    if (!doctorStats?.appointments?.allTime?.rates) return [];
    const rates = doctorStats.appointments.allTime.rates;
    return [
      { name: s.completionRateLabel, value: parseFloat(rates.completionRate || 0) },
      { name: s.cancellationRateLabel, value: parseFloat(rates.cancellationRate || 0) },
      { name: s.noShowRateLabel, value: parseFloat(rates.noShowRate || 0) },
      { name: s.showUpRateLabel, value: parseFloat(rates.showUpRate || 0) },
    ];
  }, [doctorStats, s.completionRateLabel, s.cancellationRateLabel, s.noShowRateLabel, s.showUpRateLabel]);

  const paymentMethodData = useMemo(() => {
    const by = doctorStats?.appointments?.allTime?.byPaymentMethod;
    if (!by || typeof by !== "object") return null;
    return {
      card: Number(by.card) || 0,
      cash: Number(by.cash) || 0,
      transfer: Number(by.transfer) || 0,
      other: Number(by.other) || 0,
    };
  }, [doctorStats]);

  const paymentMethodLabels = useMemo(
    () => (s.card != null ? { card: s.card, cash: s.cash, transfer: s.transfer, other: s.other } : {}),
    [s.card, s.cash, s.transfer, s.other]
  );

  if (loading && !doctorStats) {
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

  const stats = doctorStats || {};
  const appointments = stats.appointments || {};
  const patients = stats.patients || {};

  return (
    <div className="w-full h-full overflow-y-auto px-2 sm:px-4 pt-0 scrollbar-hide">
      {/* Header */}
      <div className="sticky top-0 z-10 mb-6 rounded-2xl bg-white/90 p-4 sm:p-6 shadow-sm w-full">
        <h1 className="text-xl sm:text-2xl font-bold" style={{ color: "#1C1C1E" }}>
          {s.title}
        </h1>
        <p className="text-sm mt-1" style={{ color: "#555" }}>
          {s.doctorSubtitle}
        </p>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <StatCard
          title={s.totalAppointments}
          value={appointments.allTime?.total || 0}
          subtitle={s.allAppointments}
        />
        <StatCard
          title={s.appointmentsThisMonth}
          value={appointments.thisMonth?.total || 0}
          subtitle={`${appointments.trends?.monthOverMonthChange > 0 ? "+" : ""}${appointments.trends?.monthOverMonthChange || 0}% vs ${s.lastMonth}`}
          trend={appointments.trends?.monthOverMonthChange > 0 ? "up" : appointments.trends?.monthOverMonthChange < 0 ? "down" : null}
          trendValue={appointments.trends?.monthOverMonthChange ? `${Math.abs(appointments.trends.monthOverMonthChange).toFixed(1)}%` : null}
        />
        <StatCard
          title={s.completedAppointments}
          value={appointments.allTime?.byStatus?.completed || 0}
          subtitle={`${appointments.allTime?.rates?.completionRate || 0}% ${s.completionRate}`}
        />
        <StatCard
          title={s.totalPatients}
          value={patients.total || 0}
          subtitle={`${patients.new?.thisMonth || 0} ${s.newThisMonth}`}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 mb-6">
        {/* Status Distribution Pie Chart */}
        <ChartCard title={s.appointmentsByStatus} subtitle={s.distributionByStatus}>
          <StatusPieChart data={statusData} />
        </ChartCard>

        {/* Time Period Comparison */}
        <ChartCard title={s.appointmentsByPeriod} subtitle={s.periodComparison}>
          <BarChart
            data={timePeriodData}
            dataKey="value"
            xKey="name"
            colors={["#70C1E3"]}
            legendLabel={s.appointments}
            hideLegend={true}
          />
        </ChartCard>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 mb-6">
        {/* Trends Comparison */}
        <ChartCard title={s.trends} subtitle={s.trendsSubtitle}>
          <BarChart
            data={trendsData}
            dataKey="value"
            xKey="name"
            colors={["#70C1E3", "#34B233"]}
            legendLabel={s.appointments}
            hideLegend={true}
          />
        </ChartCard>

        {/* Rates */}
        <ChartCard title={s.performanceRates} subtitle={s.performanceSubtitle}>
          <div className="space-y-4">
            {ratesData.map((rate, index) => (
              <ProgressBar
                key={rate.name}
                label={rate.name}
                value={rate.value}
                max={100}
                color={
                  index === 0 || index === 3 ? "#34B233" : index === 1 || index === 2 ? "#991b1b" : "#70C1E3"
                }
              />
            ))}
          </div>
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
      <div className="grid grid-cols-1 gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3 mb-6">
        <StatCard
          title={s.pendingAppointments}
          value={appointments.allTime?.byStatus?.pending || 0}
        />
        <StatCard
          title={s.confirmedAppointments}
          value={appointments.allTime?.byStatus?.confirmed || 0}
        />
        <StatCard
          title={s.cancelledAppointments}
          value={
            appointments.allTime?.byStatus?.cancelled ||
            (appointments.allTime?.byStatus?.cancelledBreakdown
              ? (appointments.allTime.byStatus.cancelledBreakdown.byPatient || 0) +
                (appointments.allTime.byStatus.cancelledBreakdown.byDoctor || 0) +
                (appointments.allTime.byStatus.cancelledBreakdown.bySecretary || 0) +
                (appointments.allTime.byStatus.cancelledBreakdown.byClinic || 0)
              : 0)
          }
        />
        <StatCard
          title={s.noShow}
          value={appointments.allTime?.byStatus?.noShow || 0}
        />
        <StatCard
          title={s.upcomingAppointments}
          value={appointments.upcoming?.total || 0}
        />
        <StatCard
          title={s.pastAppointments}
          value={appointments.past?.total || 0}
        />
      </div>

      {/* Patient Stats */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 sm:grid-cols-3 mb-6">
        <StatCard
          title={s.newPatientsToday}
          value={patients.new?.today || 0}
        />
        <StatCard
          title={s.newPatientsThisWeek}
          value={patients.new?.thisWeek || 0}
        />
        <StatCard
          title={s.returningPatients}
          value={patients.returning || 0}
        />
      </div>

      <Toast toast={toast} onClose={hideToast} />
    </div>
  );
}
