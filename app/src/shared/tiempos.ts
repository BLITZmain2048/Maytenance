/** Intervalos activos y de espera, sin calificar rapidez. */
export function calcularTiempos(
  eventos: readonly { tipo: string; ocurrido_en: string }[],
  ahora: number,
) {
  let activo = 0,
    espera = 0;
  let estado = 'sin_inicio';
  let desde: number | undefined;
  for (const e of [...eventos].sort(
    (a, b) => Date.parse(a.ocurrido_en) - Date.parse(b.ocurrido_en),
  )) {
    const hasta = Math.min(ahora, Date.parse(e.ocurrido_en));
    if (!Number.isFinite(hasta)) continue;
    if (desde !== undefined) {
      if (estado === 'activo') activo += Math.max(0, hasta - desde);
      if (estado === 'espera') espera += Math.max(0, hasta - desde);
    }
    if (e.tipo === 'inicio' || e.tipo === 'reanudacion') estado = 'activo';
    else if (estado !== 'sin_inicio' && (e.tipo === 'pausa' || e.tipo === 'impedimento'))
      estado = 'espera';
    else if (e.tipo === 'entrega') estado = 'terminado';
    desde = hasta;
  }
  if (desde !== undefined) {
    if (estado === 'activo') activo += Math.max(0, ahora - desde);
    if (estado === 'espera') espera += Math.max(0, ahora - desde);
  }
  return { activoMin: Math.round(activo / 600) / 100, esperaMin: Math.round(espera / 600) / 100 };
}

/** Duración recibida en minutos, legible incluso para trabajos breves. */
export function formatearDuracion(minutos: number): string {
  const segundos = Math.max(0, Math.round((Number.isFinite(minutos) ? minutos : 0) * 60));
  if (segundos < 60) return `${segundos} s`;
  const min = Math.floor(segundos / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}
