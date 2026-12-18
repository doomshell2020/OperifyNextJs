'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import Select from 'react-select';
import toast from 'react-hot-toast';
import { Trash2, Plus } from 'lucide-react';
import apiClient from '@/services/apiClient';
import { useAuth } from '@/contexts/AuthContext';
import { LegacyPageHeader } from '@/components/ui/LegacyPageHeader';
import { ItemAutocomplete, AutocompleteOption } from '@/components/jobWork/ItemAutocomplete';
import { formatContractDate } from '@/utils/dateFormatter';

interface ProductionOptionsData {
  subContractors: Array<{ id: number; name: string }>;
  selectedSubId: number;
  rmStock: Array<{ item_id: number; item_name: string; unit_name: string; balance_qty: number }>;
  jcs: Array<{ id: number; challan_no: string; jc_date: string }>;
  allItems: Array<{ id: number; item_name: string; itemtype: string; unit_name: string }>;
  nextProdNo: string;
}

interface InputRow {
  item_id: string;
  consumed_qty: string;
  scrap_qty: string;
}

interface OutputRow {
  item_id: string;
  produced_qty: string;
  manual: boolean;
}

export default function AddJobWorkProductionPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const paramSubId = searchParams.get('sub_contractors_id') || '';
  const paramChallanId = searchParams.get('challan_id') || '';

  const [subId, setSubId] = useState(paramSubId);
  const [challanId, setChallanId] = useState(paramChallanId);
  const [productionNo, setProductionNo] = useState('');
  const [productionDate, setProductionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');

  const [inputs, setInputs] = useState<InputRow[]>([{ item_id: '', consumed_qty: '', scrap_qty: '0' }]);
  const [outputs, setOutputs] = useState<OutputRow[]>([{ item_id: '', produced_qty: '', manual: false }]);

  const { data } = useQuery<ProductionOptionsData>({
    queryKey: ['jobWorkProdOptions', user?.db, subId],
    queryFn: async () => {
      const res = await apiClient.get('/job-work/production/options', {
        params: subId ? { sub_contractors_id: subId } : {},
      });
      return res.data.data;
    },
  });

  useEffect(() => {
    if (data) {
      if (!subId && data.selectedSubId) setSubId(String(data.selectedSubId));
      if (!productionNo && data.nextProdNo) setProductionNo(data.nextProdNo);
    }
  }, [data, subId, productionNo]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        sub_contractors_id: Number(subId || data?.selectedSubId || 0),
        challan_id: challanId ? Number(challanId) : null,
        production_no: productionNo,
        production_date: productionDate,
        remarks,
        inputs: inputs.map((r) => ({
          item_id: Number(r.item_id || 0),
          consumed_qty: Number(r.consumed_qty || 0),
          scrap_qty: Number(r.scrap_qty || 0),
        })),
        outputs: outputs.map((r) => ({
          item_id: Number(r.item_id || 0),
          produced_qty: Number(r.produced_qty || 0),
        })),
      };
      const res = await apiClient.post('/job-work/production', payload);
      return res.data.data;
    },
    onSuccess: (res) => {
      toast.success(`Production Entry ${res.production_no} saved successfully.`);
      const effectiveSub = subId || (data?.selectedSubId ? String(data.selectedSubId) : '');
      router.push(`/dashboard/job-work?sub_contractors_id=${effectiveSub}`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || err?.message || 'Error saving production');
    },
  });

  const effectiveSubId = subId || (data?.selectedSubId ? String(data.selectedSubId) : '');
  const vendorOptions = (data?.subContractors || []).map((s) => ({
    value: String(s.id),
    label: s.name,
  }));

  const rmOptions: AutocompleteOption[] = (data?.rmStock || []).map((rm) => ({
    id: String(rm.item_id),
    label: `${rm.item_name} (Avail: ${Number(rm.balance_qty).toFixed(2)} ${rm.unit_name})`,
  }));

  const fgOptions: AutocompleteOption[] = (data?.allItems || []).map((it) => ({
    id: String(it.id),
    label: `${it.item_name} [${it.itemtype} - ${it.unit_name}]`,
  }));

  const syncAutoOutput = (nextInputs: InputRow[], nextOutputs: OutputRow[]) => {
    if (nextOutputs.length === 1 && !nextOutputs[0].manual) {
      const totalConsumed = nextInputs.reduce((sum, r) => sum + (Number(r.consumed_qty) || 0), 0);
      return [{ ...nextOutputs[0], produced_qty: totalConsumed > 0 ? String(Number(totalConsumed.toFixed(3))) : '' }];
    }
    return nextOutputs;
  };

  const totalIn = inputs.reduce(
    (sum, r) => sum + (Number(r.consumed_qty) || 0) + (Number(r.scrap_qty) || 0),
    0
  );
  const totalOut = outputs.reduce((sum, r) => sum + (Number(r.produced_qty) || 0), 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitMutation.mutate();
  };

  return (
    <main className="space-y-4">
      <LegacyPageHeader title="Job Work Production" />

      <div className="bg-white border rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b flex items-center justify-between bg-slate-50">
          <h3 className="font-semibold text-slate-800 text-sm">Add Job Work Production</h3>
          <Link
            href={`/dashboard/job-work?sub_contractors_id=${effectiveSubId}`}
            className="px-3 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            Back
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sub-Contractor <span className="text-red-600">*</span>
              </label>
              <Select
                instanceId="jwp-vendor"
                isSearchable
                options={vendorOptions}
                value={vendorOptions.find((o) => o.value === effectiveSubId) || null}
                onChange={(opt) => {
                  const val = opt?.value || '';
                  setSubId(val);
                  setInputs([{ item_id: '', consumed_qty: '', scrap_qty: '0' }]);
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reference JC No.</label>
              <select
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                value={challanId}
                onChange={(e) => setChallanId(e.target.value)}
              >
                <option value="">-- General / All JCs --</option>
                {(data?.jcs || []).map((jc) => (
                  <option key={`${jc.id}-${jc.challan_no}`} value={String(jc.id)}>
                    JC #{jc.challan_no}
                    {jc.jc_date ? ` (${formatContractDate(jc.jc_date)})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Production No. <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                value={productionNo}
                onChange={(e) => setProductionNo(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Production Date <span className="text-red-600">*</span>
              </label>
              <input
                type="date"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                value={productionDate}
                onChange={(e) => setProductionDate(e.target.value)}
                required
              />
            </div>
          </div>

          <hr />

          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-semibold text-slate-800 text-sm">Input Raw Materials Consumed</h4>
              <span className="text-xs text-slate-500">
                Total Input: <strong className="text-slate-800">{totalIn.toFixed(2)}</strong>
              </span>
            </div>
            <div className="overflow-visible">
              <table className="w-full border text-sm">
                <thead className="bg-slate-50 border-b text-xs">
                  <tr>
                    <th className="p-2 text-left w-1/2">Raw Material</th>
                    <th className="p-2 text-left w-1/5">Consumed Qty</th>
                    <th className="p-2 text-left w-1/5">Scrap / Loss Qty</th>
                    <th className="p-2 text-left w-[10%]">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {inputs.map((row, idx) => (
                    <tr key={idx} className="border-b">
                      <td className="p-2">
                        <ItemAutocomplete
                          options={rmOptions}
                          value={row.item_id}
                          onChange={(id) => {
                            const next = inputs.map((r, i) => (i === idx ? { ...r, item_id: id } : r));
                            setInputs(next);
                          }}
                          placeholder="Search Raw Material..."
                          required
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                          placeholder="0.00"
                          value={row.consumed_qty}
                          onChange={(e) => {
                            const nextIn = inputs.map((r, i) =>
                              i === idx ? { ...r, consumed_qty: e.target.value } : r
                            );
                            setInputs(nextIn);
                            setOutputs((prevOut) => syncAutoOutput(nextIn, prevOut));
                          }}
                          required
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                          value={row.scrap_qty}
                          onChange={(e) => {
                            const nextIn = inputs.map((r, i) =>
                              i === idx ? { ...r, scrap_qty: e.target.value } : r
                            );
                            setInputs(nextIn);
                          }}
                        />
                      </td>
                      <td className="p-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (inputs.length > 1) {
                              const nextIn = inputs.filter((_, i) => i !== idx);
                              setInputs(nextIn);
                              setOutputs((prevOut) => syncAutoOutput(nextIn, prevOut));
                            }
                          }}
                          className="px-2.5 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() => setInputs((prev) => [...prev, { item_id: '', consumed_qty: '', scrap_qty: '0' }])}
              className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add More
            </button>
          </div>

          <hr />

          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-semibold text-slate-800 text-sm">
                Output Produced Items (Finished / Semi-Finished)
              </h4>
              <span className="text-xs text-slate-500">
                Total Output: <strong className="text-slate-800">{totalOut.toFixed(2)}</strong> | Diff:{' '}
                <strong className="text-slate-800">{(totalIn - totalOut).toFixed(2)}</strong>
              </span>
            </div>
            <div className="overflow-visible">
              <table className="w-full border text-sm">
                <thead className="bg-slate-50 border-b text-xs">
                  <tr>
                    <th className="p-2 text-left w-3/5">Produced Item</th>
                    <th className="p-2 text-left w-[30%]">Produced Qty</th>
                    <th className="p-2 text-left w-[10%]">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {outputs.map((row, idx) => (
                    <tr key={idx} className="border-b">
                      <td className="p-2">
                        <ItemAutocomplete
                          options={fgOptions}
                          value={row.item_id}
                          onChange={(id) => {
                            const next = outputs.map((r, i) => (i === idx ? { ...r, item_id: id } : r));
                            setOutputs(next);
                          }}
                          placeholder="Search Produced Item..."
                          required
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="0.001"
                          min="0.001"
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                          placeholder="0.00"
                          value={row.produced_qty}
                          onChange={(e) => {
                            const val = e.target.value;
                            const next = outputs.map((r, i) =>
                              i === idx ? { ...r, produced_qty: val, manual: val !== '' } : r
                            );
                            setOutputs(next);
                          }}
                          required
                        />
                      </td>
                      <td className="p-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (outputs.length > 1) {
                              setOutputs((prev) => prev.filter((_, i) => i !== idx));
                            }
                          }}
                          className="px-2.5 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() => setOutputs((prev) => [...prev, { item_id: '', produced_qty: '', manual: false }])}
              className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add More
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
            <input
              type="text"
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
              placeholder="Enter Remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>

          <div className="pt-2 border-t flex items-center gap-2">
            <button
              type="submit"
              disabled={submitMutation.isPending}
              className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {submitMutation.isPending ? 'Saving...' : 'Submit'}
            </button>
            <Link
              href={`/dashboard/job-work?sub_contractors_id=${effectiveSubId}`}
              className="px-4 py-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </main>
  );
}
