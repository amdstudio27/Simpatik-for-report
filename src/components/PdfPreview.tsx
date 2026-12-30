import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

// Menggambar halaman PDF asli ke kanvas, seperti pratinjau surat Pettalopo Mobile.
export default function PdfPreview({ data }: { data: Uint8Array }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let cancelled = false;
    const task = pdfjs.getDocument({ data: data.slice(), useSystemFonts: true });
    box.replaceChildren();
    (async () => {
      try {
        const pdf = await task.promise;
        for (let n = 1; n <= pdf.numPages && !cancelled; n++) {
          const page = await pdf.getPage(n);
          const width = Math.min(860, box.clientWidth || 360);
          const ratio = Math.min(2, window.devicePixelRatio || 1);
          const viewport = page.getViewport({ scale: (width / page.getViewport({ scale: 1 }).width) * ratio });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.cssText = 'display:block;width:100%;max-width:860px;margin:0 auto 12px;background:#fff';
          await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
          if (!cancelled) box.appendChild(canvas);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { cancelled = true; void task.destroy(); };
  }, [data]);

  return <>{error && <p className="msg err">Pratinjau PDF gagal: {error}</p>}<div ref={ref} /></>;
}
