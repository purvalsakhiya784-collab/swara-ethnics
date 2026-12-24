import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Download } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/formatters';

export default function AdminAnalyticsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [range, setRange] = useState('30d');

  const loadAnalytics = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (!data) setLoading(true);
    try {
      const res = await api.get('/admin/dashboard', { params: { range } });
      setData(res.data);
      setLastUpdated(new Date());
      if (isManual) showToast('Analytics refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load analytics'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  const exportCsv = () => {
    const rows = data?.charts?.monthlySales || [];
    const csv = ['Period,Orders,VerifiedRevenue', ...rows.map((r) => `${r.label},${r.orders},${r.revenue}`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swara-ethnics-sales-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminLayout
      title="Analytics & Reports"
      subtitle="Monthly, yearly, and category-wise sales performance"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <AdminRefreshButton
            onRefresh={() => loadAnalytics({ isManual: true })}
            refreshing={refreshing}
            lastUpdated={lastUpdated}
          />
          <button
            type="button"
            onClick={exportCsv}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      }
    >
      <div className="flex flex-wrap gap-2 mb-5">
        {[
          { key: '7d', label: '7 Days' },
          { key: '30d', label: '30 Days' },
          { key: '90d', label: '90 Days' },
          { key: 'year', label: 'This Year' },
        ].map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setRange(r.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
              range === r.key ? 'bg-[#8B1E3F] text-white' : 'bg-white border text-stone-700'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-72 bg-white rounded-2xl animate-pulse border" />
      ) : !data ? null : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-amber-200/70 p-5">
            <h2 className="font-display text-lg font-bold text-[#8B1E3F] mb-3">
              Monthly Revenue
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.charts?.monthlySales || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1e9da" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatINR(val)} />
                  <Line type="monotone" dataKey="revenue" stroke="#8B1E3F" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-amber-200/70 p-5">
            <h2 className="font-display text-lg font-bold text-[#8B1E3F] mb-3">
              Category Revenue
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts?.categorySales || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1e9da" />
                  <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatINR(val)} />
                  <Bar dataKey="revenue" fill="#D97706" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
