import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Plus,
  Save,
  CheckCircle2,
  Trash2,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  History,
  Send,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY } from '../utils/formatters';

export default function AdminTermsPage() {
  const { showToast } = useToast();
  const [policies, setPolicies] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [title, setTitle] = useState('');
  const [version, setVersion] = useState('');
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const selectPolicy = (policy) => {
    if (!policy) return;
    setSelectedId(policy._id);
    setTitle(policy.title || 'Swara Ethnics – Terms & Conditions');
    setVersion(policy.version || '1.0');
    setSections(
      (policy.sections || []).map((s, idx) => ({
        sectionNumber: idx + 1,
        slug: s.slug || '',
        title: s.title || '',
        content: s.content || '',
      }))
    );
  };

  const loadPolicies = async (preferredId) => {
    setLoading(true);
    try {
      const { data } = await api.get('/terms/admin/all');
      const list = data.policies || [];
      setPolicies(list);
      const target =
        list.find((p) => p._id === preferredId) ||
        list.find((p) => p.isPublished) ||
        list[0];
      if (target) selectPolicy(target);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load Terms & Conditions'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolicies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedPolicy = policies.find((p) => p._id === selectedId);

  const handleCreateNewVersion = async () => {
    const nextNum =
      policies.reduce((max, p) => Math.max(max, Number(p.versionNumber) || 0), 0) + 1;
    setSaving(true);
    try {
      const { data } = await api.post('/terms/admin', {
        title: title || 'Swara Ethnics – Terms & Conditions',
        version: `${nextNum}.0`,
        sections:
          sections.length > 0
            ? sections
            : [{ title: 'Introduction', content: 'Enter policy details here.' }],
        publishNow: false,
      });
      showToast(`Created draft v${data.policy.version}`);
      await loadPolicies(data.policy._id);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to create new version'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (publishNow = false) => {
    if (!selectedId) return;
    setSaving(true);
    try {
      const { data } = await api.put(`/terms/admin/${selectedId}`, {
        title,
        version,
        sections,
        publishNow,
      });
      showToast(
        publishNow
          ? `Published Terms v${data.policy.version} live!`
          : `Saved Terms v${data.policy.version}`
      );
      await loadPolicies(data.policy._id);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save Terms & Conditions'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishVersion = async (policyId) => {
    setSaving(true);
    try {
      const { data } = await api.post(`/terms/admin/${policyId}/publish`);
      showToast(`Published Terms v${data.policy.version} live!`);
      await loadPolicies(data.policy._id);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to publish version'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVersion = async (policy) => {
    if (policy.isPublished) {
      showToast('Cannot delete the currently published version', 'error');
      return;
    }
    if (!window.confirm(`Delete Terms v${policy.version}?`)) return;
    try {
      await api.delete(`/terms/admin/${policy._id}`);
      showToast(`Deleted v${policy.version}`, 'info');
      await loadPolicies();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to delete version'), 'error');
    }
  };

  const updateSectionField = (idx, field, value) => {
    setSections((prev) =>
      prev.map((sec, i) => (i === idx ? { ...sec, [field]: value } : sec))
    );
  };

  const moveSection = (idx, direction) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= sections.length) return;
    setSections((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy.map((s, i) => ({ ...s, sectionNumber: i + 1 }));
    });
  };

  const addSection = () => {
    setSections((prev) => [
      ...prev,
      {
        sectionNumber: prev.length + 1,
        slug: '',
        title: `New Section ${prev.length + 1}`,
        content: '',
      },
    ]);
  };

  const removeSection = (idx) => {
    if (sections.length <= 1) {
      showToast('Policy must have at least one section', 'error');
      return;
    }
    setSections((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((s, i) => ({ ...s, sectionNumber: i + 1 }))
    );
  };

  return (
    <AdminLayout
      title="Terms & Conditions Manager"
      subtitle="Manage legal sections, policy versions, and live storefront publication"
      actions={
        <div className="flex items-center gap-2">
          <Link
            to="/terms-and-conditions"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:border-[#8B1E3F] hover:text-[#8B1E3F]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Live Page
          </Link>
          <button
            type="button"
            onClick={handleCreateNewVersion}
            disabled={saving || loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            New Version
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="bg-white rounded-2xl border p-8 h-96 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Version History Sidebar */}
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-amber-200/80 p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-stone-100 pb-3">
              <History className="w-4 h-4 text-[#8B1E3F]" />
              <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                Policy Version History
              </h2>
            </div>

            <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
              {policies.map((p) => {
                const isSelected = p._id === selectedId;
                return (
                  <div
                    key={p._id}
                    onClick={() => selectPolicy(p)}
                    className={`rounded-xl border p-3.5 cursor-pointer transition-all space-y-2 ${
                      isSelected
                        ? 'border-[#8B1E3F] bg-[#FDF2F5]'
                        : 'border-stone-200 hover:border-amber-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-stone-900">
                        Version {p.version}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          p.isPublished
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'draft'
                            ? 'bg-amber-100 text-[#8B1E3F]'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {p.isPublished ? 'Published' : p.status}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500">
                      Updated: {formatDateDDMMYYYY(p.lastUpdated || p.updatedAt)} •{' '}
                      {(p.sections || []).length} sections
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      {!p.isPublished && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePublishVersion(p._id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Publish
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteVersion(p);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Section-Wise Editor */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-amber-200/80 p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#8B1E3F]" />
                <div>
                  <h2 className="font-display text-xl font-bold text-[#8B1E3F]">
                    Editing Version {selectedPolicy?.version || version}
                  </h2>
                  <p className="text-xs text-stone-500">
                    {selectedPolicy?.isPublished
                      ? 'Currently live on customer website & checkout.'
                      : 'Draft/archived version — click Publish Live to activate.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#8B1E3F] text-[#8B1E3F] hover:bg-amber-50 text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D97706] hover:bg-amber-600 text-white text-xs font-semibold shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  Save &amp; Publish Live
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Policy Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Version Label
                </label>
                <input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-stone-800">
                  Policy Sections ({sections.length})
                </h3>
                <button
                  type="button"
                  onClick={addSection}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-100 text-[#8B1E3F] hover:bg-amber-200 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Section
                </button>
              </div>

              {sections.map((sec, idx) => (
                <div
                  key={`${idx}-${sec.sectionNumber}`}
                  className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#8B1E3F]">
                      Section {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveSection(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 rounded-lg border bg-white text-stone-600 disabled:opacity-40"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSection(idx, 1)}
                        disabled={idx === sections.length - 1}
                        className="p-1 rounded-lg border bg-white text-stone-600 disabled:opacity-40"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSection(idx)}
                        className="p-1 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50"
                        title="Remove section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) => updateSectionField(idx, 'title', e.target.value)}
                    placeholder="Section heading"
                    className="w-full px-3 py-2 text-sm font-semibold bg-white border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    value={sec.content}
                    onChange={(e) => updateSectionField(idx, 'content', e.target.value)}
                    placeholder="Section legal text"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
