import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  Clock,
  AlertTriangle,
  IndianRupee,
  ArrowRight,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatINR, formatDateDDMMYYYY, resolveImageUrl } from '../utils/formatters';

export default function AdminDashboardPage() {
  const { showToast } = useToast();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/orders/admin/stats')
      .then(({ data }) => setStats(data))
      .catch((err) => showToast(getErrorMessage(err, 'Failed to load dashboard'), 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  return (
    <AdminLayout
      title="Store Owner Dashboard"
      subtitle="Overview of orders, revenue, and age-variant inventory alerts"
    >
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 bg-white rounded-2xl animate-pulse border" />
          ))}
        </div>
      ) : !stats ? (
        <div className="bg-white rounded-2xl p-8 text-center text-stone-500">
          Unable to load dashboard metrics.
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 text-xs font-semibold uppercase">
                <span>Total Revenue</span>
                <IndianRupee className="w-4 h-4 text-[#D97706]" />
              </div>
              <p className="text-2xl font-bold text-[#8B1E3F] mt-2 tabular-nums">
                {formatINR(stats.totalRevenue)}
              </p>
              <p className="text-xs text-stone-400 mt-1">Excluding cancelled orders</p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 text-xs font-semibold uppercase">
                <span>Total Orders</span>
                <ShoppingBag className="w-4 h-4 text-[#8B1E3F]" />
              </div>
              <p className="text-2xl font-bold text-stone-900 mt-2 tabular-nums">
                {stats.totalOrders}
              </p>
              <p className="text-xs text-stone-400 mt-1">
                {stats.deliveredOrders} delivered
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 text-xs font-semibold uppercase">
                <span>Pending Orders</span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl font-bold text-amber-700 mt-2 tabular-nums">
                {stats.pendingOrders}
              </p>
              <Link
                to="/admin/orders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F] hover:underline mt-1"
              >
                Process orders <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 text-xs font-semibold uppercase">
                <span>Low-Stock Variants</span>
                <AlertTriangle className="w-4 h-4 text-red-600" />
              </div>
              <p className="text-2xl font-bold text-red-600 mt-2 tabular-nums">
                {stats.lowStockAlerts?.length || 0}
              </p>
              <p className="text-xs text-stone-400 mt-1">Age sizes with stock ≤ 2</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-bold text-stone-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  Low-Stock Alerts (Stock ≤ 2)
                </h2>
                <Link
                  to="/admin/products"
                  className="text-xs font-semibold text-[#8B1E3F] hover:underline"
                >
                  Restock Inventory
                </Link>
              </div>

              {stats.lowStockAlerts?.length === 0 ? (
                <p className="text-sm text-stone-500 py-6 text-center">
                  All age variants are well-stocked!
                </p>
              ) : (
                <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto">
                  {stats.lowStockAlerts.map((alert, i) => (
                    <div
                      key={`${alert.productId}-${alert.ageGroup}-${i}`}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {alert.image && (
                          <img
                            src={resolveImageUrl(alert.image)}
                            alt={alert.productName}
                            className="w-10 h-12 rounded-lg object-cover border"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-stone-800 truncate">
                            {alert.productName}
                          </p>
                          <p className="text-xs text-stone-500">
                            Size: <span className="font-semibold">{alert.ageGroup}</span> •{' '}
                            {formatINR(alert.price)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
                          alert.stock === 0
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {alert.stock === 0 ? 'Out of Stock' : `${alert.stock} left`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-bold text-stone-900">
                  Recent Orders
                </h2>
                <Link
                  to="/admin/orders"
                  className="text-xs font-semibold text-[#8B1E3F] hover:underline"
                >
                  View All Orders
                </Link>
              </div>

              {stats.recentOrders?.length === 0 ? (
                <p className="text-sm text-stone-500 py-6 text-center">No orders yet.</p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {stats.recentOrders.map((ord) => (
                    <div
                      key={ord._id}
                      className="py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <p className="font-bold text-[#8B1E3F]">{ord.orderId}</p>
                        <p className="text-xs text-stone-500">
                          {ord.shippingAddress?.fullName} • {formatDateDDMMYYYY(ord.createdAt)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-stone-900 tabular-nums">
                          {formatINR(ord.totalAmount)}
                        </p>
                        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                          {ord.orderStatus}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
