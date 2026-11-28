import { useRef, useState } from 'react';
import { useLienzoPdf } from './lienzo-pdf.ts';
export function VisorPdf({ url, titulo }: { url: string; titulo: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pagina, setPagina] = useState(1);
  const { total, error } = useLienzoPdf(canvas, url, pagina, 1.2);
  return (
    <section className="visor-pdf" aria-label={titulo}>
      <div className="acciones">
        <strong>{titulo}</strong>
        <label>
          Página del documento{' '}
          <select
            aria-label={'Página · ' + titulo}
            value={pagina}
            onChange={(e) => setPagina(Number(e.target.value))}
          >
            {Array.from({ length: total }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <a href={url} download="informe.pdf">
          Descargar documento
        </a>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <canvas ref={canvas} />
    </section>
  );
}
