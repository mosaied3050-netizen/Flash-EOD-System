import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Printer, RefreshCw } from 'lucide-react';
import type { BusinessSettings, DateRangePreset, TransactionRecord } from '../types';
import {
  computeDailyTrends,
  computeLedgerTotals,
  computeRepSummaries,
  filterTransactions,
  formatMoney,
  formatNumber,
  transactionsToCsv,
} from '../utils/ledger';

interface DashboardViewProps {
  records: TransactionRecord[];
  isLoading: boolean;
  settings: BusinessSettings;
  repOptions: string[];
  onGoToEntry: () => void;
  onRefresh: () => void;
  hasReceiptOpen?: boolean;
}

const DATE_PRESETS: Array<{ id: DateRangePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom' },
];

const PAYMENT_COLORS = {
  cash: '#22D3EE',       // Cyan
  visa: '#C084FC',       // Neon Purple
  installment: '#FB923C', // Neon Orange
};

export function DashboardView({
  records,
  isLoading,
  settings,
  repOptions,
  onGoToEntry,
  onRefresh,
  hasReceiptOpen = false,
}: DashboardViewProps) {
  const [datePreset, setDatePreset] = useState<DateRangePreset>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [repFilter, setRepFilter] = useState('all');
  const [lv3Filter, setLv3Filter] = useState<'all' | 'lv3' | 'standard'>('all');
  const [inputFilter, setInputFilter] = useState<'all' | 'service_order' | 'part_sale' | 'screen_protector'>('all');

  const filtered = useMemo(
    () =>
      filterTransactions(records, {
        datePreset,
        customStart,
        customEnd,
        rep: repFilter,
        lv3: lv3Filter,
        inputType: inputFilter,
      }),
    [records, datePreset, customStart, customEnd, repFilter, lv3Filter, inputFilter]
  );

  const totals = useMemo(() => computeLedgerTotals(filtered), [filtered]);
  const repSummaries = useMemo(() => computeRepSummaries(filtered), [filtered]);
  const dailyTrends = useMemo(() => computeDailyTrends(filtered), [filtered]);

  const paymentMix = useMemo(
    () =>
      [
        { name: 'Cash', value: totals.cash, color: PAYMENT_COLORS.cash },
        { name: 'Visa', value: totals.visa, color: PAYMENT_COLORS.visa },
        { name: 'Installment', value: totals.installment, color: PAYMENT_COLORS.installment },
      ].filter((item) => item.value > 0),
    [totals.cash, totals.visa, totals.installment]
  );

  const lv3SharePct =
    totals.count > 0 ? Math.round((totals.lv3Count / totals.count) * 100) : 0;

  const categoryBreakdown = [
    { label: 'Service Order', count: totals.serviceOrderCount, bar: 'bg-cyan-400' },
    { label: 'Part Sale', count: totals.partSaleCount, bar: 'bg-purple-400' },
    { label: 'Screen Protector', count: totals.screenProtectorCount, bar: 'bg-sky-300' },
  ];
  const maxCatCount = Math.max(1, ...categoryBreakdown.map((c) => c.count));

  const handleExportCsv = () => {
    const csv = transactionsToCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `k-electronics-eod-summary-${datePreset}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading && records.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-12 bg-[#1c1f24] border border-zinc-800 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 bg-[#1c1f24] border border-zinc-800 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 bg-[#1c1f24] border border-zinc-800 rounded-xl" />
          <div className="h-80 bg-[#1c1f24] border border-zinc-800 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Filter bar */}
      <div className="bg-[#1c1f24] border border-zinc-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#121417] border border-zinc-800 rounded-lg" role="group" aria-label="Date range">
            {DATE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setDatePreset(preset.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  datePreset === preset.id
                    ? 'bg-cyan-400 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {datePreset === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                aria-label="Start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 border border-zinc-700 rounded-md font-mono text-xs bg-[#121417] text-white"
              />
              <span className="text-zinc-500">to</span>
              <input
                type="date"
                aria-label="End date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 border border-zinc-700 rounded-md font-mono text-xs bg-[#121417] text-white"
              />
            </div>
          )}

          <select
            aria-label="Filter by rep"
            value={repFilter}
            onChange={(e) => setRepFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-700 rounded-lg bg-[#121417] text-zinc-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <option value="all">All Reps</option>
            {repOptions.map((rep) => (
              <option key={rep} value={rep}>
                {rep}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by service level"
            value={lv3Filter}
            onChange={(e) => setLv3Filter(e.target.value as 'all' | 'lv3' | 'standard')}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-700 rounded-lg bg-[#121417] text-zinc-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <option value="all">All Levels</option>
            <option value="lv3">Lv3 Only</option>
            <option value="standard">Standard Only</option>
          </select>

          <select
            aria-label="Filter by input type"
            value={inputFilter}
            onChange={(e) =>
              setInputFilter(
                e.target.value as 'all' | 'service_order' | 'part_sale' | 'screen_protector'
              )
            }
            className="px-3 py-1.5 text-xs font-medium border border-zinc-700 rounded-lg bg-[#121417] text-zinc-200 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            <option value="all">All Types</option>
            <option value="service_order">Service Orders</option>
            <option value="part_sale">Part Sales</option>
            <option value="screen_protector">Screen Protectors</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh dashboard data"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* Empty state if sheet has no matching records */}
      {filtered.length === 0 ? (
        <div className="bg-[#1c1f24] border border-zinc-800 rounded-xl py-16 px-6 text-center">
          <h2 className="text-lg font-semibold text-white">
            {records.length === 0
              ? 'No transactions recorded yet'
              : 'No transactions match these filters'}
          </h2>
          <p className="text-sm text-zinc-400 mt-1.5 max-w-md mx-auto">
            {records.length === 0
              ? 'Submit your first End of Day transaction to start tracking Order Value, Actual Cash per rep, and daily revenue trends.'
              : 'Try expanding the date range or resetting the rep and service level filters.'}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDatePreset('all');
                  setRepFilter('all');
                  setLv3Filter('all');
                  setInputFilter('all');
                }}
                className="px-4 py-2 text-sm font-medium text-zinc-200 border border-zinc-700 rounded-lg hover:bg-zinc-800"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={onGoToEntry}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-zinc-950 bg-cyan-400 rounded-lg hover:bg-cyan-300"
            >
              <Plus className="w-4 h-4" />
              Log First Entry
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="bg-[#1c1f24] border border-zinc-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-800">
            <div className="p-5">
              <p className="text-xs font-medium text-purple-300">Total Order Value</p>
              <p className="text-2xl font-bold font-mono text-white mt-1.5 tabular-nums">
                {formatMoney(totals.orderValue, settings.currency)}
              </p>
              <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                {totals.count} {totals.count === 1 ? 'transaction' : 'transactions'}
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-cyan-300">Actual Cash Collected</p>
              <p
                className={`text-2xl font-bold font-mono mt-1.5 tabular-nums ${
                  totals.actualCash < 0 ? 'text-red-400' : 'text-cyan-300'
                }`}
              >
                {formatMoney(totals.actualCash, settings.currency)}
              </p>
              <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                Cash {formatNumber(totals.cash)} · Deposit {formatNumber(totals.deposit)}
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-yellow-300">Visa & Installment</p>
              <p className="text-2xl font-bold font-mono text-white mt-1.5 tabular-nums">
                {formatMoney(totals.visa + totals.installment, settings.currency)}
              </p>
              <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                Visa {formatNumber(totals.visa)} · Inst {formatNumber(totals.installment)}
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-orange-300">Lv3 Service Share</p>
              <p className="text-2xl font-bold font-mono text-white mt-1.5 tabular-nums">
                {lv3SharePct}%
              </p>
              <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                {totals.lv3Count} Lv3 · {totals.standardCount} Standard
              </p>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Daily Revenue Trend */}
            <div className="lg:col-span-8 bg-[#1c1f24] border border-zinc-800 rounded-xl p-6 flex flex-col">
              <div className="flex items-baseline justify-between gap-4 mb-5">
                <div>
                  <h2 className="text-base font-semibold text-white">Daily Revenue Trend</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Stacked breakdown of Cash, Visa, and Installment
                  </p>
                </div>
                <span className="text-xs font-mono text-sky-300 tabular-nums">
                  {dailyTrends.length} {dailyTrends.length === 1 ? 'day' : 'days'}
                </span>
              </div>

              <div className="flex-1 min-h-[280px] w-full">
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={dailyTrends} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#a1a1aa', fontFamily: 'IBM Plex Mono' }}
                      axisLine={{ stroke: '#3f3f46' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#a1a1aa', fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                      width={60}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#181b20',
                        border: '1px solid #3f3f46',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#f4f4f5',
                        fontFamily: 'IBM Plex Mono',
                      }}
                      formatter={(value) => formatMoney(Number(value ?? 0), settings.currency)}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px', color: '#e4e4e7' }} />
                    <Bar dataKey="cash" name="Cash" stackId="a" fill={PAYMENT_COLORS.cash} />
                    <Bar dataKey="visa" name="Visa" stackId="a" fill={PAYMENT_COLORS.visa} />
                    <Bar dataKey="installment" name="Installment" stackId="a" fill={PAYMENT_COLORS.installment} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Payment Mix Donut */}
            <div className="lg:col-span-4 bg-[#1c1f24] border border-zinc-800 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">Payment Method Mix</h2>
                <p className="text-xs text-zinc-400 mt-0.5">Share of Order Value after service</p>
              </div>

              {paymentMix.length > 0 ? (
                <>
                  <div className="h-[200px] w-full my-2">
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie
                          data={paymentMix}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={82}
                          paddingAngle={2}
                        >
                          {paymentMix.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#181b20',
                            border: '1px solid #3f3f46',
                            borderRadius: '8px',
                            fontSize: '12px',
                            color: '#f4f4f5',
                            fontFamily: 'IBM Plex Mono',
                          }}
                          formatter={(value) => formatMoney(Number(value ?? 0), settings.currency)}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-zinc-800 text-xs tabular-nums">
                    {[
                      { label: 'Cash', value: totals.cash, color: PAYMENT_COLORS.cash },
                      { label: 'Visa', value: totals.visa, color: PAYMENT_COLORS.visa },
                      { label: 'Installment', value: totals.installment, color: PAYMENT_COLORS.installment },
                    ].map((row) => {
                      const pct =
                        totals.orderValue > 0
                          ? Math.round((row.value / totals.orderValue) * 100)
                          : 0;
                      return (
                        <div key={row.label} className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-zinc-300">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: row.color }}
                              aria-hidden="true"
                            />
                            <span>{row.label}</span>
                          </div>
                          <span className="font-mono font-medium text-white">
                            {formatNumber(row.value)} ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="text-sm text-zinc-400 my-auto text-center py-8">
                  All filtered entries have zero order value.
                </p>
              )}
            </div>
          </div>

          {/* Rep Cash Reconciliation Table (printable white/black surface) + Category Mix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div
              id={hasReceiptOpen ? undefined : 'print-root'}
              className="lg:col-span-8 bg-[#1c1f24] border border-zinc-800 rounded-xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Actual Cash Collected by Rep
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Actual Cash = Cash − Deposit · {settings.currency}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Summary
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-[#14171c] border-b border-zinc-800 text-xs font-medium text-zinc-400">
                    <tr>
                      <th className="py-2.5 px-4 whitespace-nowrap">Rep</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Count</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Cash</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Deposit</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap text-cyan-300">
                        Actual Cash
                      </th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Visa</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Inst.</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">Order Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80 font-mono text-xs tabular-nums">
                    {repSummaries.map((rep) => (
                      <tr key={rep.rep} className="hover:bg-zinc-800/40">
                        <td className="py-3 px-4 font-sans font-medium text-white whitespace-nowrap">
                          {rep.rep}
                        </td>
                        <td className="py-3 px-3 text-right text-zinc-300">{rep.count}</td>
                        <td className="py-3 px-3 text-right text-zinc-200">
                          {formatNumber(rep.cash)}
                        </td>
                        <td className="py-3 px-3 text-right text-yellow-300">
                          {formatNumber(rep.deposit)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-semibold ${
                            rep.actualCash < 0 ? 'text-red-400' : 'text-cyan-300'
                          }`}
                        >
                          {formatNumber(rep.actualCash)}
                        </td>
                        <td className="py-3 px-3 text-right text-purple-300">
                          {formatNumber(rep.visa)}
                        </td>
                        <td className="py-3 px-3 text-right text-orange-300">
                          {formatNumber(rep.installment)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-white">
                          {formatNumber(rep.orderValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#14171c] border-t border-zinc-700 font-mono text-xs font-semibold tabular-nums">
                    <tr>
                      <td className="py-3 px-4 font-sans text-white">Total</td>
                      <td className="py-3 px-3 text-right text-white">{totals.count}</td>
                      <td className="py-3 px-3 text-right text-white">
                        {formatNumber(totals.cash)}
                      </td>
                      <td className="py-3 px-3 text-right text-yellow-300">
                        {formatNumber(totals.deposit)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right ${
                          totals.actualCash < 0 ? 'text-red-400' : 'text-cyan-300'
                        }`}
                      >
                        {formatNumber(totals.actualCash)}
                      </td>
                      <td className="py-3 px-3 text-right text-purple-300">
                        {formatNumber(totals.visa)}
                      </td>
                      <td className="py-3 px-3 text-right text-orange-300">
                        {formatNumber(totals.installment)}
                      </td>
                      <td className="py-3 px-4 text-right text-white">
                        {formatNumber(totals.orderValue)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Category & Service Level breakdown */}
            <div className="lg:col-span-4 bg-[#1c1f24] border border-zinc-800 rounded-xl p-6 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-white">Input Types</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Transactions grouped by Service Order, Part Sale, and Screen Protector
                </p>
                <div className="mt-4 space-y-3.5">
                  {categoryBreakdown.map((item) => (
                    <div key={item.label}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-zinc-300 font-medium">{item.label}</span>
                        <span className="font-mono text-white tabular-nums">{item.count}</span>
                      </div>
                      <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${item.bar} rounded-full transition-all`}
                          style={{ width: `${Math.round((item.count / maxCatCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-5 border-t border-zinc-800">
                <h2 className="text-base font-semibold text-white">Revenue by Service Level</h2>
                <div className="mt-3 space-y-2.5 text-sm tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Lv3 ({totals.lv3Count})</span>
                    <span className="font-mono font-semibold text-orange-300">
                      {formatMoney(totals.lv3Revenue, settings.currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Standard ({totals.standardCount})</span>
                    <span className="font-mono font-semibold text-white">
                      {formatMoney(totals.standardRevenue, settings.currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
