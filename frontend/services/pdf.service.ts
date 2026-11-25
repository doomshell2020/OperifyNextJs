import apiClient from './apiClient';

/** Render a centered loading spinner inside a newly opened about:blank tab. */
export function renderPdfLoadingScreen(
  targetWindow: Window,
  title: string,
  message: string,
): void {
  const doc = targetWindow.document;
  doc.title = title;

  const style = doc.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f8fafc;
      color: #1e293b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .pdf-loader-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      padding: 32px 40px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06);
      text-align: center;
    }
    .pdf-spinner {
      width: 42px;
      height: 42px;
      border: 4px solid #e2e8f0;
      border-top-color: #0284c7;
      border-radius: 50%;
      animation: pdf-spin 0.8s linear infinite;
    }
    .pdf-title {
      font-size: 16px;
      font-weight: 600;
      color: #0f172a;
      margin: 0;
    }
    .pdf-subtitle {
      font-size: 13px;
      color: #64748b;
      margin: 0;
    }
    @keyframes pdf-spin {
      to { transform: rotate(360deg); }
    }
  `;
  doc.head.replaceChildren(style);

  const card = doc.createElement('div');
  card.className = 'pdf-loader-card';

  const spinner = doc.createElement('div');
  spinner.className = 'pdf-spinner';
  spinner.setAttribute('role', 'status');
  spinner.setAttribute('aria-label', 'Loading PDF');

  const heading = doc.createElement('p');
  heading.className = 'pdf-title';
  heading.textContent = message;

  const subtitle = doc.createElement('p');
  subtitle.className = 'pdf-subtitle';
  subtitle.textContent = 'Please wait while your document is being prepared…';

  card.append(spinner, heading, subtitle);
  doc.body.replaceChildren(card);
}

/** Open a new tab with a loading indicator while fetching a PDF blob, then display it. */
export async function openPdfWithLoader(options: {
  title: string;
  loadingMessage: string;
  fetchBlob: () => Promise<Blob>;
}): Promise<void> {
  // Open during the click so browser popup protection permits the new tab.
  const pdfWindow = window.open('about:blank', '_blank');
  if (!pdfWindow) throw new Error('Allow popups to open the PDF.');
  pdfWindow.opener = null;
  renderPdfLoadingScreen(pdfWindow, options.title, options.loadingMessage);

  try {
    const blob = await options.fetchBlob();
    if (pdfWindow.closed) return;
    const url = URL.createObjectURL(blob);
    pdfWindow.location.replace(url);
    const cleanup = window.setInterval(() => {
      if (pdfWindow.closed) {
        URL.revokeObjectURL(url);
        window.clearInterval(cleanup);
      }
    }, 10000);
  } catch (error) {
    if (!pdfWindow.closed) pdfWindow.close();
    throw error;
  }
}

/** Open the module's authenticated PDF in the browser's native PDF viewer. */
export async function openModulePdf(path: string): Promise<void> {
  const viewer = window.open('about:blank', '_blank');
  if (viewer) {
    viewer.opener = null;
    renderPdfLoadingScreen(viewer, 'Document PDF', 'Generating PDF…');
  }
  try {
    const response = await apiClient.get(path, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
    if (viewer && !viewer.closed) viewer.location.replace(url);
    else if (!viewer) window.location.assign(url);
    // Keep the object URL alive while the PDF viewer loads and supports saving/printing.
    window.setTimeout(() => URL.revokeObjectURL(url), 300_000);
  } catch {
    if (viewer && !viewer.closed) viewer.close();
    alert('Unable to generate this PDF. Please try again.');
  }
}
