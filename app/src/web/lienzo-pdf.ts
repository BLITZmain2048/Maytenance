import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

export function useLienzoPdf(
  canvas: RefObject<HTMLCanvasElement | null>,
  url: string,
  pagina: number,
  escala: number,
) {
  const [documento, setDocumento] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState('');
  const [total, setTotal] = useState(1);
  const renderAnterior = useRef<RenderTask | null>(null);
  useEffect(() => {
    if (!url) return;
    let cancelada = false;
    let tarea: ReturnType<typeof import('./pdf.ts').getDocument> | undefined;
    import('./pdf.ts')
      .then(({ getDocument }) => {
        if (cancelada) return;
        tarea = getDocument({ url });
        return tarea.promise;
      })
      .then((pdf) => {
        if (cancelada || !pdf) return;
        setDocumento(pdf);
        setTotal(pdf.numPages);
      })
      .catch((e) => {
        if (!cancelada) setError(e.message);
      });
    return () => {
      cancelada = true;
      setDocumento(null);
      void tarea?.destroy();
    };
  }, [url]);
  useEffect(() => {
    if (!documento || !canvas.current) return;
    let cancelada = false;
    canvas.current.dataset.rendered = '';
    async function dibujar() {
      const anterior = renderAnterior.current;
      if (anterior) {
        anterior.cancel();
        await anterior.promise.catch(() => {});
      }
      const page = await documento!.getPage(Math.min(pagina, documento!.numPages));
      if (cancelada || !canvas.current) return;
      const viewport = page.getViewport({ scale: escala });
      const factor = devicePixelRatio;
      // Render aislado: cancelar o destruir otro documento nunca borra el lienzo visible.
      const temporal = document.createElement('canvas');
      temporal.width = Math.floor(viewport.width * factor);
      temporal.height = Math.floor(viewport.height * factor);
      const render = page.render({
        canvas: temporal,
        viewport,
        transform: factor === 1 ? undefined : [factor, 0, 0, factor, 0, 0],
      });
      renderAnterior.current = render;
      await render.promise;
      if (cancelada || !canvas.current) return;
      const c = canvas.current;
      c.width = temporal.width;
      c.height = temporal.height;
      c.style.width = viewport.width + 'px';
      c.style.height = viewport.height + 'px';
      c.getContext('2d')!.drawImage(temporal, 0, 0);
      if (!cancelada) c.dataset.rendered = pagina + ':' + escala;
    }
    dibujar().catch((e) => {
      if (!cancelada) setError(e.message);
    });
    return () => {
      cancelada = true;
      renderAnterior.current?.cancel();
    };
  }, [documento, pagina, escala]);
  return { total, error };
}
