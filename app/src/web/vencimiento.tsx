import { formatearFechaSistema } from '../shared/datos-sistema.ts';
export function Vencimiento({ fecha }: { fecha?: string | null }) {
  if (!fecha) return <small>Sin datos recibidos con vencimiento</small>;
  const resto = new Date(fecha).getTime() - Date.now();
  return (
    <p className={resto < 48 * 3600000 ? 'aviso' : ''}>
      {resto <= 0
        ? 'Datos vencidos'
        : 'Vence: ' +
          formatearFechaSistema(fecha) +
          ' (en ' +
          Math.ceil(resto / 86400000) +
          ' días)'}
      {resto > 0 && resto < 48 * 3600000 && (
        <strong> · Descarga el respaldo antes de que venza</strong>
      )}
    </p>
  );
}
