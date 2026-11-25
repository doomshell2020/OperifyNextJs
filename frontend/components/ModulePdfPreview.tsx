'use client';
import { useEffect, useState } from 'react';
import { Loader } from 'lucide-react';
import apiClient from '@/services/apiClient';

export default function ModulePdfPreview({ path }: { path: string }) {
  const [result, setResult] = useState({ path: '', url: '', failed: false });
  const url = result.path === path ? result.url : '';
  const failed = result.path === path && result.failed;
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    apiClient.get(path, { responseType: 'blob' }).then(response => {
      if (!active) return;
      objectUrl = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      setResult({ path, url: objectUrl, failed: false });
    }).catch(() => { if (active) setResult({ path, url: '', failed: true }); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [path]);
  if (failed) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <div role="alert" className="bg-white border border-red-200 rounded-xl shadow-sm px-8 py-6 text-center text-red-600 font-medium">
          Unable to load the PDF. Please refresh to try again.
        </div>
      </div>
    );
  }
  if (!url) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-4 px-10 py-8 bg-white border border-slate-200 rounded-xl shadow-sm text-center" role="status" aria-label="Loading PDF">
          <Loader className="w-10 h-10 animate-spin text-sky-600" />
          <p className="text-base font-semibold text-slate-900 m-0">Preparing PDF…</p>
          <p className="text-sm text-slate-500 m-0">Please wait while your document is being prepared…</p>
        </div>
      </div>
    );
  }
  return <div className="w-full"><a href={url} target="_blank" rel="noreferrer" className="inline-block mb-3 underline">Open PDF to print or save</a><iframe src={url} title="PDF preview" style={{ width: '100%', height: '85vh', border: 0 }} /></div>;
}
