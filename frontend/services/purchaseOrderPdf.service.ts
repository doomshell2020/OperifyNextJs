import apiClient from './apiClient';
import { openPdfWithLoader } from './pdf.service';

export async function openPurchaseOrderPdf(id: number, mode: 'current' | 'revised' | 'delivery' | 'details' = 'current'): Promise<void> {
  await openPdfWithLoader({
    title: 'Purchase Order PDF',
    loadingMessage: 'Generating purchase order PDF…',
    fetchBlob: async () => {
      const response = await apiClient.get<Blob>(mode === 'details' ? `/purchase-orders/${id}/details/pdf` : `/purchase-orders/${id}/pdf`, {
        params: mode === 'details' ? {} : { mode },
        responseType: 'blob',
        headers: { Accept: 'application/pdf' },
      });
      if (!response.data.type.includes('application/pdf')) {
        throw new Error('The server returned an unexpected response instead of a PDF.');
      }
      return response.data;
    },
  });
}
