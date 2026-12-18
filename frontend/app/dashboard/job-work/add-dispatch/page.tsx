'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import Select from 'react-select';
import CreatableSelect from 'react-select/creatable';
import toast from 'react-hot-toast';
import { Trash2, Plus } from 'lucide-react';
import apiClient from '@/services/apiClient';
import { useAuth } from '@/contexts/AuthContext';
import { LegacyPageHeader } from '@/components/ui/LegacyPageHeader';
import { ItemAutocomplete, AutocompleteOption } from '@/components/jobWork/ItemAutocomplete';
import { formatContractDate } from '@/utils/dateFormatter';

interface DispatchOptionsData {
  subContractors: Array<{ id: number; name: string }>;
  selectedSubId: number;
  dispatchItems: Array<{ item_id: number; item_name: string; unit_name: string; balance_qty: number }>;
  jcs: Array<{ id: number; challan_no: string; jc_date: string; processing_type?: string }>;
}

interface DispatchItemRow {
  item_id: string;
  no_of_spools: string;
  gross_weight: string;
  tare_weight: string;
  qty: string;
}

export default function AddJobWorkDispatchPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const paramSubId = searchParams.get('sub_contractors_id') || '';
  const [subId, setSubId] = useState(paramSubId);
  const [dispatchType, setDispatchType] = useState<'Return to Self' | 'Other Company'>('Return to Self');
  const [targetCompanyName, setTargetCompanyName] = useState('');
  const [dispatchDate, setDispatchDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [challanNo, setChallanNo] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [challanId, setChallanId] = useState('');
  const [mainJcNo, setMainJcNo] = useState('');
  const [mainJcDate, setMainJcDate] = useState('');
  const [poNo, setPoNo] = useState('');
  const [poDate, setPoDate] = useState('');
  const [natureOfProcessing, setNatureOfProcessing] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [remarks, setRemarks] = useState('');

  const [items, setItems] = useState<DispatchItemRow[]>([
    { item_id: '', no_of_spools: '0', gross_weight: '', tare_weight: '0', qty: '' },
  ]);

  const [scrapReturn, setScrapReturn] = useState('0');
  const [jobWorkRate, setJobWorkRate] = useState('0');
  const [jobWorkCharge, setJobWorkCharge] = useState('0');
  const [cgstPct, setCgstPct] = useState('0');
  const [cgstAmt, setCgstAmt] = useState('0');
  const [sgstPct, setSgstPct] = useState('0');
  const [sgstAmt, setSgstAmt] = useState('0');
  const [igstPct, setIgstPct] = useState('0');
  const [igstAmt, setIgstAmt] = useState('0');

  const { data } = useQuery<DispatchOptionsData>({
    queryKey: ['jobWorkDispatchOptions', user?.db, subId],
    queryFn: async () => {
      const res = await apiClient.get('/job-work/dispatch/options', {
        params: subId ? { sub_contractors_id: subId } : {},
      });
      return res.data.data;
    },
  });

  useEffect(() => {
    if (data && !subId && data.selectedSubId) {
      setSubId(String(data.selectedSubId));
    }
  }, [data, subId]);

  const effectiveSubId = subId || (data?.selectedSubId ? String(data.selectedSubId) : '');
  const vendorOptions = (data?.subContractors || []).map((s) => ({
    value: String(s.id),
    label: s.name,
  }));
  const targetCompanyOptions = (data?.subContractors || []).map((s) => ({
    value: s.name,
    label: s.name,
  }));

  const fgOptions: AutocompleteOption[] = (data?.dispatchItems || []).map((fg) => ({
    id: String(fg.item_id),
    label:
      Number(fg.balance_qty) > 0
        ? `${fg.item_name} (Avail: ${Number(fg.balance_qty).toFixed(2)} ${fg.unit_name})`
        : `${fg.item_name} [${fg.unit_name}]`,
  }));

  const totalSpools = items.reduce((s, r) => s + (parseInt(r.no_of_spools || '0', 10) || 0), 0);
  const totalGross = items.reduce((s, r) => s + (Number(r.gross_weight) || 0), 0);
  const totalTare = items.reduce((s, r) => s + (Number(r.tare_weight) || 0), 0);
  const totalNet = items.reduce((s, r) => s + (Number(r.qty) || 0), 0);

  const gstTotal = (Number(cgstAmt) || 0) + (Number(sgstAmt) || 0) + (Number(igstAmt) || 0);
  const grandTotal = (Number(jobWorkCharge) || 0) + gstTotal;

  const recalcGst = (chargeVal: number, cPct: number, sPct: number, iPct: number) => {
    setCgstAmt(String(Math.round((chargeVal * cPct) / 100)));
    setSgstAmt(String(Math.round((chargeVal * sPct) / 100)));
    setIgstAmt(String(Math.round((chargeVal * iPct) / 100)));
  };

  const updateRowWeights = (idx: number, nextGross: string, nextTare: string) => {
    const nextRows = items.map((r, i) => {
      if (i !== idx) return r;
      const g = Number(nextGross) || 0;
      const t = Number(nextTare) || 0;
      const net = g - t;
      return {
        ...r,
        gross_weight: nextGross,
        tare_weight: nextTare,
        qty: net > 0 ? net.toFixed(3) : '0.000',
      };
    });
    setItems(nextRows);

    const newTotalNet = nextRows.reduce((s, r) => s + (Number(r.qty) || 0), 0);
    const rate = Number(jobWorkRate) || 0;
    if (rate > 0) {
      const nextCharge = Math.round(rate * newTotalNet);
      setJobWorkCharge(String(nextCharge));
      recalcGst(nextCharge, Number(cgstPct) || 0, Number(sgstPct) || 0, Number(igstPct) || 0);
    }
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        sub_contractors_id: Number(effectiveSubId || 0),
        dispatch_type: dispatchType,
        target_company_name: dispatchType === 'Other Company' ? targetCompanyName : 'Self (Inward Stock)',
        dispatch_date: dispatchDate,
        challan_no: challanNo,
        hsn_code: hsnCode,
        challan_id: challanId ? Number(challanId) : null,
        main_jc_no: mainJcNo,
        main_jc_date: mainJcDate || null,
        po_no: poNo,
        po_date: poDate || null,
        nature_of_processing: natureOfProcessing,
        vehicle_no: vehicleNo,
        remarks,
        scrap_return: Number(scrapReturn || 0),
        job_work_rate: Number(jobWorkRate || 0),
        job_work_charge: Number(jobWorkCharge || 0),
        cgst_percent: Number(cgstPct || 0),
        cgst_amount: Number(cgstAmt || 0),
        sgst_percent: Number(sgstPct || 0),
        sgst_amount: Number(sgstAmt || 0),
        igst_percent: Number(igstPct || 0),
        igst_amount: Number(igstAmt || 0),
        items: items.map((it) => ({
          item_id: Number(it.item_id || 0),
          no_of_spools: Number(it.no_of_spools || 0),
          gross_weight: Number(it.gross_weight || 0),
          tare_weight: Number(it.tare_weight || 0),
        })),
      };
      const res = await apiClient.post('/job-work/dispatch', payload);
      return res.data.data;
    },
    onSuccess: () => {
      toast.success('Dispatch / Return recorded successfully.');
      router.push(`/dashboard/job-work?sub_contractors_id=${effectiveSubId}`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error?.message || err?.message || 'Error saving dispatch');
    },
  });

  return (
    <main className="space-y-4">
      <LegacyPageHeader title="Job Work Dispatch / Return" />

      <div className="bg-white border rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b flex items-center justify-between bg-slate-50">
          <h3 className="font-semibold text-slate-800 text-sm">Add Return / Dispatch</h3>
          <Link
            href={`/dashboard/job-work?sub_contractors_id=${effectiveSubId}`}
            className="px-3 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            Back
          </Link>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMutation.mutate();
          }}
          className="p-4 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                From Sub-Contractor <span className="text-red-600">*</span>
              </label>
              <Select
                instanceId="jwd-vendor"
                isSearchable
                options={vendorOptions}
                value={vendorOptions.find((o) => o.value === effectiveSubId) || null}
                onChange={(opt) => setSubId(opt?.value || '')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dispatch Type <span className="text-red-600">*</span>
              </label>
              <select
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                value={dispatchType}
                onChange={(e) => {
                  const nextType = e.target.value === 'Other Company' ? 'Other Company' : 'Return to Self';
                  setDispatchType(nextType);
                  if (nextType === 'Other Company' && !targetCompanyName) {
                    const currentVendor = vendorOptions.find((v) => v.value === effectiveSubId);
                    if (currentVendor) setTargetCompanyName(currentVendor.label);
                  }
                }}
              >
                <option value="Return to Self">Return to Self</option>
                <option value="Other Company">Other Company</option>
              </select>
            </div>

            {dispatchType === 'Other Company' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Company Name <span className="text-red-600">*</span>
                </label>
                <CreatableSelect
                  instanceId="jwd-target-company"
                  isClearable
                  options={targetCompanyOptions}
                  value={targetCompanyName ? { value: targetCompanyName, label: targetCompanyName } : null}
                  onChange={(opt) => setTargetCompanyName(opt?.value || '')}
                  placeholder="Select or type company..."
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dispatch Date <span className="text-red-600">*</span>
              </label>
              <input
                type="date"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                value={dispatchDate}
                onChange={(e) => setDispatchDate(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Challan / S. No.</label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                placeholder="e.g. 706"
                value={challanNo}
                onChange={(e) => setChallanNo(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">HSN / SAC Code</label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                placeholder="e.g. 76011040"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reference Main JC</label>
              <select
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                value={challanId}
                onChange={(e) => {
                  const val = e.target.value;
                  setChallanId(val);
                  const found = (data?.jcs || []).find((j) => String(j.id) === val);
                  if (found) {
                    setMainJcNo(found.challan_no || '');
                    setMainJcDate(found.jc_date ? String(found.jc_date).slice(0, 10) : '');
                    if (found.processing_type && !natureOfProcessing) {
                      setNatureOfProcessing(found.processing_type);
                    }
                  }
                }}
              >
                <option value="">-- Select Main JC --</option>
                {(data?.jcs || []).map((jc) => (
                  <option key={`${jc.id}-${jc.challan_no}`} value={String(jc.id)}>
                    JC #{jc.challan_no} {jc.jc_date ? `(${formatContractDate(jc.jc_date)})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Main JC No.</label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                placeholder="e.g. 1158"
                value={mainJcNo}
                onChange={(e) => setMainJcNo(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Main JC Date</label>
              <input
                type="date"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                value={mainJcDate}
                onChange={(e) => setMainJcDate(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">PO No.</label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                placeholder="e.g. 133"
                value={poNo}
                onChange={(e) => setPoNo(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">PO Date</label>
              <input
                type="date"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                value={poDate}
                onChange={(e) => setPoDate(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nature of Processing</label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                placeholder="e.g. Wire Drawing & Annealing"
                value={natureOfProcessing}
                onChange={(e) => setNatureOfProcessing(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle No.</label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                placeholder="e.g. RJ14AB 3629"
                value={vehicleNo}
                onChange={(e) => setVehicleNo(e.target.value)}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                placeholder="Enter Remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>
          </div>

          <hr />

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h4 className="font-semibold text-slate-800 text-sm">Produced Items</h4>
              <div className="text-xs text-slate-500">
                Spools: <strong className="text-slate-800">{totalSpools}</strong> | Gross:{' '}
                <strong className="text-slate-800">{totalGross.toFixed(3)}</strong> | Tare:{' '}
                <strong className="text-slate-800">{totalTare.toFixed(3)}</strong> | Net:{' '}
                <strong className="text-slate-800">{totalNet.toFixed(3)}</strong>
              </div>
            </div>

            <div className="overflow-visible">
              <table className="w-full border text-sm">
                <thead className="bg-slate-50 border-b text-xs">
                  <tr>
                    <th className="p-2 text-center w-[5%]">Sr.</th>
                    <th className="p-2 text-left w-[34%]">Produced Item</th>
                    <th className="p-2 text-left w-[11%]">No. of Spools</th>
                    <th className="p-2 text-left w-[15%]">Gross Weight</th>
                    <th className="p-2 text-left w-[15%]">Tare Weight</th>
                    <th className="p-2 text-left w-[14%]">Net Weight</th>
                    <th className="p-2 text-left w-[6%]">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row, idx) => (
                    <tr key={idx} className="border-b">
                      <td className="p-2 text-center font-bold">{idx + 1}</td>
                      <td className="p-2">
                        <ItemAutocomplete
                          options={fgOptions}
                          value={row.item_id}
                          onChange={(id) => {
                            const next = items.map((r, i) => (i === idx ? { ...r, item_id: id } : r));
                            setItems(next);
                          }}
                          placeholder="Search Produced Item..."
                          required
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                          value={row.no_of_spools}
                          onChange={(e) => {
                            const val = e.target.value;
                            setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, no_of_spools: val } : r)));
                          }}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="0.001"
                          min="0.001"
                          className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                          placeholder="0.000"
                          value={row.gross_weight}
                          onChange={(e) => updateRowWeights(idx, e.target.value, row.tare_weight)}
                          required
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                          value={row.tare_weight}
                          onChange={(e) => updateRowWeights(idx, row.gross_weight, e.target.value)}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          readOnly
                          className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm bg-slate-50 font-bold"
                          value={row.qty || '0.000'}
                        />
                      </td>
                      <td className="p-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (items.length > 1) {
                              const next = items.filter((_, i) => i !== idx);
                              setItems(next);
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
              onClick={() => {
                const last = items[items.length - 1];
                setItems((prev) => [
                  ...prev,
                  {
                    item_id: last?.item_id || '',
                    no_of_spools: '0',
                    gross_weight: '',
                    tare_weight: '0',
                    qty: '',
                  },
                ]);
              }}
              className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add More
            </button>
          </div>

          <hr />

          <div>
            <h4 className="font-semibold text-slate-800 text-sm mb-3">Scrap Return &amp; Job Work Charges</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Scrap Return (Weight)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                  value={scrapReturn}
                  onChange={(e) => setScrapReturn(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Job Work Rate (per Kg)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                  value={jobWorkRate}
                  onChange={(e) => {
                    const rateStr = e.target.value;
                    setJobWorkRate(rateStr);
                    const rate = Number(rateStr) || 0;
                    if (rate > 0) {
                      const nextCharge = Math.round(rate * totalNet);
                      setJobWorkCharge(String(nextCharge));
                      recalcGst(nextCharge, Number(cgstPct) || 0, Number(sgstPct) || 0, Number(igstPct) || 0);
                    }
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">(A) Job Work Charge</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                  value={jobWorkCharge}
                  onChange={(e) => {
                    const val = e.target.value;
                    setJobWorkCharge(val);
                    recalcGst(Number(val) || 0, Number(cgstPct) || 0, Number(sgstPct) || 0, Number(igstPct) || 0);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">(C) Total GST Amount</label>
                <input
                  type="text"
                  readOnly
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm bg-slate-50 font-bold"
                  value={gstTotal.toFixed(2)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">CGST %</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                  value={cgstPct}
                  onChange={(e) => {
                    setCgstPct(e.target.value);
                    recalcGst(Number(jobWorkCharge) || 0, Number(e.target.value) || 0, Number(sgstPct) || 0, Number(igstPct) || 0);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">CGST Amt</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                  value={cgstAmt}
                  onChange={(e) => setCgstAmt(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SGST %</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                  value={sgstPct}
                  onChange={(e) => {
                    setSgstPct(e.target.value);
                    recalcGst(Number(jobWorkCharge) || 0, Number(cgstPct) || 0, Number(e.target.value) || 0, Number(igstPct) || 0);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SGST Amt</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                  value={sgstAmt}
                  onChange={(e) => setSgstAmt(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">IGST %</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                  value={igstPct}
                  onChange={(e) => {
                    setIgstPct(e.target.value);
                    recalcGst(Number(jobWorkCharge) || 0, Number(cgstPct) || 0, Number(sgstPct) || 0, Number(e.target.value) || 0);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">IGST Amt</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm"
                  value={igstAmt}
                  onChange={(e) => setIgstAmt(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Total Amount (A + C)</label>
                <input
                  type="text"
                  readOnly
                  className="w-full border border-emerald-300 rounded px-2.5 py-1.5 text-sm bg-emerald-50 font-bold text-emerald-900"
                  value={grandTotal.toFixed(2)}
                />
              </div>
            </div>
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
