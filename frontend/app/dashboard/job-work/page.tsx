'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Select from 'react-select';
import toast from 'react-hot-toast';
import { Plus, Truck, FileSpreadsheet, FileText, Trash2, Search, RotateCcw, Boxes, Cog, ListChecks } from 'lucide-react';
import apiClient from '@/services/apiClient';
import { useAuth } from '@/contexts/AuthContext';
import { LegacyPageHeader } from '@/components/ui/LegacyPageHeader';
import { formatContractDate } from '@/utils/dateFormatter';

type SectionKey = 'stock' | 'prod' | 'disp' | 'jc';

interface SubContractor {
  id: number;
  name: string;
}

interface RmStockRow {
  item_id: number;
  item_name: string;
  unit_name: string;
  sent_qty: number;
  returned_qty: number;
  consumed_qty: number;
  scrap_qty: number;
  balance_qty: number;
}

interface ProducedStockRow {
  item_id: number;
  item_name: string;
  unit_name: string;
  produced_qty: number;
  returned_self_qty: number;
  sent_other_qty: number;
  balance_qty: number;
}

interface JcWiseRow {
  challan_id: number;
  challan_no: string;
  jc_date: string;
  processing_type: string;
  item_id: number;
  item_name: string;
  unit_name: string;
  sent_qty: number;
  received_qty: number;
  pending_receive_qty: number;
  consumed_qty: number;
  scrap_qty: number;
  pending_qty: number;
}

interface ProductionRow {
  id: number;
  production_no: string;
  production_date: string;
  jc_no: string | null;
  input_summary: string | null;
  output_summary: string | null;
}

interface DispatchRow {
  id: number;
  dispatch_date: string;
  dispatch_type: string;
  target_company_name: string;
  challan_no: string | null;
  main_jc_no: string | null;
  item_name: string;
  unit_name: string;
  no_of_spools: number;
  gross_weight: number;
  tare_weight: number;
  qty: number;
  total_amount: number;
}

interface DashboardData {
  subContractors: SubContractor[];
  selectedSubId: number;
  rmStock: RmStockRow[];
  producedStock: ProducedStockRow[];
  jcWiseStock: JcWiseRow[];
  summary: {
    rm_sent: number;
    rm_consumed: number;
    rm_scrap: number;
    rm_balance: number;
    fg_produced: number;
    fg_returned_self: number;
    fg_sent_other: number;
    fg_balance: number;
  };
  productions: ProductionRow[];
  dispatches: DispatchRow[];
}

const fmt = (n: number | string | undefined, decimals = 2) =>
  Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

export default function JobWorkDashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const initialSubId = searchParams.get('sub_contractors_id') || '';
  const [selectedSubId, setSelectedSubId] = useState<string>(initialSubId);
  const [quickSearch, setQuickSearch] = useState('');
  const [activeSection, setActiveSection] = useState<SectionKey>('stock');

  useEffect(() => {
    const paramSub = searchParams.get('sub_contractors_id') || '';
    setSelectedSubId(paramSub);
  }, [searchParams]);

  const { data, isLoading, isError, error } = useQuery<DashboardData>({
    queryKey: ['jobWorkDashboard', user?.db, selectedSubId],
    queryFn: async () => {
      const res = await apiClient.get('/job-work/dashboard', {
        params: selectedSubId ? { sub_contractors_id: selectedSubId } : {},
      });
      return res.data.data;
    },
  });

  const deleteProductionMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/job-work/production/${id}`);
    },
    onSuccess: () => {
      toast.success('Production entry deleted.');
      queryClient.invalidateQueries({ queryKey: ['jobWorkDashboard'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || err?.message || 'Could not delete production');
    },
  });

  const deleteDispatchMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/job-work/dispatch/${id}`);
    },
    onSuccess: () => {
      toast.success('Dispatch entry deleted.');
      queryClient.invalidateQueries({ queryKey: ['jobWorkDashboard'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || err?.message || 'Could not delete dispatch');
    },
  });

  const effectiveSubId = selectedSubId || (data?.selectedSubId ? String(data.selectedSubId) : '');
  const vendorOptions = (data?.subContractors || []).map((s) => ({
    value: String(s.id),
    label: s.name,
  }));

  const handleVendorChange = (val: string) => {
    setSelectedSubId(val);
    router.push(val ? `/dashboard/job-work?sub_contractors_id=${val}` : '/dashboard/job-work');
  };

  const handleReset = () => {
    setSelectedSubId('');
    setQuickSearch('');
    router.push('/dashboard/job-work');
  };

  const downloadBlob = async (url: string, filename: string, openInTab = false) => {
    try {
      const res = await apiClient.get(url, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(res.data);
      if (openInTab) {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Download failed');
    }
  };

  const q = quickSearch.trim().toLowerCase();
  const matchesQuery = (...fields: Array<string | number | null | undefined>) => {
    if (!q) return true;
    return fields.some((f) => String(f ?? '').toLowerCase().includes(q));
  };

  const rmStock = (data?.rmStock || []).filter((r) => matchesQuery(r.item_name, r.unit_name));
  const producedStock = (data?.producedStock || []).filter((p) => matchesQuery(p.item_name, p.unit_name));
  const productions = (data?.productions || []).filter((p) =>
    matchesQuery(p.production_no, p.jc_no, p.input_summary, p.output_summary)
  );
  const dispatches = (data?.dispatches || []).filter((d) =>
    matchesQuery(d.dispatch_type, d.target_company_name, d.challan_no, d.main_jc_no, d.item_name)
  );
  const jcWiseStock = (data?.jcWiseStock || []).filter((j) =>
    matchesQuery(j.challan_no, j.item_name, j.processing_type)
  );

  return (
    <main className="space-y-4">
      <LegacyPageHeader title="Job Work Manager" />

      {/* TOP FILTER & ACTION BAR */}
      <div className="bg-white border rounded-lg p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Vendor / Sub-Contractor
            </label>
            <Select
              instanceId="jw-vendor-select"
              isSearchable
              options={vendorOptions}
              value={vendorOptions.find((o) => o.value === effectiveSubId) || null}
              onChange={(opt) => handleVendorChange(opt?.value || '')}
              placeholder="Select Sub-Contractor..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Quick Search
            </label>
            <input
              type="text"
              className="w-full border border-slate-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500"
              placeholder="Search Item, Challan No, Company..."
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => queryClient.invalidateQueries({ queryKey: ['jobWorkDashboard'] })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium"
            >
              <Search className="w-4 h-4" /> Search
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </button>
          </div>
        </div>

        <hr className="border-slate-200" />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/job-work/add-production?sub_contractors_id=${effectiveSubId}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Production
            </Link>
            <Link
              href={`/dashboard/job-work/add-dispatch?sub_contractors_id=${effectiveSubId}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
            >
              <Truck className="w-3.5 h-3.5" /> Return / Dispatch
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  `/job-work/export/job-work?sub_contractors_id=${effectiveSubId}`,
                  'job-work-report.xlsx'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Job Work Excel
            </button>
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  `/job-work/export/dispatch?sub_contractors_id=${effectiveSubId}`,
                  'job-work-dispatch-report.xlsx'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Dispatch Excel
            </button>
          </div>
        </div>
      </div>

      {isError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm">
          {(error as any)?.response?.data?.error?.message || (error as any)?.message || 'Failed to load Job Work data.'}
        </div>
      )}

      {/* VIEW SWITCHER */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveSection('stock')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold ${
            activeSection === 'stock' ? 'bg-blue-600 text-white' : 'bg-sky-500 text-white hover:bg-sky-600'
          }`}
        >
          <Boxes className="w-3.5 h-3.5" /> Stock Summary
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('prod')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold ${
            activeSection === 'prod' ? 'bg-blue-600 text-white' : 'bg-sky-500 text-white hover:bg-sky-600'
          }`}
        >
          <Cog className="w-3.5 h-3.5" /> Production Entries ({data?.productions?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('disp')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold ${
            activeSection === 'disp' ? 'bg-blue-600 text-white' : 'bg-sky-500 text-white hover:bg-sky-600'
          }`}
        >
          <Truck className="w-3.5 h-3.5" /> Dispatches / Returns ({data?.dispatches?.length || 0})
        </button>
        {(data?.jcWiseStock?.length || 0) > 0 && (
          <button
            type="button"
            onClick={() => setActiveSection('jc')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold ${
              activeSection === 'jc' ? 'bg-blue-600 text-white' : 'bg-sky-500 text-white hover:bg-sky-600'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" /> JC-Wise Pending ({data?.jcWiseStock?.length || 0})
          </button>
        )}
      </div>

      {/* SECTION 1: STOCK SUMMARY */}
      {activeSection === 'stock' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Raw Material Stock */}
          <div className="bg-white border rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b flex items-center justify-between bg-slate-50">
              <h3 className="font-semibold text-slate-800 text-sm">Raw Material Stock at Vendor</h3>
              <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-xs font-semibold">
                Pending: {fmt(data?.summary?.rm_balance)}
              </span>
            </div>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b sticky top-0">
                  <tr>
                    <th className="p-2.5">#</th>
                    <th className="p-2.5">Raw Material</th>
                    <th className="p-2.5">Received</th>
                    <th className="p-2.5">Used</th>
                    <th className="p-2.5">Pending</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr><td colSpan={5} className="p-4 text-center text-slate-500">Loading...</td></tr>
                  ) : rmStock.length ? (
                    rmStock.map((rm, idx) => {
                      const usedTotal = Number(rm.consumed_qty) + Number(rm.scrap_qty) + Number(rm.returned_qty);
                      return (
                        <tr key={rm.item_id} className="border-b hover:bg-slate-50">
                          <td className="p-2.5">{idx + 1}</td>
                          <td className="p-2.5">
                            {rm.item_name} <span className="text-slate-400">({rm.unit_name})</span>
                          </td>
                          <td className="p-2.5">{fmt(rm.sent_qty)}</td>
                          <td className="p-2.5">{fmt(usedTotal)}</td>
                          <td className="p-2.5">
                            <span
                              className={`px-2 py-0.5 rounded text-white font-semibold ${
                                rm.balance_qty > 0 ? 'bg-amber-500' : rm.balance_qty < 0 ? 'bg-red-600' : 'bg-slate-400'
                              }`}
                            >
                              {fmt(rm.balance_qty)}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr><td colSpan={5} className="p-4 text-center text-slate-500">No Raw Material received yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Produced Items Stock */}
          <div className="bg-white border rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b flex items-center justify-between bg-slate-50">
              <h3 className="font-semibold text-slate-800 text-sm">Produced Items Stock</h3>
              <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-xs font-semibold">
                Ready: {fmt(data?.summary?.fg_balance)}
              </span>
            </div>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b sticky top-0">
                  <tr>
                    <th className="p-2.5">#</th>
                    <th className="p-2.5">Produced Item</th>
                    <th className="p-2.5">Produced</th>
                    <th className="p-2.5">Dispatched</th>
                    <th className="p-2.5">Ready Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr><td colSpan={5} className="p-4 text-center text-slate-500">Loading...</td></tr>
                  ) : producedStock.length ? (
                    producedStock.map((fg, idx) => {
                      const dispTotal = Number(fg.returned_self_qty) + Number(fg.sent_other_qty);
                      return (
                        <tr key={fg.item_id} className="border-b hover:bg-slate-50">
                          <td className="p-2.5">{idx + 1}</td>
                          <td className="p-2.5">
                            {fg.item_name} <span className="text-slate-400">({fg.unit_name})</span>
                          </td>
                          <td className="p-2.5">{fmt(fg.produced_qty)}</td>
                          <td className="p-2.5">
                            {fmt(dispTotal)}
                            {dispTotal > 0 && (
                              <div className="text-[11px] text-slate-400">
                                Self: {fmt(fg.returned_self_qty)} | Other: {fmt(fg.sent_other_qty)}
                              </div>
                            )}
                          </td>
                          <td className="p-2.5">
                            <span
                              className={`px-2 py-0.5 rounded text-white font-semibold ${
                                fg.balance_qty > 0 ? 'bg-emerald-600' : 'bg-slate-400'
                              }`}
                            >
                              {fmt(fg.balance_qty)}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr><td colSpan={5} className="p-4 text-center text-slate-500">No production entries yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: PRODUCTION ENTRIES */}
      {activeSection === 'prod' && (
        <div className="bg-white border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center justify-between bg-slate-50">
            <h3 className="font-semibold text-slate-800 text-sm">Production Entries</h3>
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  `/job-work/export/job-work?sub_contractors_id=${effectiveSubId}`,
                  'job-work-report.xlsx'
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b">
                <tr>
                  <th className="p-2.5">Prod No</th>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">JC No</th>
                  <th className="p-2.5">Input Raw Material</th>
                  <th className="p-2.5">Produced Items</th>
                  <th className="p-2.5">Action</th>
                </tr>
              </thead>
              <tbody>
                {productions.length ? (
                  productions.map((pr) => (
                    <tr key={pr.id} className="border-b hover:bg-slate-50">
                      <td className="p-2.5 font-semibold">{pr.production_no}</td>
                      <td className="p-2.5">{formatContractDate(pr.production_date)}</td>
                      <td className="p-2.5">{pr.jc_no || '-'}</td>
                      <td className="p-2.5">{pr.input_summary || '-'}</td>
                      <td className="p-2.5">{pr.output_summary || '-'}</td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          title="Delete Production Entry"
                          onClick={() => {
                            if (confirm('Delete this production entry?')) {
                              deleteProductionMutation.mutate(pr.id);
                            }
                          }}
                          className="text-red-600 hover:text-red-800"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={6} className="p-6 text-center text-slate-500">No Data Available</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 3: DISPATCHES & RETURNS */}
      {activeSection === 'disp' && (
        <div className="bg-white border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b flex items-center justify-between bg-slate-50">
            <h3 className="font-semibold text-slate-800 text-sm">Dispatches &amp; Returns</h3>
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  `/job-work/export/dispatch?sub_contractors_id=${effectiveSubId}`,
                  'job-work-dispatch-report.xlsx'
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b">
                <tr>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Target Company</th>
                  <th className="p-2.5">Challan No</th>
                  <th className="p-2.5">Main JC</th>
                  <th className="p-2.5">Item</th>
                  <th className="p-2.5">Spools</th>
                  <th className="p-2.5">Gross Wt</th>
                  <th className="p-2.5">Tare Wt</th>
                  <th className="p-2.5">Net Wt</th>
                  <th className="p-2.5">Total Amt</th>
                  <th className="p-2.5">Action</th>
                </tr>
              </thead>
              <tbody>
                {dispatches.length ? (
                  dispatches.map((dp) => (
                    <tr key={dp.id} className="border-b hover:bg-slate-50">
                      <td className="p-2.5">{formatContractDate(dp.dispatch_date)}</td>
                      <td className="p-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-white text-[11px] font-semibold ${
                            dp.dispatch_type === 'Return to Self' ? 'bg-sky-500' : 'bg-amber-500'
                          }`}
                        >
                          {dp.dispatch_type}
                        </span>
                      </td>
                      <td className="p-2.5">{dp.target_company_name}</td>
                      <td className="p-2.5">{dp.challan_no || '-'}</td>
                      <td className="p-2.5">{dp.main_jc_no || '-'}</td>
                      <td className="p-2.5">{dp.item_name}</td>
                      <td className="p-2.5">{Number(dp.no_of_spools || 0)}</td>
                      <td className="p-2.5">{fmt(dp.gross_weight, 3)}</td>
                      <td className="p-2.5">{fmt(dp.tare_weight, 3)}</td>
                      <td className="p-2.5 font-semibold">
                        {fmt(dp.qty, 3)} <span className="font-normal text-slate-500">{dp.unit_name}</span>
                      </td>
                      <td className="p-2.5">{fmt(dp.total_amount, 2)}</td>
                      <td className="p-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          title="Download DC Challan PDF"
                          onClick={() =>
                            downloadBlob(
                              `/job-work/dispatch/${dp.id}/pdf?download=1`,
                              `Job-Work-DC-${dp.challan_no || dp.id}.pdf`,
                              true
                            )
                          }
                          className="text-red-600 hover:text-red-800"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Delete Dispatch Entry"
                          onClick={() => {
                            if (confirm('Delete this dispatch entry?')) {
                              deleteDispatchMutation.mutate(dp.id);
                            }
                          }}
                          className="text-slate-500 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={12} className="p-6 text-center text-slate-500">No Data Available</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 4: JC-WISE PENDING */}
      {activeSection === 'jc' && (
        <div className="bg-white border rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b bg-slate-50">
            <h3 className="font-semibold text-slate-800 text-sm">JC-Wise Raw Material Pending</h3>
          </div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b sticky top-0">
                <tr>
                  <th className="p-2.5">#</th>
                  <th className="p-2.5">Challan No</th>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Raw Material</th>
                  <th className="p-2.5">JC Sent</th>
                  <th className="p-2.5">Vendor Recv.</th>
                  <th className="p-2.5">Prod. Used</th>
                  <th className="p-2.5">Pending Prod.</th>
                  <th className="p-2.5">Action</th>
                </tr>
              </thead>
              <tbody>
                {jcWiseStock.map((jcRow, idx) => {
                  const used = Number(jcRow.consumed_qty) + Number(jcRow.scrap_qty);
                  return (
                    <tr key={`${jcRow.challan_id}-${jcRow.item_id}`} className="border-b hover:bg-slate-50">
                      <td className="p-2.5">{idx + 1}</td>
                      <td className="p-2.5 font-semibold">{jcRow.challan_no}</td>
                      <td className="p-2.5">{formatContractDate(jcRow.jc_date)}</td>
                      <td className="p-2.5">
                        {jcRow.item_name} <span className="text-slate-400">({jcRow.unit_name})</span>
                      </td>
                      <td className="p-2.5">{fmt(jcRow.sent_qty)}</td>
                      <td className="p-2.5">
                        {fmt(jcRow.received_qty)}
                        {jcRow.pending_receive_qty > 0 && (
                          <div className="text-[11px] text-red-600">
                            Not Recv: {fmt(jcRow.pending_receive_qty)}
                          </div>
                        )}
                      </td>
                      <td className="p-2.5">{fmt(used)}</td>
                      <td className="p-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-white font-semibold ${
                            jcRow.pending_qty > 0
                              ? 'bg-red-600'
                              : jcRow.received_qty > 0
                              ? 'bg-emerald-600'
                              : 'bg-slate-400'
                          }`}
                        >
                          {fmt(jcRow.pending_qty)}
                        </span>
                      </td>
                      <td className="p-2.5 space-x-1">
                        {jcRow.pending_receive_qty > 0 && (
                          <Link
                            href="/dashboard/jc-receive/create"
                            className="inline-block px-2 py-1 rounded bg-sky-500 hover:bg-sky-600 text-white font-semibold"
                          >
                            Receive JC
                          </Link>
                        )}
                        {jcRow.pending_qty > 0 ? (
                          <Link
                            href={`/dashboard/job-work/add-production?sub_contractors_id=${effectiveSubId}&challan_id=${jcRow.challan_id}`}
                            className="inline-block px-2 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                          >
                            Add Production
                          </Link>
                        ) : jcRow.pending_receive_qty <= 0 ? (
                          <span className="px-2 py-0.5 rounded bg-sky-500 text-white font-semibold">
                            Completed
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
