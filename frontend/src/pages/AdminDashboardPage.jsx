import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  Users,
  IndianRupee,
  Heart,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Shirt,
  TrendingUp,
  TrendingDown,
  Search,
  Eye,
  X,
  Activity,
  ExternalLink,
  Repeat,
  UserPlus,
  MousePointerClick,
  ShoppingCart,
  Percent,
  Globe,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import { formatINR, formatDateDDMMYYYY, resolveImageUrl } from '../utils/formatters';

const DATE_RANGES = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: '90d', label: 'Last 90 Days' },
  { key: 'year', label: 'This Year' },
  { key: 'custom', label: 'Custom' },
];

const CHART_COLORS = ['#8B1E3F', '#D97706', '#0F766E', '#BE185D', '#15803D', '#7C2D12'];

export default function AdminDashboardPage() {
  const { showToast } = useToast();
  const { fetchUnreadCount, latestAdminNotification } = useNotifications();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [range, setRange] = useState('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [salesGranularity, setSalesGranularity] = useState('daily'); // daily | weekly | monthly | yearly

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('All');
  const [orderSort, setOrderSort] = useState('newest');
  const [orderPage, setOrderPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const loadDashboard = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (!data) setLoading(true);
    try {
      const params = { range };
      if (range === 'custom' && customStart) params.startDate = customStart;
      if (range === 'custom' && customEnd) params.endDate = customEnd;
      const [res] = await Promise.all([
        api.get('/admin/dashboard', { params }),
        fetchUnreadCount(),
      ]);
      setData(res.data);
      setLastUpdated(new Date());
      if (isManual) showToast('Dashboard data refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load dashboard'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (range !== 'custom' || (customStart && customEnd)) {
      loadDashboard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, customStart, customEnd]);

  useEffect(() => {
    if (latestAdminNotification) {
      loadDashboard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestAdminNotification]);

  const activeSalesSeries = useMemo(() => {
    if (!data?.charts) return [];
    if (salesGranularity === 'weekly') return data.charts.weeklySales || [];
    if (salesGranularity === 'monthly') return data.charts.monthlySales || [];
    if (salesGranularity === 'yearly') return data.charts.yearlySales || [];
    return data.charts.dailySales || [];
  }, [data, salesGranularity]);

  const filteredOrders = useMemo(() => {
    const list = data?.recentOrders || [];
    const q = orderSearch.trim().toLowerCase();
    const filtered = list.filter((o) => {
      if (orderStatusFilter !== 'All' && o.orderStatus !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        (o.orderId || '').toLowerCase().includes(q) ||
        (o.shippingAddress?.fullName || '').toLowerCase().includes(q)
      );
    });
    if (orderSort === 'amount_desc') {
      return [...filtered].sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0));
    }
    if (orderSort === 'amount_asc') {
      return [...filtered].sort((a, b) => (a.totalAmount || 0) - (b.totalAmount || 0));
    }
    return filtered;
  }, [data, orderSearch, orderStatusFilter, orderSort]);

  const pageSize = 6;
  const totalOrderPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const pagedOrders = filteredOrders.slice((orderPage - 1) * pageSize, orderPage * pageSize);

  const kpis = data?.kpis;

  const kpiCards = kpis
    ? [
        {
          label: 'Total Revenue',
          value: formatINR(kpis.totalRevenue),
          change: kpis.revenueChangePct,
          sub: `Period: ${formatINR(kpis.periodRevenue)} (verified paid)`,
          icon: IndianRupee,
          accent: 'text-[#8B1E3F] bg-rose-50',
        },
        {
          label: 'Total Orders',
          value: kpis.totalOrders,
          change: kpis.ordersChangePct,
          sub: `${kpis.deliveredOrders} delivered`,
          icon: ShoppingBag,
          accent: 'text-[#D97706] bg-amber-50',
        },
        {
          label: 'Total Customers',
          value: kpis.totalCustomers,
          change: kpis.customersChangePct,
          sub: 'Registered customers',
          icon: Users,
          accent: 'text-emerald-700 bg-emerald-50',
        },
        {
          label: 'Total Wishlist Items',
          value: kpis.totalWishlistItems,
          change: kpis.wishlistChangePct,
          sub: 'Saved by customers',
          icon: Heart,
          accent: 'text-pink-700 bg-pink-50',
        },
        {
          label: 'Pending Orders',
          value: kpis.pendingOrders,
          sub: 'Awaiting completion',
          icon: Clock,
          accent: 'text-amber-700 bg-amber-50',
        },
        {
          label: 'Delivered Orders',
          value: kpis.deliveredOrders,
          sub: 'Successfully fulfilled',
          icon: CheckCircle2,
          accent: 'text-emerald-700 bg-emerald-50',
        },
        {
          label: 'Low Stock Products',
          value: kpis.lowStockProducts,
          sub: 'Variants with stock ≤ 2',
          icon: AlertTriangle,
          accent: 'text-red-700 bg-red-50',
        },
        {
          label: 'Total Active Products',
          value: kpis.totalActiveProducts,
          sub: 'Live on storefront',
          icon: Shirt,
          accent: 'text-[#8B1E3F] bg-rose-50',
        },
      ]
    : [];

  return (
    <AdminLayout
      title="Swara Ethnics Dashboard"
      subtitle="Girls Kids Ethnic Wear (1–12 Years) • Live Store Analytics & Operations"
      actions={
        <AdminRefreshButton
          onRefresh={() => loadDashboard({ isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      {/* Date Range Filter Bar */}
      <div className="bg-white rounded-2xl border border-amber-200/80 p-3.5 mb-6 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {DATE_RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                range === r.key
                  ? 'bg-[#8B1E3F] text-white shadow-xs'
                  : 'bg-[#FAF8F5] text-stone-700 hover:bg-amber-50'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 border border-stone-300 rounded-lg"
            />
            <span className="text-stone-400">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 border border-stone-300 rounded-lg"
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="h-28 bg-white rounded-2xl animate-pulse border" />
          ))}
        </div>
      ) : !data ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-red-200 text-red-600">
          Unable to load dashboard metrics.
        </div>
      ) : (
        <div className="space-y-6">
          {/* 8 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="bg-white rounded-2xl p-5 border border-amber-200/70 shadow-xs hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      {card.label}
                    </span>
                    <span className={`p-2 rounded-xl ${card.accent}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <p className="text-2xl font-bold text-stone-900 tabular-nums">
                      {card.value}
                    </p>
                    {card.change !== undefined && (
                      <span
                        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          card.change >= 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {card.change >= 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {card.change >= 0 ? `+${card.change}%` : `${card.change}%`}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500 mt-1">{card.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Interactive Recharts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-amber-200/70 p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                    Revenue &amp; Sales Trends
                  </h2>
                  <p className="text-xs text-stone-500">
                    Verified paid orders only (excludes cancelled, returned, refunded)
                  </p>
                </div>
                <div className="inline-flex rounded-xl border border-stone-200 bg-[#FAF8F5] p-1 text-xs font-semibold">
                  {['daily', 'weekly', 'monthly', 'yearly'].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSalesGranularity(g)}
                      className={`px-2.5 py-1 rounded-lg capitalize transition-colors ${
                        salesGranularity === g
                          ? 'bg-[#8B1E3F] text-white'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {activeSalesSeries.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-sm text-stone-400">
                  No sales data in the selected range.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={activeSalesSeries}>
                      <defs>
                        <linearGradient id="swaraRev" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#8B1E3F" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#8B1E3F" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1e9da" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val, name) => (name === 'revenue' ? formatINR(val) : val)} />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#8B1E3F"
                        strokeWidth={2.5}
                        fill="url(#swaraRev)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 bg-white rounded-2xl border border-amber-200/70 p-5 shadow-xs">
              <h2 className="font-display text-lg font-bold text-[#8B1E3F] mb-1">
                Category-wise Sales
              </h2>
              <p className="text-xs text-stone-500 mb-4">Revenue share by ethnic category</p>
              {(data.charts?.categorySales || []).length === 0 ? (
                <div className="h-64 flex items-center justify-center text-sm text-stone-400">
                  No category sales data yet.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.charts.categorySales}
                        dataKey="revenue"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {data.charts.categorySales.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => formatINR(val)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Order Statistics Bar Chart + Top Selling Products */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-2xl border border-amber-200/70 p-5 shadow-xs">
              <h2 className="font-display text-lg font-bold text-[#8B1E3F] mb-1">
                Order Statistics
              </h2>
              <p className="text-xs text-stone-500 mb-4">Orders by status in selected range</p>
              {(data.charts?.orderStatistics || []).length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-stone-400">
                  No orders in selected range.
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.charts.orderStatistics}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1e9da" />
                      <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#D97706" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-amber-200/70 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                    Top Selling Products
                  </h2>
                  <p className="text-xs text-stone-500">Ranked by actual units sold</p>
                </div>
                <Link
                  to="/admin/products"
                  className="text-xs font-semibold text-[#8B1E3F] hover:underline"
                >
                  Manage Products
                </Link>
              </div>

              {(data.topSellingProducts || []).length === 0 ? (
                <p className="text-sm text-stone-400 py-10 text-center">
                  No product sales recorded yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.topSellingProducts.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-stone-200 bg-[#FAF8F5]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.image && (
                          <img
                            src={resolveImageUrl(item.image)}
                            alt={item.name}
                            className="w-12 h-14 rounded-lg object-cover border shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {item.name}
                          </p>
                          <p className="text-xs font-semibold text-[#8B1E3F]">
                            {formatINR(item.price)} • {item.soldQty} sold
                          </p>
                          {item.totalStock !== null && (
                            <span
                              className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                item.totalStock > 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-red-100 text-red-700'
                              }`}
                            >
                              {item.totalStock > 0 ? `${item.totalStock} in stock` : 'Out of stock'}
                            </span>
                          )}
                        </div>
                      </div>
                      {item.productId && (
                        <Link
                          to={`/product/${item.productId}`}
                          className="p-2 rounded-lg bg-white border border-stone-200 text-[#8B1E3F] hover:bg-amber-50 shrink-0"
                          title="View Product"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Orders Table + User Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-amber-200/70 p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                  Recent Orders
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => {
                        setOrderSearch(e.target.value);
                        setOrderPage(1);
                      }}
                      placeholder="Order ID or customer..."
                      className="pl-8 pr-3 py-1.5 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => {
                      setOrderStatusFilter(e.target.value);
                      setOrderPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="All">All Statuses</option>
                    {[
                      'Placed',
                      'Confirmed',
                      'Processing',
                      'Shipped',
                      'Out for Delivery',
                      'Delivered',
                      'Cancelled',
                      'Return Requested',
                      'Returned',
                      'Refunded',
                    ].map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <select
                    value={orderSort}
                    onChange={(e) => setOrderSort(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="newest">Newest</option>
                    <option value="amount_desc">Amount: High–Low</option>
                    <option value="amount_asc">Amount: Low–High</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#FAF8F5] text-stone-600 uppercase border-b border-stone-200">
                    <tr>
                      <th className="px-3 py-2.5">Order ID</th>
                      <th className="px-3 py-2.5">Customer</th>
                      <th className="px-3 py-2.5">Products</th>
                      <th className="px-3 py-2.5">Amount</th>
                      <th className="px-3 py-2.5">Payment</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {pagedOrders.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-stone-400">
                          No matching orders found.
                        </td>
                      </tr>
                    ) : (
                      pagedOrders.map((ord) => (
                        <tr key={ord._id} className="hover:bg-amber-50/30">
                          <td className="px-3 py-2.5 font-bold text-[#8B1E3F]">
                            {ord.orderId}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-stone-800">
                            {ord.shippingAddress?.fullName || 'Customer'}
                          </td>
                          <td className="px-3 py-2.5 text-stone-600 max-w-[160px] truncate">
                            {(ord.items || []).map((i) => i.name).join(', ')}
                          </td>
                          <td className="px-3 py-2.5 font-bold text-stone-900">
                            {formatINR(ord.totalAmount)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                ord.paymentStatus === 'Paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : ord.paymentStatus === 'Failed'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {ord.paymentStatus}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-stone-700">
                            {ord.orderStatus}
                          </td>
                          <td className="px-3 py-2.5 text-stone-500">
                            {formatDateDDMMYYYY(ord.createdAt)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(ord)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-[#8B1E3F] font-semibold"
                            >
                              <Eye className="w-3 h-3" /> View
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {totalOrderPages > 1 && (
                <div className="flex items-center justify-between pt-3 mt-3 border-t border-stone-100 text-xs">
                  <span className="text-stone-500">
                    Page {orderPage} of {totalOrderPages}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={orderPage <= 1}
                      onClick={() => setOrderPage((p) => p - 1)}
                      className="px-3 py-1 rounded-lg border disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={orderPage >= totalOrderPages}
                      onClick={() => setOrderPage((p) => p + 1)}
                      className="px-3 py-1 rounded-lg border disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* User Activity Feed */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-amber-200/70 p-5 shadow-xs">
              <div className="flex items-center gap-2 mb-4">
                <Activity className="w-4 h-4 text-[#D97706]" />
                <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                  Recent Activity
                </h2>
              </div>

              {(data.recentActivity || []).length === 0 ? (
                <p className="text-sm text-stone-400 py-8 text-center">
                  No recent activity yet.
                </p>
              ) : (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {data.recentActivity.map((act, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200/70"
                    >
                      <p className="text-xs font-semibold text-stone-800">{act.title}</p>
                      <div className="flex items-center justify-between text-[11px] text-stone-500 mt-1">
                        <span>{act.meta}</span>
                        <span>{formatDateDDMMYYYY(act.timestamp)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 1. Customer Retention Analytics */}
          <section className="bg-white rounded-3xl border border-amber-200/80 p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#D97706]">
                  Loyalty &amp; Lifetime Value
                </p>
                <h2 className="font-display text-xl font-bold text-[#8B1E3F]">
                  Customer Retention Analytics
                </h2>
                <p className="text-xs text-stone-500">
                  Calculated from verified paid orders (excludes cancelled, rejected &amp; refunded)
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#FCE4EC] text-[#8B1E3F] text-xs font-bold">
                Total Purchasing Customers:{' '}
                {data.retentionAnalytics?.kpis?.totalPurchasingCustomers || 0}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-amber-200/70 bg-[#FAF8F5] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-500">
                    First-time Customers
                  </span>
                  <UserPlus className="w-4 h-4 text-[#8B1E3F]" />
                </div>
                <p className="font-display text-2xl font-bold text-stone-900 mt-1.5">
                  {data.retentionAnalytics?.kpis?.firstTimeCustomers || 0}
                </p>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  First successful order in range
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/70 bg-[#FAF8F5] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-500">
                    Repeat Customers
                  </span>
                  <Repeat className="w-4 h-4 text-[#8B1E3F]" />
                </div>
                <p className="font-display text-2xl font-bold text-stone-900 mt-1.5">
                  {data.retentionAnalytics?.kpis?.repeatCustomers || 0}
                </p>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Unique customers with 2+ orders
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/70 bg-[#FAF8F5] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-500">
                    Repeat Purchase Rate
                  </span>
                  <Percent className="w-4 h-4 text-[#D97706]" />
                </div>
                <div className="flex items-baseline gap-2 mt-1.5">
                  <p className="font-display text-2xl font-bold text-[#8B1E3F]">
                    {data.retentionAnalytics?.kpis?.repeatPurchaseRate ?? 0}%
                  </p>
                  {typeof data.retentionAnalytics?.kpis?.repeatRateChangePct ===
                    'number' && (
                    <span
                      className={`text-[11px] font-bold ${
                        data.retentionAnalytics.kpis.repeatRateChangePct >= 0
                          ? 'text-emerald-700'
                          : 'text-red-600'
                      }`}
                    >
                      {data.retentionAnalytics.kpis.repeatRateChangePct >= 0 ? '+' : ''}
                      {data.retentionAnalytics.kpis.repeatRateChangePct}% vs prev
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Repeat / Purchasing Customers
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/70 bg-[#FCE4EC]/40 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-600">
                    Average Customer LTV
                  </span>
                  <IndianRupee className="w-4 h-4 text-[#8B1E3F]" />
                </div>
                <p className="font-display text-2xl font-bold text-[#8B1E3F] mt-1.5">
                  {formatINR(data.retentionAnalytics?.kpis?.averageClv || 0)}
                </p>
                <p className="text-[11px] text-stone-600 mt-0.5">
                  Lifetime Revenue:{' '}
                  <strong>
                    {formatINR(data.retentionAnalytics?.kpis?.totalLifetimeRevenue || 0)}
                  </strong>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 rounded-2xl border border-stone-200 p-4">
                <h3 className="font-display text-base font-bold text-[#8B1E3F] mb-1">
                  First-time vs Repeat Customers
                </h3>
                <p className="text-xs text-stone-500 mb-3">
                  Unique purchasing customers in selected range
                </p>
                {(data.retentionAnalytics?.kpis?.purchasingCustomers || 0) === 0 ? (
                  <div className="h-52 flex items-center justify-center text-xs text-stone-400">
                    No Data Available
                  </div>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.retentionAnalytics?.charts?.firstVsRepeat || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1e9da" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#8B1E3F" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 rounded-2xl border border-stone-200 p-4">
                <h3 className="font-display text-base font-bold text-[#8B1E3F] mb-1">
                  Customer Growth &amp; Repeat Purchase Trend
                </h3>
                <p className="text-xs text-stone-500 mb-3">
                  Daily first-time vs repeat customers
                </p>
                {(data.retentionAnalytics?.charts?.retentionTrend || []).length === 0 ? (
                  <div className="h-52 flex items-center justify-center text-xs text-stone-400">
                    No Data Available
                  </div>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.retentionAnalytics.charts.retentionTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1e9da" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="firstTime"
                          name="First-time"
                          stroke="#D97706"
                          fill="#FCE4EC"
                        />
                        <Area
                          type="monotone"
                          dataKey="repeat"
                          name="Repeat"
                          stroke="#8B1E3F"
                          fill="#EFA4BC"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 2. Store Performance Analytics */}
          <section className="bg-white rounded-3xl border border-amber-200/80 p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#D97706]">
                  First-Party Traffic &amp; Funnel
                </p>
                <h2 className="font-display text-xl font-bold text-[#8B1E3F]">
                  Store Performance Analytics
                </h2>
                <p className="text-xs text-stone-500">
                  Privacy-conscious visitor, product view, add-to-cart, and conversion tracking
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#FCE4EC] text-[#8B1E3F] text-xs font-bold">
                Sessions: {data.storePerformance?.kpis?.totalSessions || 0}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-amber-200/70 bg-[#FAF8F5] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-500">
                    Website Visitors
                  </span>
                  <Globe className="w-4 h-4 text-[#8B1E3F]" />
                </div>
                <p className="font-display text-2xl font-bold text-stone-900 mt-1.5">
                  {data.storePerformance?.kpis?.uniqueVisitors || 0}
                </p>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Total Sessions: {data.storePerformance?.kpis?.totalSessions || 0}
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/70 bg-[#FAF8F5] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-500">
                    Product Views
                  </span>
                  <MousePointerClick className="w-4 h-4 text-[#8B1E3F]" />
                </div>
                <p className="font-display text-2xl font-bold text-stone-900 mt-1.5">
                  {data.storePerformance?.kpis?.totalProductViews || 0}
                </p>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Unique Views: {data.storePerformance?.kpis?.uniqueProductViews || 0}
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/70 bg-[#FAF8F5] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-500">Add to Cart</span>
                  <ShoppingCart className="w-4 h-4 text-[#D97706]" />
                </div>
                <p className="font-display text-2xl font-bold text-stone-900 mt-1.5">
                  {data.storePerformance?.kpis?.totalAddToCart || 0}
                </p>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Cart Abandonment: {data.storePerformance?.kpis?.cartAbandonmentRate ?? 0}%
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/70 bg-[#FCE4EC]/40 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-600">
                    Conversion Rate
                  </span>
                  <TrendingUp className="w-4 h-4 text-[#8B1E3F]" />
                </div>
                <p className="font-display text-2xl font-bold text-[#8B1E3F] mt-1.5">
                  {data.storePerformance?.kpis?.conversionRate ?? 0}%
                </p>
                <p className="text-[11px] text-stone-600 mt-0.5">
                  Purchasing Customers / Visitors
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl border border-stone-200 p-4">
                <h3 className="font-display text-base font-bold text-[#8B1E3F] mb-1">
                  Website Traffic &amp; Product Views Trend
                </h3>
                <p className="text-xs text-stone-500 mb-3">
                  Unique visitors, product views, and add-to-cart activity
                </p>
                {(data.storePerformance?.trafficTrend || []).length === 0 ? (
                  <div className="h-52 flex items-center justify-center text-xs text-stone-400">
                    No Data Available
                  </div>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.storePerformance.trafficTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1e9da" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="visitors"
                          name="Visitors"
                          stroke="#8B1E3F"
                          fill="#FCE4EC"
                        />
                        <Area
                          type="monotone"
                          dataKey="productViews"
                          name="Product Views"
                          stroke="#D97706"
                          fill="#FEF3C7"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-stone-200 p-4">
                <h3 className="font-display text-base font-bold text-[#8B1E3F] mb-1">
                  Traffic Sources
                </h3>
                <p className="text-xs text-stone-500 mb-3">
                  Based on UTM parameters &amp; referrer
                </p>
                {(data.storePerformance?.trafficSources || []).length === 0 ? (
                  <div className="h-52 flex items-center justify-center text-xs text-stone-400">
                    No Data Available
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="h-40 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.storePerformance.trafficSources}
                            dataKey="visitors"
                            nameKey="source"
                            cx="50%"
                            cy="50%"
                            innerRadius={35}
                            outerRadius={65}
                            paddingAngle={3}
                          >
                            {data.storePerformance.trafficSources.map((_, idx) => (
                              <Cell
                                key={idx}
                                fill={CHART_COLORS[idx % CHART_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      {data.storePerformance.trafficSources.map((src, idx) => (
                        <div
                          key={src.source}
                          className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-stone-200"
                        >
                          <span className="truncate font-medium text-stone-700">
                            <span
                              className="inline-block w-2 h-2 rounded-full mr-1.5"
                              style={{
                                backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                              }}
                            />
                            {src.source}
                          </span>
                          <strong className="text-[#8B1E3F]">{src.visitors}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-2xl border border-stone-200 p-4">
                <h3 className="font-display text-base font-bold text-[#8B1E3F] mb-2">
                  Most Viewed Products
                </h3>
                {(data.storePerformance?.mostViewedProducts || []).length === 0 ? (
                  <p className="text-xs text-stone-400 py-6 text-center">
                    No Data Available
                  </p>
                ) : (
                  <div className="divide-y divide-stone-100 text-xs">
                    {data.storePerformance.mostViewedProducts.map((p) => (
                      <div
                        key={p.productId}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-stone-800 truncate">
                          {p.productName}
                        </span>
                        <span className="text-stone-600 shrink-0">
                          <strong className="text-[#8B1E3F]">{p.views}</strong> views (
                          {p.uniqueViews} unique)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-stone-200 p-4">
                <h3 className="font-display text-base font-bold text-[#8B1E3F] mb-2">
                  Most Added to Cart
                </h3>
                {(data.storePerformance?.mostAddedProducts || []).length === 0 ? (
                  <p className="text-xs text-stone-400 py-6 text-center">
                    No Data Available
                  </p>
                ) : (
                  <div className="divide-y divide-stone-100 text-xs">
                    {data.storePerformance.mostAddedProducts.map((p) => (
                      <div
                        key={p.productId}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-stone-800 truncate">
                          {p.productName}
                        </span>
                        <span className="font-bold text-[#D97706] shrink-0">
                          {p.count} adds
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Order Quick View Modal */}
      {selectedOrder && (
        <div
          onClick={() => setSelectedOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full p-6 border border-amber-200 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
                Order {selectedOrder.orderId}
              </h3>
              <button type="button" onClick={() => setSelectedOrder(null)}>
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>
            <div className="text-xs space-y-1.5 text-stone-700">
              <p>
                <strong>Customer:</strong> {selectedOrder.shippingAddress?.fullName} (
                {selectedOrder.shippingAddress?.phone})
              </p>
              <p>
                <strong>Status:</strong> {selectedOrder.orderStatus} •{' '}
                <strong>Payment:</strong> {selectedOrder.paymentMethod} ({selectedOrder.paymentStatus})
              </p>
              <p>
                <strong>Total:</strong> {formatINR(selectedOrder.totalAmount)}
              </p>
            </div>
            <div className="border-t pt-3 space-y-2 max-h-56 overflow-y-auto">
              {(selectedOrder.items || []).map((item, i) => (
                <div key={i} className="flex justify-between text-xs">
                  <span>
                    {item.name} ({item.ageGroup}) × {item.quantity}
                  </span>
                  <span className="font-bold">{formatINR(item.price * item.quantity)}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <Link
                to="/admin/orders"
                className="px-4 py-2 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold"
              >
                Manage in Orders
              </Link>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
