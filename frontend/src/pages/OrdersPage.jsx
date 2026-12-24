import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Package,
  Check,
  MapPin,
  Trash2,
  Plus,
  Truck,
  Copy,
  ExternalLink,
  Upload,
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import InvoiceModal from '../components/InvoiceModal';
import api, { getErrorMessage } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import {
  formatINR,
  formatDateDDMMYYYY,
  resolveImageUrl,
  sanitizePhoneInput,
} from '../utils/formatters';

const ORDER_STEPS = [
  'Placed',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

const getOrderStepIndex = (status) => {
  if (status === 'Pending') return 0;
  if (status === 'Packed') return ORDER_STEPS.indexOf('Processing');
  return ORDER_STEPS.indexOf(status);
};

export default function OrdersPage() {
  const { user, saveAddress } = useAuth();
  const { showToast } = useToast();
  const { latestOrderUpdate, reconnectTick } = useNotifications();
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState(null);
  const [paymentModalOrder, setPaymentModalOrder] = useState(null);
  const [transactionId, setTransactionId] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [screenshotFile, setScreenshotFile] = useState(null);
  const [screenshotPreview, setScreenshotPreview] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [newAddress, setNewAddress] = useState({
    fullName: '',
    phone: '',
    street: '',
    city: '',
    state: '',
    pincode: '',
  });

  useEffect(() => {
    api
      .get('/orders/my-orders')
      .then(({ data }) => setOrders(data.orders || []))
      .catch((err) => showToast(getErrorMessage(err, 'Failed to load orders'), 'error'))
      .finally(() => setLoading(false));
  }, [showToast, reconnectTick]);

  useEffect(() => {
    const updatedOrder = latestOrderUpdate?.order;
    if (!updatedOrder?._id) return;
    setOrders((prev) =>
      prev.map((ord) =>
        String(ord._id) === String(updatedOrder._id) ? { ...ord, ...updatedOrder } : ord
      )
    );
  }, [latestOrderUpdate]);

  useEffect(() => {
    const targetId = searchParams.get('submitPayment');
    if (!targetId || orders.length === 0) return;
    const match = orders.find((o) => String(o._id) === String(targetId));
    if (match && match.paymentStatus !== 'Paid') {
      openPaymentModal(match);
      setSearchParams({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, searchParams]);

  const openPaymentModal = (order) => {
    setPaymentModalOrder(order);
    setTransactionId(order.transactionId || '');
    setPaymentReference(order.paymentReference || '');
    setScreenshotFile(null);
    if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    setScreenshotPreview('');
  };

  const handleScreenshotSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      showToast('Please select a JPG, PNG, or WEBP image (max 5MB)', 'error');
      return;
    }
    if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    setScreenshotFile(file);
    setScreenshotPreview(URL.createObjectURL(file));
  };

  const handleSubmitPaymentProof = async (e) => {
    e.preventDefault();
    if (!paymentModalOrder) return;
    if (!transactionId.trim() && !paymentReference.trim() && !screenshotFile) {
      showToast('Please enter your UPI Transaction ID / UTR or upload a screenshot', 'error');
      return;
    }
    setSubmittingPayment(true);
    try {
      const fd = new FormData();
      if (transactionId.trim()) fd.append('transactionId', transactionId.trim());
      if (paymentReference.trim()) fd.append('paymentReference', paymentReference.trim());
      if (screenshotFile) fd.append('screenshot', screenshotFile);

      const { data } = await api.post(
        `/orders/${paymentModalOrder._id}/submit-payment`,
        fd,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      if (data?.order) {
        setOrders((prev) =>
          prev.map((o) => (o._id === data.order._id ? { ...o, ...data.order } : o))
        );
      }
      showToast('Payment details submitted! Waiting for Admin Confirmation.');
      if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
      setScreenshotFile(null);
      setScreenshotPreview('');
      setPaymentModalOrder(null);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to submit payment details'), 'error');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    try {
      await saveAddress({ address: newAddress });
      showToast('Delivery address saved');
      setNewAddress({
        fullName: '',
        phone: '',
        street: '',
        city: '',
        state: '',
        pincode: '',
      });
      setShowAddressForm(false);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save address'), 'error');
    }
  };

  const handleDeleteAddress = async (addressId) => {
    try {
      await saveAddress({ action: 'delete', addressId });
      showToast('Address removed', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to remove address'), 'error');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-amber-200/80 pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-stone-900">
            My Account & Orders
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Welcome back, <span className="font-semibold">{user?.name}</span> ({user?.email})
          </p>
        </div>
        <Link
          to="/shop"
          className="px-5 py-2.5 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold hover:bg-[#6E1631] w-fit"
        >
          Shop New Arrivals
        </Link>
      </div>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-stone-900 flex items-center gap-2">
          <Package className="w-5 h-5 text-[#8B1E3F]" />
          Order History & Live Status
        </h2>

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div key={n} className="h-44 bg-white rounded-2xl animate-pulse border" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center border border-stone-200">
            <p className="text-stone-600">You haven&apos;t placed any orders yet.</p>
            <Link
              to="/shop"
              className="inline-block mt-3 text-sm font-semibold text-[#8B1E3F] underline"
            >
              Browse Chaniya Cholis
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {orders.map((order) => {
              const currentStepIdx = getOrderStepIndex(order.orderStatus);
              const isCancelled = order.orderStatus === 'Cancelled';

              return (
                <div
                  key={order._id}
                  className="bg-white rounded-2xl border border-stone-200/90 p-5 sm:p-6 shadow-sm space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                        Order ID
                      </span>
                      <p className="text-lg font-bold text-[#8B1E3F]">{order.orderId}</p>
                    </div>
                    <div>
                      <span className="text-xs text-stone-400 block">Order Date</span>
                      <span className="text-sm font-semibold text-stone-800">
                        {formatDateDDMMYYYY(order.createdAt)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-stone-400 block">Payment</span>
                      <span className="text-sm font-semibold text-stone-800">
                        {order.paymentMethod} ({order.paymentStatus})
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-stone-400 block">Status</span>
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-[#8B1E3F]">
                        {order.orderStatus}
                      </span>
                    </div>
                    <div className="text-right flex items-center gap-3">
                      <div>
                        <span className="text-xs text-stone-400 block">Total</span>
                        <span className="text-lg font-bold text-stone-900 tabular-nums">
                          {formatINR(order.totalAmount)}
                        </span>
                      </div>
                      {(!isCancelled || order.invoiceNumber) && (
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(order)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#EFA4BC] bg-[#FCE4EC]/60 hover:bg-[#FCE4EC] text-[#8B123D] text-xs font-semibold transition-colors"
                          title="View or Download A4 Invoice PDF"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Invoice
                        </button>
                      )}
                    </div>
                  </div>

                  {order.paymentStatus === 'Rejected' || order.orderStatus === 'Payment Failed' ? (
                    <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-xs text-red-800">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                        <div>
                          <p className="font-bold">Payment Rejected</p>
                          <p className="text-red-700 mt-0.5">
                            {order.paymentRejectionReason ||
                              'Verification failed. Please submit corrected payment details.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openPaymentModal(order)}
                        className="px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold shrink-0"
                      >
                        Resubmit Payment Details
                      </button>
                    </div>
                  ) : order.paymentStatus === 'Under Review' ? (
                    <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs text-[#8B1E3F]">
                      <div className="flex items-center gap-2 font-semibold">
                        <Clock className="w-4 h-4 text-[#D97706] shrink-0" />
                        <span>
                          Payment Verification in Progress — Waiting for Admin Confirmation
                        </span>
                      </div>
                      {order.transactionId && (
                        <span className="font-mono text-[11px] bg-white px-2.5 py-1 rounded-full border border-amber-200">
                          UTR: {order.transactionId}
                        </span>
                      )}
                    </div>
                  ) : order.paymentStatus === 'Pending' && !isCancelled ? (
                    <div className="px-4 py-3 rounded-xl bg-amber-50/80 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-stone-700">
                        <Clock className="w-4 h-4 text-[#D97706] shrink-0" />
                        <span>
                          <strong>Payment Pending</strong> — Waiting for Admin Confirmation.
                          Already paid via UPI/GPay?
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openPaymentModal(order)}
                        className="px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold shrink-0"
                      >
                        Submit Payment Details
                      </button>
                    </div>
                  ) : order.orderStatus === 'Confirmed' ? (
                    <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      Your Order Has Been Confirmed!
                    </div>
                  ) : null}

                  {isCancelled ? (
                    <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
                      Order Cancelled
                    </div>
                  ) : (
                    <div className="py-2 overflow-x-auto">
                      <div className="flex items-center min-w-[480px]">
                        {ORDER_STEPS.map((step, idx) => {
                          const completed = idx <= currentStepIdx;
                          return (
                            <div key={step} className="flex items-center flex-1 last:flex-none">
                              <div className="flex flex-col items-center">
                                <div
                                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                                    completed
                                      ? 'bg-[#8B1E3F] border-[#8B1E3F] text-white'
                                      : 'bg-white border-stone-300 text-stone-400'
                                  }`}
                                >
                                  {completed ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                                </div>
                                <span
                                  className={`text-[11px] mt-1.5 font-semibold ${
                                    completed ? 'text-[#8B1E3F]' : 'text-stone-400'
                                  }`}
                                >
                                  {step}
                                </span>
                              </div>
                              {idx < ORDER_STEPS.length - 1 && (
                                <div
                                  className={`flex-1 h-0.5 mx-2 -mt-5 ${
                                    idx < currentStepIdx ? 'bg-[#8B1E3F]' : 'bg-stone-200'
                                  }`}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {['Shipped', 'Out for Delivery', 'Delivered'].includes(order.orderStatus) && order.trackingId && (
                    <div className="rounded-xl bg-[#FAF8F5] border border-amber-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#8B1E3F]/10 text-[#8B1E3F] flex items-center justify-center shrink-0">
                          <Truck className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 text-xs">
                          <p className="font-bold text-stone-900">
                            {order.courierName || 'Courier Partner'}
                          </p>
                          <div className="flex items-center gap-2 text-stone-600 mt-0.5">
                            <span>
                              Tracking ID:{' '}
                              <span className="font-semibold text-[#8B1E3F]">
                                {order.trackingId}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(order.trackingId);
                                showToast('Tracking ID copied!');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-stone-200 hover:border-[#8B1E3F] text-[11px] font-semibold text-stone-700"
                              title="Copy Tracking ID"
                            >
                              <Copy className="w-3 h-3" />
                              Copy
                            </button>
                          </div>
                        </div>
                      </div>

                      {order.trackingUrl && (
                        <a
                          href={order.trackingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold transition-colors"
                        >
                          Track Package
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-stone-100">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-3 text-sm">
                        {item.image && (
                          <img
                            src={resolveImageUrl(item.image)}
                            alt={item.name}
                            className="w-12 h-14 rounded-lg object-cover border border-stone-200"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-stone-800 truncate">{item.name}</p>
                          <p className="text-xs text-stone-500">
                            Age: {item.ageGroup} • Qty: {item.quantity} •{' '}
                            {formatINR(item.price * item.quantity)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-stone-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#8B1E3F]" />
            Saved Delivery Addresses
          </h2>
          <button
            onClick={() => setShowAddressForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-stone-300 text-xs font-semibold text-stone-700 hover:border-[#8B1E3F] hover:text-[#8B1E3F]"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Address
          </button>
        </div>

        {showAddressForm && (
          <form
            onSubmit={handleAddAddress}
            className="bg-white rounded-2xl p-5 border border-amber-200 grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <input
              type="text"
              required
              placeholder="Full Name"
              value={newAddress.fullName}
              onChange={(e) => setNewAddress({ ...newAddress, fullName: e.target.value })}
              className="px-3 py-2 text-sm border rounded-xl"
            />
            <input
              type="tel"
              required
              inputMode="numeric"
              maxLength={10}
              pattern="\d{10}"
              title="Enter a valid 10-digit mobile number"
              placeholder="10-digit Mobile Number"
              value={newAddress.phone}
              onChange={(e) =>
                setNewAddress({ ...newAddress, phone: sanitizePhoneInput(e.target.value) })
              }
              className="px-3 py-2 text-sm border rounded-xl"
            />
            <input
              type="text"
              required
              placeholder="Street / Flat"
              value={newAddress.street}
              onChange={(e) => setNewAddress({ ...newAddress, street: e.target.value })}
              className="px-3 py-2 text-sm border rounded-xl"
            />
            <input
              type="text"
              required
              placeholder="City"
              value={newAddress.city}
              onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
              className="px-3 py-2 text-sm border rounded-xl"
            />
            <input
              type="text"
              required
              placeholder="State"
              value={newAddress.state}
              onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
              className="px-3 py-2 text-sm border rounded-xl"
            />
            <input
              type="text"
              required
              placeholder="PIN Code"
              value={newAddress.pincode}
              onChange={(e) => setNewAddress({ ...newAddress, pincode: e.target.value })}
              className="px-3 py-2 text-sm border rounded-xl"
            />
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddressForm(false)}
                className="px-4 py-2 text-xs font-semibold text-stone-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold"
              >
                Save Address
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(user?.addresses || []).map((addr) => (
            <div
              key={addr._id}
              className="bg-white rounded-2xl p-4 border border-stone-200 flex justify-between gap-3"
            >
              <div className="text-sm">
                <p className="font-bold text-stone-900">{addr.fullName}</p>
                <p className="text-xs text-stone-600 mt-1">
                  {addr.street}, {addr.city}, {addr.state} - {addr.pincode}
                </p>
                <p className="text-xs text-stone-500 mt-1">Mobile: {addr.phone}</p>
              </div>
              <button
                onClick={() => handleDeleteAddress(addr._id)}
                className="p-1.5 text-stone-400 hover:text-red-600 h-fit"
                aria-label="Delete address"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {paymentModalOrder && (
        <div
          onClick={() => setPaymentModalOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full border border-amber-200 shadow-2xl overflow-hidden"
          >
            <div className="bg-[#8B1E3F] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">Submit Payment Proof</h3>
                <p className="text-xs text-amber-100/85">
                  Order {paymentModalOrder.orderId} • {formatINR(paymentModalOrder.totalAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOrder(null)}
                className="p-1.5 rounded-full hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPaymentProof} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  UPI Transaction ID / UTR Number *
                </label>
                <input
                  type="text"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g., 412345678901"
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Payment Reference Note (Optional)
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g., Paid via GPay from 98765XXXXX"
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Payment Screenshot (Optional, JPG/PNG/WEBP up to 5MB)
                </label>
                <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-amber-300 bg-[#FAF8F5] hover:bg-amber-50 cursor-pointer text-xs font-semibold text-[#8B1E3F]">
                  <Upload className="w-4 h-4" />
                  {screenshotFile ? screenshotFile.name : 'Upload Payment Screenshot'}
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handleScreenshotSelect}
                    className="hidden"
                  />
                </label>
                {screenshotPreview && (
                  <img
                    src={screenshotPreview}
                    alt="Payment screenshot preview"
                    className="mt-2.5 max-h-40 rounded-xl border border-stone-200 mx-auto object-contain"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalOrder(null)}
                  className="px-4 py-2 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="px-5 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs font-semibold"
                >
                  {submittingPayment ? 'Submitting...' : 'Submit for Verification'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      )}
    </div>
  );
}
