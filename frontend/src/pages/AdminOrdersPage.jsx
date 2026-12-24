import { useEffect, useState } from 'react';
import {
  Printer,
  Search,
  X,
  Plus,
  Truck,
  MessageCircle,
  CheckCircle2,
  XCircle,
  ShieldCheck,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import {
  AGE_GROUPS,
  formatINR,
  formatDateDDMMYYYY,
  resolveImageUrl,
  sanitizePhoneInput,
} from '../utils/formatters';

const buildWhatsAppTrackingUrl = (order, trackingForm) => {
  const digits = String(order?.shippingAddress?.phone || '').replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  const courier = trackingForm?.courierName || order?.courierName || 'Courier Partner';
  const trackId = trackingForm?.trackingId || order?.trackingId || '';
  const trackUrl = trackingForm?.trackingUrl || order?.trackingUrl || '';
  const lines = [
    `Namaste ${order?.shippingAddress?.fullName || ''}! Your SwaraEthnics order *${order?.orderId}* has been shipped.`,
    `Courier: ${courier}`,
    trackId ? `Tracking ID: ${trackId}` : '',
    trackUrl ? `Track here: ${trackUrl}` : '',
  ].filter(Boolean);
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
};

const ORDER_STATUSES = [
  'Pending',
  'Placed',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Payment Failed',
  'Return Requested',
  'Returned',
  'Refunded',
];

const PAYMENT_STATUSES = [
  'Pending',
  'Under Review',
  'Paid',
  'Rejected',
  'Failed',
  'Refunded',
];

export default function AdminOrdersPage() {
  const { showToast } = useToast();
  const { latestAdminNotification } = useNotifications();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [invoiceOrder, setInvoiceOrder] = useState(null);
  const [trackingOrder, setTrackingOrder] = useState(null);
  const [trackingForm, setTrackingForm] = useState({
    orderStatus: 'Shipped',
    courierName: '',
    trackingId: '',
    trackingUrl: '',
  });
  const [savingTracking, setSavingTracking] = useState(false);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [verifyOrder, setVerifyOrder] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [manualForm, setManualForm] = useState({
    fullName: '',
    phone: '',
    street: '',
    city: '',
    state: 'Gujarat',
    pincode: '',
    productName: '',
    ageGroup: '3-4 Yrs',
    quantity: 1,
    totalAmount: '',
    paymentStatus: 'Pending',
  });

  const loadOrders = async (status = statusFilter, q = search, { isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (orders.length === 0) setLoading(true);
    try {
      const params = {};
      if (status && status !== 'All') params.status = status;
      if (q.trim()) params.search = q.trim();
      const { data } = await api.get('/orders/admin/all', { params });
      setOrders(data.orders || []);
      setLastUpdated(new Date());
      if (isManual) showToast('Orders & payment proofs refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load orders'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadOrders(statusFilter, search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  useEffect(() => {
    if (latestAdminNotification) {
      loadOrders(statusFilter, search);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestAdminNotification]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadOrders(statusFilter, search);
  };

  const handleStatusUpdate = async (orderMongoId, field, value) => {
    try {
      const { data } = await api.put(`/orders/admin/${orderMongoId}/status`, {
        [field]: value,
      });
      setOrders((prev) =>
        prev.map((o) => (o._id === orderMongoId ? { ...o, ...data } : o))
      );
      showToast(`Order updated (${field}: ${value})`);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update order'), 'error');
    }
  };

  const handleApprovePayment = async (orderId) => {
    setVerifyingPayment(true);
    try {
      const { data } = await api.put(`/orders/admin/${orderId}/approve-payment`);
      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? { ...o, ...data.order } : o))
      );
      setVerifyOrder(data.order);
      showToast('Payment approved & order confirmed!');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to approve payment'), 'error');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleRejectPayment = async (orderId) => {
    if (!rejectionReason.trim()) {
      showToast('Please enter a rejection reason', 'error');
      return;
    }
    setVerifyingPayment(true);
    try {
      const { data } = await api.put(`/orders/admin/${orderId}/reject-payment`, {
        reason: rejectionReason.trim(),
      });
      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? { ...o, ...data.order } : o))
      );
      setVerifyOrder(data.order);
      setRejectionReason('');
      showToast('Payment rejected and customer notified', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to reject payment'), 'error');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const openTrackingModal = (ord) => {
    setTrackingOrder(ord);
    setTrackingForm({
      orderStatus: ord.orderStatus || 'Shipped',
      courierName: ord.courierName || '',
      trackingId: ord.trackingId || '',
      trackingUrl: ord.trackingUrl || '',
    });
  };

  const handleSaveTracking = async (e) => {
    e.preventDefault();
    if (!trackingOrder) return;
    setSavingTracking(true);
    try {
      const { data } = await api.put(`/orders/admin/${trackingOrder._id}/status`, trackingForm);
      setOrders((prev) =>
        prev.map((o) => (o._id === trackingOrder._id ? { ...o, ...data } : o))
      );
      setTrackingOrder((prev) => (prev ? { ...prev, ...data } : null));
      showToast('Courier tracking & status saved!');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save tracking'), 'error');
    } finally {
      setSavingTracking(false);
    }
  };

  const handleCreateManualOrder = async (e) => {
    e.preventDefault();
    setSavingManual(true);
    try {
      const { data } = await api.post('/orders/admin/manual', manualForm);
      setOrders((prev) => [data, ...prev]);
      setManualModalOpen(false);
      setManualForm({
        fullName: '',
        phone: '',
        street: '',
        city: '',
        state: 'Gujarat',
        pincode: '',
        productName: '',
        ageGroup: '3-4 Yrs',
        quantity: 1,
        totalAmount: '',
        paymentStatus: 'Pending',
      });
      showToast(`WhatsApp order ${data.orderId} added!`);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to add WhatsApp order'), 'error');
    } finally {
      setSavingManual(false);
    }
  };

  return (
    <AdminLayout
      title="Order Manager & Invoices"
      subtitle="Track customer orders, update fulfillment stages, and print GST-ready bills"
      actions={
        <AdminRefreshButton
          onRefresh={() => loadOrders(statusFilter, search, { isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 no-print">
        <div className="flex flex-wrap gap-1.5">
          {['All', ...ORDER_STATUSES].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                statusFilter === st
                  ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
                  : 'bg-white text-stone-700 border-stone-200 hover:border-[#8B1E3F]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleSearch} className="relative w-full sm:w-64">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Order ID, customer name, phone..."
              className="w-full pl-3.5 pr-9 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
            />
            <button
              type="submit"
              className="absolute right-2.5 top-2.5 text-stone-400 hover:text-[#8B1E3F]"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>
          <button
            type="button"
            onClick={() => setManualModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add WhatsApp Order
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl p-8 border animate-pulse h-64 no-print" />
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border text-stone-500 no-print">
          No orders found for this filter.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FAF8F5] text-stone-600 text-xs uppercase border-b border-stone-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order & Date</th>
                  <th className="px-4 py-3 font-semibold">Customer & Delivery</th>
                  <th className="px-4 py-3 font-semibold">Items & Sizes</th>
                  <th className="px-4 py-3 font-semibold">Amount & Payment</th>
                  <th className="px-4 py-3 font-semibold">Order Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {orders.map((ord) => (
                  <tr key={ord._id} className="hover:bg-amber-50/25 align-top">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-bold text-[#8B1E3F]">{ord.orderId}</p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {formatDateDDMMYYYY(ord.createdAt)}
                      </p>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ord.orderSource === 'WhatsApp' || ord.paymentMethod === 'WhatsApp'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {ord.orderSource || (ord.paymentMethod === 'WhatsApp' ? 'WhatsApp' : 'Website')}
                      </span>
                    </td>
                    <td className="px-4 py-3 min-w-[200px]">
                      <p className="font-semibold text-stone-900">
                        {ord.shippingAddress?.fullName}
                      </p>
                      <p className="text-xs text-stone-600">
                        📞 {ord.shippingAddress?.phone}
                      </p>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {ord.shippingAddress?.street}, {ord.shippingAddress?.city},{' '}
                        {ord.shippingAddress?.state} - {ord.shippingAddress?.pincode}
                      </p>
                    </td>
                    <td className="px-4 py-3 min-w-[220px]">
                      <ul className="space-y-1">
                        {ord.items.map((item, i) => (
                          <li key={i} className="text-xs text-stone-700">
                            <span className="font-semibold">{item.name}</span> —{' '}
                            <span className="text-[#8B1E3F] font-semibold">
                              {item.ageGroup}
                            </span>{' '}
                            × {item.quantity}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-bold text-stone-900 tabular-nums">
                        {formatINR(ord.totalAmount)}
                      </p>
                      <p className="text-[11px] text-stone-500 mb-1">
                        {ord.paymentMethod}
                      </p>
                      <select
                        value={ord.paymentStatus}
                        onChange={(e) =>
                          handleStatusUpdate(ord._id, 'paymentStatus', e.target.value)
                        }
                        className="px-2 py-1 text-xs border border-stone-200 rounded-lg bg-white"
                      >
                        {PAYMENT_STATUSES.map((ps) => (
                          <option key={ps} value={ps}>
                            {ps}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={ord.orderStatus}
                        onChange={(e) =>
                          handleStatusUpdate(ord._id, 'orderStatus', e.target.value)
                        }
                        className="px-2.5 py-1.5 text-xs font-semibold border border-amber-300 rounded-lg bg-amber-50 text-[#8B1E3F]"
                      >
                        {ORDER_STATUSES.map((os) => (
                          <option key={os} value={os}>
                            {os}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-col sm:flex-row items-end sm:items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setVerifyOrder(ord);
                            setRejectionReason(ord.paymentRejectionReason || '');
                          }}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                            ord.paymentStatus === 'Under Review'
                              ? 'border-amber-400 bg-amber-100 text-[#8B1E3F] hover:bg-amber-200'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-[#8B1E3F] hover:text-[#8B1E3F]'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {ord.paymentStatus === 'Under Review' ? 'Verify Proof' : 'Details'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openTrackingModal(ord)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-[#8B1E3F]"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          Tracking
                        </button>
                        <button
                          onClick={() => setInvoiceOrder(ord)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-xs font-semibold text-stone-700 hover:text-[#8B1E3F]"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Invoice
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {verifyOrder && (
        <div
          onClick={() => setVerifyOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto no-print"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-2xl w-full border border-amber-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="bg-[#8B1E3F] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">
                  Order &amp; Payment Verification — {verifyOrder.orderId}
                </h3>
                <p className="text-xs text-amber-100/85">
                  {verifyOrder.shippingAddress?.fullName} •{' '}
                  {verifyOrder.shippingAddress?.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerifyOrder(null)}
                className="p-1.5 rounded-full hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF8F5] rounded-2xl p-4 border border-stone-200 text-xs">
                <div className="space-y-1">
                  <p className="font-bold text-[#8B1E3F] uppercase tracking-wider">
                    Payment Info
                  </p>
                  <p>
                    Method: <strong>{verifyOrder.paymentMethod}</strong>
                  </p>
                  <p>
                    Payment Status:{' '}
                    <strong className="text-[#8B1E3F]">{verifyOrder.paymentStatus}</strong>
                  </p>
                  <p>
                    Order Status: <strong>{verifyOrder.orderStatus}</strong>
                  </p>
                  <p>
                    Transaction ID / UTR:{' '}
                    <strong className="font-mono">
                      {verifyOrder.transactionId || 'Not submitted'}
                    </strong>
                  </p>
                  {verifyOrder.paymentReference && (
                    <p>
                      Reference: <strong>{verifyOrder.paymentReference}</strong>
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <p className="font-bold text-[#8B1E3F] uppercase tracking-wider">
                    Amount Breakdown
                  </p>
                  <p>
                    Subtotal:{' '}
                    <strong>
                      {formatINR(
                        verifyOrder.subtotalAmount ||
                          Number(verifyOrder.totalAmount) +
                            Number(verifyOrder.discountAmount || 0)
                      )}
                    </strong>
                  </p>
                  <p>
                    Discount: <strong>-{formatINR(verifyOrder.discountAmount || 0)}</strong>
                  </p>
                  <p>
                    Shipping:{' '}
                    <strong>
                      {verifyOrder.shippingAmount
                        ? formatINR(verifyOrder.shippingAmount)
                        : 'FREE'}
                    </strong>
                  </p>
                  <p className="text-sm font-bold text-[#8B1E3F]">
                    Final Total: {formatINR(verifyOrder.totalAmount)}
                  </p>
                </div>
              </div>

              {verifyOrder.paymentScreenshot && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-stone-600">
                    Uploaded Payment Screenshot
                  </p>
                  <a
                    href={resolveImageUrl(verifyOrder.paymentScreenshot)}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-2xl border border-stone-200 bg-stone-50 p-2 text-center"
                  >
                    <img
                      src={resolveImageUrl(verifyOrder.paymentScreenshot)}
                      alt="Payment proof"
                      className="max-h-60 mx-auto rounded-xl object-contain"
                    />
                  </a>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-600">
                  Order Items ({verifyOrder.items?.length || 0})
                </p>
                <div className="divide-y divide-stone-100 border border-stone-200 rounded-2xl overflow-hidden">
                  {(verifyOrder.items || []).map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 flex items-center justify-between gap-3 text-xs bg-white"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.image && (
                          <img
                            src={resolveImageUrl(item.image)}
                            alt={item.name}
                            className="w-10 h-12 rounded-lg object-cover border shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="font-bold text-stone-900 truncate">{item.name}</p>
                          <p className="text-stone-500">
                            Size: {item.ageGroup} • Qty: {item.quantity} ×{' '}
                            {formatINR(item.price)}
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-stone-900 shrink-0">
                        {formatINR(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {verifyOrder.paymentStatus !== 'Paid' && (
                <div className="rounded-2xl border border-amber-200 bg-[#FAF8F5] p-4 space-y-3">
                  <p className="text-xs font-bold text-[#8B1E3F] uppercase tracking-wider">
                    Manual Payment Verification
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={verifyingPayment}
                      onClick={() => handleApprovePayment(verifyOrder._id)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-400 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Approve Payment (Mark Paid &amp; Confirm)
                    </button>
                  </div>
                  <div className="pt-2 border-t border-amber-200/70 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Rejection reason (required to reject)..."
                      className="flex-1 px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={verifyingPayment}
                      onClick={() => handleRejectPayment(verifyOrder._id)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-red-600 hover:bg-red-500 disabled:bg-stone-400 text-white text-xs font-semibold shrink-0"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject Payment
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {invoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-8 shadow-2xl border border-stone-200">
            <div className="flex justify-between items-start border-b border-stone-200 pb-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#8B1E3F]">
                  SwaraEthnics
                </h2>
                <p className="text-xs text-stone-500 mt-1">
                  14 Heritage Cloth Market, CG Road, Ahmedabad, Gujarat 380009
                </p>
                <p className="text-xs text-stone-500">Phone: +91 99259 17011</p>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Retail Invoice
                </span>
                <p className="text-lg font-bold text-stone-900">{invoiceOrder.orderId}</p>
                <p className="text-xs text-stone-500">
                  Date: {formatDateDDMMYYYY(invoiceOrder.createdAt)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 py-5 text-sm border-b border-stone-200">
              <div>
                <p className="text-xs font-bold uppercase text-stone-400 mb-1">
                  Billed & Shipped To
                </p>
                <p className="font-semibold text-stone-900">
                  {invoiceOrder.shippingAddress?.fullName}
                </p>
                <p className="text-xs text-stone-600">
                  {invoiceOrder.shippingAddress?.street}
                </p>
                <p className="text-xs text-stone-600">
                  {invoiceOrder.shippingAddress?.city}, {invoiceOrder.shippingAddress?.state}{' '}
                  - {invoiceOrder.shippingAddress?.pincode}
                </p>
                <p className="text-xs text-stone-600 mt-1">
                  Phone: {invoiceOrder.shippingAddress?.phone}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold uppercase text-stone-400 mb-1">
                  Payment & Status
                </p>
                <p className="text-xs text-stone-700">
                  Method: <span className="font-semibold">{invoiceOrder.paymentMethod}</span>
                </p>
                <p className="text-xs text-stone-700">
                  Payment:{' '}
                  <span className="font-semibold">{invoiceOrder.paymentStatus}</span>
                </p>
                <p className="text-xs text-stone-700">
                  Order Status:{' '}
                  <span className="font-semibold">{invoiceOrder.orderStatus}</span>
                </p>
              </div>
            </div>

            <table className="w-full text-sm my-5">
              <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
                <tr>
                  <th className="py-2 text-left">Item</th>
                  <th className="py-2 text-left">Age Size</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Unit Price</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {invoiceOrder.items.map((item, i) => (
                  <tr key={i}>
                    <td className="py-2.5 font-medium text-stone-900">{item.name}</td>
                    <td className="py-2.5 text-stone-600">{item.ageGroup}</td>
                    <td className="py-2.5 text-right">{item.quantity}</td>
                    <td className="py-2.5 text-right tabular-nums">
                      {formatINR(item.price)}
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums">
                      {formatINR(item.price * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end border-t border-stone-200 pt-4">
              <div className="text-right">
                <span className="text-sm font-semibold text-stone-600 mr-4">
                  Grand Total
                </span>
                <span className="text-2xl font-bold text-[#8B1E3F] tabular-nums">
                  {formatINR(invoiceOrder.totalAmount)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3 no-print">
              <button
                onClick={() => setInvoiceOrder(null)}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
              >
                <X className="w-4 h-4" />
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold hover:bg-[#6E1631]"
              >
                <Printer className="w-4 h-4" />
                Print Invoice
              </button>
            </div>
          </div>
        </div>
      )}
      {trackingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto no-print">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-amber-200 overflow-hidden">
            <div className="bg-[#8B1E3F] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">
                  Courier &amp; Tracking — {trackingOrder.orderId}
                </h3>
                <p className="text-xs text-amber-100/80">
                  {trackingOrder.shippingAddress?.fullName} • {trackingOrder.shippingAddress?.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrackingOrder(null)}
                className="p-1.5 rounded-full hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTracking} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Order Status
                </label>
                <select
                  value={trackingForm.orderStatus}
                  onChange={(e) =>
                    setTrackingForm({ ...trackingForm, orderStatus: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                >
                  {ORDER_STATUSES.map((os) => (
                    <option key={os} value={os}>
                      {os}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Courier Name
                </label>
                <input
                  type="text"
                  value={trackingForm.courierName}
                  onChange={(e) =>
                    setTrackingForm({ ...trackingForm, courierName: e.target.value })
                  }
                  placeholder="e.g. Delhivery, Blue Dart, DTDC, Shiprocket"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Tracking ID / AWB
                </label>
                <input
                  type="text"
                  value={trackingForm.trackingId}
                  onChange={(e) =>
                    setTrackingForm({ ...trackingForm, trackingId: e.target.value })
                  }
                  placeholder="e.g. DL123456789IN"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Tracking URL
                </label>
                <input
                  type="url"
                  value={trackingForm.trackingUrl}
                  onChange={(e) =>
                    setTrackingForm({ ...trackingForm, trackingUrl: e.target.value })
                  }
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200">
                <a
                  href={buildWhatsAppTrackingUrl(trackingOrder, trackingForm)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Send Tracking on WhatsApp
                </a>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTrackingOrder(null)}
                    className="px-4 py-2 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={savingTracking}
                    className="px-5 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs font-semibold"
                  >
                    {savingTracking ? 'Saving...' : 'Save Tracking'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {manualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto no-print">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-amber-200 overflow-hidden">
            <div className="bg-[#8B1E3F] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">Add WhatsApp Order</h3>
                <p className="text-xs text-amber-100/80">
                  Log a manual WhatsApp order with courier tracking support
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateManualOrder} className="p-6 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Customer Name *"
                  value={manualForm.fullName}
                  onChange={(e) => setManualForm({ ...manualForm, fullName: e.target.value })}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  pattern="\d{10}"
                  title="Enter a valid 10-digit mobile number"
                  placeholder="10-digit Phone Number *"
                  value={manualForm.phone}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, phone: sanitizePhoneInput(e.target.value) })
                  }
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
              </div>

              <input
                placeholder="Street / Address"
                value={manualForm.street}
                onChange={(e) => setManualForm({ ...manualForm, street: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  placeholder="City"
                  value={manualForm.city}
                  onChange={(e) => setManualForm({ ...manualForm, city: e.target.value })}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
                <input
                  placeholder="State"
                  value={manualForm.state}
                  onChange={(e) => setManualForm({ ...manualForm, state: e.target.value })}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
                <input
                  placeholder="Pincode"
                  value={manualForm.pincode}
                  onChange={(e) => setManualForm({ ...manualForm, pincode: e.target.value })}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Product Name *"
                  value={manualForm.productName}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, productName: e.target.value })
                  }
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
                <select
                  value={manualForm.ageGroup}
                  onChange={(e) => setManualForm({ ...manualForm, ageGroup: e.target.value })}
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                >
                  {AGE_GROUPS.map((ag) => (
                    <option key={ag} value={ag}>
                      {ag}
                    </option>
                  ))}
                  <option value="Free Size">Free Size</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="Qty"
                  value={manualForm.quantity}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, quantity: Number(e.target.value) })
                  }
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
                <input
                  type="number"
                  min="0"
                  required
                  placeholder="Total Amount (₹) *"
                  value={manualForm.totalAmount}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, totalAmount: e.target.value })
                  }
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl"
                />
                <select
                  value={manualForm.paymentStatus}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, paymentStatus: e.target.value })
                  }
                  className="px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                >
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>
                      {ps}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingManual}
                  className="px-5 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs font-semibold"
                >
                  {savingManual ? 'Saving...' : 'Create Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
