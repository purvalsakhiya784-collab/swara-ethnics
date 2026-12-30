import { useEffect, useRef, useState } from 'react';
import {
  Printer,
  Download,
  X,
  Sparkles,
  Phone,
  Globe,
  ShieldCheck,
  CreditCard,
  Store,
  User,
  Truck,
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import {
  formatINR,
  formatDateDDMMYYYY,
  resolveImageUrl,
} from '../utils/formatters';

const getDocumentHeading = (order) => {
  const ps = order?.paymentStatus || 'Pending';
  if (ps === 'Paid') return 'INVOICE';
  if (ps === 'Under Review') return 'PAYMENT VERIFICATION IN PROGRESS';
  if (ps === 'Rejected' || order?.orderStatus === 'Payment Failed') {
    return 'PAYMENT REJECTED — PROFORMA';
  }
  return 'ORDER SUMMARY / PROFORMA';
};

const getPaymentBadgeClass = (status) => {
  if (status === 'Paid') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (status === 'Under Review') return 'bg-amber-100 text-[#8B123D] border-amber-300';
  if (status === 'Rejected' || status === 'Failed') {
    return 'bg-red-100 text-red-700 border-red-200';
  }
  return 'bg-[#FCE4EC] text-[#8B123D] border-[#EFA4BC]';
};

export default function InvoiceModal({ order: initialOrder, onClose }) {
  const { showToast } = useToast();
  const sheetRef = useRef(null);

  const [order, setOrder] = useState(initialOrder || null);
  const [store, setStore] = useState({
    storeName: 'Swara Ethnics',
    tagline: 'Little Elegance, Big Traditions',
    businessAddress: 'CG Road, Ahmedabad, Gujarat 380009',
    whatsappNumber: '919925917011',
    supportEmail: 'support@swaraethnics.in',
    gstin: '',
    websiteUrl: 'https://swara-ethnics-frontend.onrender.com',
  });
  const [loading, setLoading] = useState(Boolean(initialOrder?._id));
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    if (!initialOrder?._id) return;
    let active = true;
    setLoading(true);
    api
      .get(`/orders/${initialOrder._id}/invoice`)
      .then(({ data }) => {
        if (!active) return;
        if (data?.order) setOrder(data.order);
        if (data?.store) setStore((prev) => ({ ...prev, ...data.store }));
      })
      .catch((err) => {
        if (active) {
          showToast(getErrorMessage(err, 'Unable to load invoice details'), 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialOrder?._id, showToast]);

  if (!order) return null;

  const docHeading = getDocumentHeading(order);
  const invoiceDateObj = new Date(order.invoiceGeneratedAt || order.createdAt || Date.now());
  const invoiceDate = formatDateDDMMYYYY(invoiceDateObj);
  const invoiceTime = invoiceDateObj.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const invoiceNo = order.invoiceNumber || order.orderId;

  const items = order.items || [];
  const computedSubtotal = items.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
    0
  );
  const productDiscount = items.reduce((sum, item) => {
    const orig = Number(item.originalPrice) || 0;
    const sell = Number(item.price) || 0;
    return orig > sell ? sum + (orig - sell) * Number(item.quantity || 1) : sum;
  }, 0);
  const subtotal = Number(order.subtotalAmount) || computedSubtotal;
  const couponDiscount = Number(order.discountAmount) || 0;
  const shippingCharges = Number(order.shippingAmount) || 0;
  const codCharges =
    order.paymentMethod === 'COD' ? Number(order.codCharges) || 0 : 0;
  const gstAmount = Number(order.gstAmount) || 0;

  const bill = order.billingAddress || {};
  const ship = order.shippingAddress || {};
  const hasSeparateBilling = Boolean(
    bill.fullName || bill.phone || bill.street || bill.city
  );

  const billName = hasSeparateBilling
    ? bill.fullName || '—'
    : order.user?.name || ship.fullName || '—';
  const billPhone = hasSeparateBilling
    ? bill.phone || '—'
    : order.user?.phone || ship.phone || '—';
  const billEmail = bill.email || order.user?.email || '—';
  const billStreet = hasSeparateBilling ? bill.street || '—' : ship.street || '—';
  const billCity = hasSeparateBilling ? bill.city || '—' : ship.city || '—';
  const billState = hasSeparateBilling ? bill.state || '—' : ship.state || '—';
  const billPincode = hasSeparateBilling ? bill.pincode || '—' : ship.pincode || '—';

  const shipName = ship.fullName || '—';
  const shipPhone = ship.phone || '—';
  const shipStreet = ship.street || '—';
  const shipCity = ship.city || '—';
  const shipState = ship.state || '—';
  const shipPincode = ship.pincode || '—';

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || downloadingPdf) return;
    setDownloadingPdf(true);
    let exportHost = null;
    try {
      // Clone into a fixed 794px (A4 portrait) off-screen container so PDF output
      // is identical on mobile, tablet, and desktop viewports.
      exportHost = document.createElement('div');
      exportHost.style.position = 'fixed';
      exportHost.style.left = '-10000px';
      exportHost.style.top = '0';
      exportHost.style.width = '794px';
      exportHost.style.backgroundColor = '#FFFFFF';
      exportHost.style.zIndex = '-1';
      exportHost.style.pointerEvents = 'none';

      const clone = sheetRef.current.cloneNode(true);
      clone.classList.add('invoice-pdf-export');
      clone.style.width = '794px';
      clone.style.maxWidth = '794px';
      clone.style.padding = '32px';
      clone.style.boxSizing = 'border-box';
      clone.querySelectorAll('.invoice-mobile-only').forEach((el) => el.remove());

      exportHost.appendChild(clone);
      document.body.appendChild(exportHost);

      const canvas = await html2canvas(clone, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#FFFFFF',
        width: 794,
        windowWidth: 1024,
        logging: false,
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const usableWidth = pageWidth - margin * 2;
      const imgHeight = (canvas.height * usableWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = margin;

      pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
      heightLeft -= pageHeight - margin * 2;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight + margin;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
        heightLeft -= pageHeight - margin * 2;
      }

      pdf.save(`Swara-Ethnics-${invoiceNo}.pdf`);
      showToast(`Downloaded ${invoiceNo}.pdf`);
    } catch {
      showToast('PDF export failed; opening A4 Print dialog instead', 'info');
      window.print();
    } finally {
      if (exportHost && exportHost.parentNode) {
        exportHost.parentNode.removeChild(exportHost);
      }
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-2 sm:p-6 overflow-y-auto invoice-print-wrapper"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl sm:rounded-3xl max-w-[840px] w-full shadow-2xl border border-[#EFA4BC] overflow-hidden invoice-print-card"
      >
        {/* Top Action Toolbar (Hidden in Print) */}
        <div className="bg-[#8B123D] text-white px-3.5 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold min-w-0">
              <Sparkles className="w-4 h-4 text-[#EFA4BC] shrink-0" />
              <span className="truncate">A4 Boutique Invoice Preview — {invoiceNo}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-2 rounded-full hover:bg-white/15 text-white shrink-0"
              aria-label="Close invoice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf || loading}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-[#FCE4EC] hover:bg-white text-[#8B123D] text-xs font-bold shadow-xs disabled:opacity-60 transition-colors"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{downloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Print A4</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex p-1.5 rounded-full hover:bg-white/15 text-white"
              aria-label="Close invoice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div
          ref={sheetRef}
          id="swara-invoice-sheet"
          className="bg-white text-stone-800 p-3.5 sm:p-8 space-y-4 sm:space-y-6"
        >
          {/* Boutique Header */}
          <div className="rounded-2xl bg-gradient-to-r from-[#8B123D] via-[#781034] to-[#8B123D] text-white p-4 sm:p-6 border-b-4 border-[#EFA4BC] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 invoice-header-row invoice-break-avoid">
            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#FCE4EC] text-[#8B123D] flex items-center justify-center shadow-sm shrink-0">
                <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-xl sm:text-3xl font-bold tracking-wide text-white break-words">
                  SWARA ETHNICS
                </h1>
                <p className="text-xs text-[#FCE4EC] font-medium">
                  Little Elegance, Big Traditions
                </p>
                <p className="text-[10px] sm:text-[11px] uppercase tracking-widest text-[#EFA4BC] font-semibold mt-0.5">
                  Girls Ethnic Wear | 8–12 Years
                </p>
              </div>
            </div>

            <div className="sm:text-right space-y-1 invoice-header-meta shrink-0">
              <span className="inline-block px-3 sm:px-3.5 py-1 rounded-full bg-[#FCE4EC] text-[#8B123D] text-[11px] sm:text-xs font-extrabold tracking-wider uppercase">
                {docHeading}
              </span>
              {order.paymentMethod === 'COD' && (
                <p className="text-[11px] font-bold text-[#FCE4EC] tracking-wider uppercase">
                  CASH ON DELIVERY
                </p>
              )}
              <p className="text-xs text-white/90 break-words">
                Invoice #: <strong className="text-white">{invoiceNo}</strong>
              </p>
              <p className="text-xs text-white/80 break-words">
                Order ID: <strong className="text-white">{order.orderId}</strong>
              </p>
            </div>
          </div>

          {/* Invoice Metadata Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 rounded-2xl bg-[#FCE4EC]/55 border border-[#EFA4BC]/70 p-3 sm:p-3.5 text-xs invoice-meta-grid invoice-break-avoid">
            <div className="min-w-0">
              <span className="text-stone-500 block">Invoice Number</span>
              <strong className="text-[#8B123D] break-words">{invoiceNo}</strong>
            </div>
            <div className="min-w-0">
              <span className="text-stone-500 block">Invoice Date</span>
              <strong className="text-stone-900">{invoiceDate}</strong>
            </div>
            <div className="min-w-0">
              <span className="text-stone-500 block">Invoice Time</span>
              <strong className="text-stone-900">{invoiceTime}</strong>
            </div>
            <div className="min-w-0">
              <span className="text-stone-500 block">Payment Ref / UTR</span>
              <strong className="text-stone-900 font-mono break-all sm:break-words">
                {order.transactionId || order.paymentReference || '—'}
              </strong>
            </div>
          </div>

          {/* FROM (Seller) & TO (Customer) Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 text-xs invoice-address-grid invoice-break-avoid">
            <div className="rounded-2xl border border-[#EFA4BC]/80 bg-white overflow-hidden min-w-0">
              <div className="bg-[#FCE4EC] px-3.5 sm:px-4 py-2 border-b border-[#EFA4BC]/60 font-bold uppercase tracking-wider text-[#8B123D] flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 shrink-0" />
                FROM — Seller Details
              </div>
              <div className="p-3.5 sm:p-4 space-y-1 text-stone-700 break-words">
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-6 h-6 rounded-lg bg-[#8B123D] text-[#FCE4EC] flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5" />
                  </span>
                  <p className="text-sm font-bold text-[#8B123D]">
                    {store.storeName || 'Swara Ethnics'}
                  </p>
                </div>
                <p className="text-stone-600">{store.businessAddress || '—'}</p>
                <p>
                  Phone / WhatsApp: +{String(store.whatsappNumber || '919925917011').replace(/\D/g, '')}
                </p>
                <p className="break-all sm:break-words">Email: {store.supportEmail || '—'}</p>
                <p className="break-all sm:break-words">Website: {store.websiteUrl || '—'}</p>
                {store.gstin && (
                  <p className="font-semibold text-[#8B123D] pt-0.5">
                    GSTIN: {store.gstin}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-[#EFA4BC]/80 bg-white overflow-hidden min-w-0">
              <div className="bg-[#FCE4EC] px-3.5 sm:px-4 py-2 border-b border-[#EFA4BC]/60 font-bold uppercase tracking-wider text-[#8B123D] flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 shrink-0" />
                TO — Customer Details
              </div>
              <div className="p-3.5 sm:p-4 space-y-1 text-stone-700 break-words">
                <p className="text-sm font-bold text-stone-900">{billName}</p>
                <p>Phone: {billPhone}</p>
                <p className="break-all sm:break-words">Email: {billEmail}</p>
                <p className="text-stone-600 pt-1">{billStreet}</p>
                <p className="text-stone-600">
                  {billCity}, {billState} – {billPincode}
                </p>
              </div>
            </div>
          </div>

          {/* SHIP TO / DELIVERY ADDRESS Card */}
          <div className="rounded-2xl border border-[#EFA4BC]/80 bg-[#FCE4EC]/25 overflow-hidden text-xs invoice-break-avoid">
            <div className="bg-[#FCE4EC]/80 px-3.5 sm:px-4 py-2 border-b border-[#EFA4BC]/60 font-bold uppercase tracking-wider text-[#8B123D] flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 shrink-0" />
                SHIP TO / DELIVERY ADDRESS
              </span>
              {order.billingSameAsShipping && (
                <span className="text-[10px] font-semibold normal-case text-[#8B123D]/80">
                  Same as Billing Address
                </span>
              )}
            </div>
            <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-stone-700 invoice-shipto-row">
              <div className="min-w-0 break-words">
                <p className="text-sm font-bold text-stone-900">{shipName}</p>
                <p>Recipient Phone: {shipPhone}</p>
              </div>
              <div className="sm:text-right text-stone-600 min-w-0 break-words invoice-shipto-addr">
                <p>{shipStreet}</p>
                <p>
                  {shipCity}, {shipState} – {shipPincode}
                </p>
              </div>
            </div>
          </div>

          {/* Product Details: Mobile Card List (hidden on >=640px, Print, and PDF Export) */}
          <div className="sm:hidden space-y-2.5 invoice-mobile-only">
            <div className="bg-[#8B123D] text-white px-3.5 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider">
              Order Items ({items.length})
            </div>
            {items.map((item, idx) => {
              const orig = Number(item.originalPrice) || 0;
              const sell = Number(item.price) || 0;
              const itemDiscount =
                orig > sell ? (orig - sell) * Number(item.quantity || 1) : 0;
              const lineTotal = sell * Number(item.quantity || 1);
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-[#EFA4BC]/80 bg-white p-3 space-y-2 text-xs"
                >
                  <div className="flex items-start gap-2.5">
                    {item.image && (
                      <img
                        src={resolveImageUrl(item.image)}
                        alt={item.name}
                        crossOrigin="anonymous"
                        className="w-12 h-14 rounded-lg object-cover border border-[#EFA4BC]/60 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-stone-900 break-words leading-snug">
                        {idx + 1}. {item.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="px-2 py-0.5 rounded-full bg-[#FCE4EC] text-[#8B123D] text-[11px] font-semibold">
                          {item.ageGroup}
                        </span>
                        <span className="text-stone-500">
                          Qty: <strong className="text-stone-800">{item.quantity}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#FCE4EC] text-[11px]">
                    <div className="text-stone-600">
                      Unit:{' '}
                      <span className="font-semibold text-stone-900 tabular-nums">
                        {formatINR(sell)}
                      </span>
                      {itemDiscount > 0 && (
                        <span className="ml-2 text-emerald-700 font-semibold tabular-nums">
                          (-{formatINR(itemDiscount)})
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-[#8B123D] text-xs tabular-nums">
                      Total: {formatINR(lineTotal)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Product Details Table (Tablet/Desktop, Print & PDF Export) */}
          <div className="hidden sm:block rounded-2xl border border-[#EFA4BC]/80 overflow-hidden invoice-desktop-table">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#8B123D] text-white uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5">Size</th>
                    <th className="px-3 py-2.5 text-center">Qty</th>
                    <th className="px-3 py-2.5 text-right">Unit Price</th>
                    <th className="px-3 py-2.5 text-right">Discount</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FCE4EC]">
                  {items.map((item, idx) => {
                    const orig = Number(item.originalPrice) || 0;
                    const sell = Number(item.price) || 0;
                    const itemDiscount =
                      orig > sell ? (orig - sell) * Number(item.quantity || 1) : 0;
                    const lineTotal = sell * Number(item.quantity || 1);
                    return (
                      <tr key={idx} className="bg-white">
                        <td className="px-3 py-3 font-semibold text-stone-500">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2.5">
                            {item.image && (
                              <img
                                src={resolveImageUrl(item.image)}
                                alt={item.name}
                                crossOrigin="anonymous"
                                className="w-10 h-12 rounded-lg object-cover border border-[#EFA4BC]/60 shrink-0"
                              />
                            )}
                            <span className="font-semibold text-stone-900 break-words">
                              {item.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-[#8B123D] font-semibold whitespace-nowrap">
                          {item.ageGroup}
                        </td>
                        <td className="px-3 py-3 text-center font-semibold">
                          {item.quantity}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {formatINR(sell)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-emerald-700">
                          {itemDiscount > 0 ? `-${formatINR(itemDiscount)}` : '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-bold text-stone-900 tabular-nums">
                          {formatINR(lineTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment Info & Order Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 sm:gap-4 items-start invoice-summary-grid invoice-break-avoid">
            <div className="sm:col-span-6 rounded-2xl border border-[#EFA4BC]/80 bg-[#FCE4EC]/35 p-3.5 sm:p-4 space-y-2 text-xs min-w-0 invoice-summary-col">
              <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#8B123D]">
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                Payment Information
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">Payment Method:</span>
                <strong className="text-stone-900 text-right">
                  {order.paymentMethod === 'COD'
                    ? 'CASH ON DELIVERY'
                    : order.paymentMethod || 'WhatsApp'}
                </strong>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-stone-500">Payment Status:</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getPaymentBadgeClass(
                    order.paymentStatus
                  )}`}
                >
                  {order.paymentStatus || 'Pending'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-stone-500">Order Status:</span>
                <strong className="text-[#8B123D] text-right">{order.orderStatus}</strong>
              </div>
              {(order.transactionId || order.paymentReference) && (
                <div className="flex justify-between gap-2">
                  <span className="text-stone-500 shrink-0">Transaction ID / UTR:</span>
                  <strong className="font-mono text-stone-900 break-all text-right">
                    {order.transactionId || order.paymentReference}
                  </strong>
                </div>
              )}
              {order.paymentStatus === 'Rejected' && order.paymentRejectionReason && (
                <p className="text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 break-words">
                  Rejection Reason: {order.paymentRejectionReason}
                </p>
              )}
            </div>

            <div className="sm:col-span-6 rounded-2xl border border-[#EFA4BC] bg-white p-3.5 sm:p-4 space-y-2 text-xs min-w-0 invoice-summary-col">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="font-semibold tabular-nums">{formatINR(subtotal)}</span>
              </div>
              {productDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Product Discount</span>
                  <span className="font-semibold tabular-nums">
                    -{formatINR(productDiscount)}
                  </span>
                </div>
              )}
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>
                    Coupon Discount{order.couponCode ? ` (${order.couponCode})` : ''}
                  </span>
                  <span className="font-semibold tabular-nums">
                    -{formatINR(couponDiscount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-stone-600">
                <span>Shipping Charges</span>
                <span className="font-semibold tabular-nums text-emerald-700">
                  {shippingCharges > 0 ? formatINR(shippingCharges) : 'FREE'}
                </span>
              </div>
              {codCharges > 0 && (
                <div className="flex justify-between text-stone-600">
                  <span>COD Charges</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(codCharges)}
                  </span>
                </div>
              )}
              {gstAmount > 0 && store.gstin && (
                <div className="flex justify-between text-stone-600">
                  <span>GST Included</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(gstAmount)}
                  </span>
                </div>
              )}
              <div className="border-t border-[#EFA4BC] pt-2.5 mt-2 flex justify-between items-baseline gap-2">
                <span className="text-sm font-bold text-[#8B123D] uppercase">
                  Grand Total
                </span>
                <span className="text-xl sm:text-2xl font-extrabold text-[#8B123D] tabular-nums">
                  {formatINR(order.totalAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Luxury Boutique Footer */}
          <div className="rounded-2xl bg-[#FCE4EC]/45 border border-[#EFA4BC]/80 p-3.5 sm:p-4 space-y-2.5 text-[11px] text-stone-600 invoice-break-avoid">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EFA4BC]/60 pb-2.5 invoice-footer-row">
              <div>
                <p className="font-display text-sm font-bold text-[#8B123D]">
                  Thank you for shopping with us!
                </p>
                <p className="text-[11px] font-semibold text-[#8B123D]/80">
                  Tradition in Every Outfit • Swara Ethnics
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-stone-700 min-w-0">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-[#8B123D] shrink-0" />
                  +{String(store.whatsappNumber || '919925917011').replace(/\D/g, '')}
                </span>
                <span className="inline-flex items-center gap-1 break-all sm:break-words">
                  <Globe className="w-3 h-3 text-[#8B123D] shrink-0" />
                  {store.websiteUrl}
                </span>
                {store.gstin && (
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <ShieldCheck className="w-3 h-3 text-[#8B123D] shrink-0" />
                    GSTIN: {store.gstin}
                  </span>
                )}
              </div>
            </div>
            <p className="leading-relaxed text-stone-500">
              <strong>Policy &amp; Terms:</strong> Handcrafted girls ethnic wear follows a No
              Return &amp; No Exchange policy, except for defective, damaged, incorrect, or
              misrepresented items reported within 48 hours of delivery with unboxing proof.
              Subject to Ahmedabad, Gujarat jurisdiction &amp; published Swara Ethnics Terms
              &amp; Conditions.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
