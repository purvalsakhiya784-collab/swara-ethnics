import { useEffect, useState } from 'react';
import { Banknote, CreditCard, MessageCircle, Save, ShieldCheck } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY } from '../utils/formatters';

export default function AdminPaymentSettingsPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [settings, setSettings] = useState({
    codEnabled: false,
    whatsappEnabled: true,
    razorpayEnabled: false,
    updatedAt: null,
    updatedBy: null,
  });
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const loadSettings = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (!lastUpdated) setLoading(true);
    try {
      const { data } = await api.get('/admin/payment-settings');
      if (data?.settings) {
        setSettings(data.settings);
      }
      setRazorpayConfigured(Boolean(data?.razorpayConfigured));
      setHasUnsavedChanges(false);
      setLastUpdated(new Date());
      if (isManual) showToast('Payment settings refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load payment settings'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMethod = (key) => {
    if (key === 'razorpayEnabled' && !razorpayConfigured) {
      showToast(
        'Online Payment (Razorpay) requires valid Razorpay credentials configured on the server.',
        'error'
      );
      return;
    }
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
    setHasUnsavedChanges(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/admin/payment-settings', {
        codEnabled: settings.codEnabled,
        whatsappEnabled: settings.whatsappEnabled,
        razorpayEnabled: razorpayConfigured ? settings.razorpayEnabled : false,
      });
      if (data?.settings) setSettings(data.settings);
      setRazorpayConfigured(Boolean(data?.razorpayConfigured));
      setHasUnsavedChanges(false);
      showToast(data?.message || 'Payment settings saved');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save payment settings'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const cards = [
    {
      key: 'codEnabled',
      title: 'Cash on Delivery (COD)',
      description:
        'Allow customers to pay in cash or UPI upon delivery at their doorstep.',
      icon: Banknote,
      accentClass: 'bg-amber-50 text-[#8B1E3F] border-amber-200',
      disabled: false,
      helper: '',
    },
    {
      key: 'whatsappEnabled',
      title: 'WhatsApp Payment',
      description:
        'Customers reserve their order and complete UPI/GPay payment via WhatsApp with Admin verification.',
      icon: MessageCircle,
      accentClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      disabled: false,
      helper: '',
    },
    {
      key: 'razorpayEnabled',
      title: 'Online Payment (Razorpay)',
      description:
        'Instant online checkout via UPI, Debit/Credit Cards, and Netbanking.',
      icon: CreditCard,
      accentClass: 'bg-rose-50 text-[#8B1E3F] border-rose-200',
      disabled: !razorpayConfigured,
      helper: razorpayConfigured
        ? 'Razorpay credentials configured'
        : 'Server Razorpay credentials are not configured',
    },
  ];

  return (
    <AdminLayout
      title="Payment Settings"
      subtitle="Control which payment methods are available to customers at checkout"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <AdminRefreshButton
            onRefresh={() => loadSettings({ isManual: true })}
            refreshing={refreshing}
            lastUpdated={lastUpdated}
          />
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white rounded-2xl p-6 border animate-pulse h-52" />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-amber-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-stone-700">
              <ShieldCheck className="w-4 h-4 text-[#8B1E3F] shrink-0" />
              <span>
                Only enabled payment methods appear on the Checkout Page and are accepted by the order API.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {hasUnsavedChanges && (
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold">
                  Unsaved Changes
                </span>
              )}
              {settings.updatedAt && (
                <span className="text-stone-500">
                  Last updated {formatDateDDMMYYYY(settings.updatedAt)}
                  {settings.updatedBy?.name ? ` by ${settings.updatedBy.name}` : ''}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {cards.map((card) => {
              const Icon = card.icon;
              const enabled = Boolean(settings[card.key]);
              return (
                <div
                  key={card.key}
                  className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col justify-between gap-5 transition-all ${
                    enabled
                      ? 'border-amber-300 ring-1 ring-amber-200/70'
                      : 'border-stone-200'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${card.accentClass}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          enabled
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>

                    <div>
                      <h2 className="font-display text-lg font-bold text-stone-900">
                        {card.title}
                      </h2>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {card.description}
                      </p>
                      {card.helper && (
                        <p className="text-[11px] font-medium text-amber-800 mt-2">
                          {card.helper}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-stone-700">
                      {enabled ? 'Active on Checkout' : 'Hidden on Checkout'}
                    </span>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`Toggle ${card.title}`}
                      disabled={card.disabled}
                      onClick={() => toggleMethod(card.key)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#8B1E3F]/40 disabled:opacity-45 disabled:cursor-not-allowed ${
                        enabled ? 'bg-[#8B1E3F]' : 'bg-stone-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          enabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:opacity-50 text-white text-sm font-semibold shadow-sm"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Changes...' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
