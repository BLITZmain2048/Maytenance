import { camposDe, type ConfigPdf, type Esquema, type Vinculo } from './modelo.ts';
import { dimensionesVisibles } from './geometria.ts';
import { camposSistema } from './datos-sistema.ts';
export type EstadoVinculo = {
  campoId: string;
  estado:
    | 'vinculado'
    | 'sin destino'
    | 'incompatible'
    | 'operativo — no se imprime'
    | 'referencia inexistente';
  destinos: string[];
};
export function estadosVinculos(
  e: Esquema,
  config: ConfigPdf,
  vinculos: Vinculo[],
): EstadoVinculo[] {
  const disponibles = [
    ...camposDe(e),
    ...camposSistema.filter((c) => vinculos.some((v) => v.campoId === c.id)),
  ];
  const filas = disponibles.map((c) => {
    const destinos = vinculos
      .filter((v) => v.campoId === c.id)
      .map((v) => v.destino.zonaId ?? 'Línea ' + v.destino.linea);
    const zonas = destinos.map((id) => config.zonas.find((z) => z.id === id));
    const estado: EstadoVinculo['estado'] =
      c.uso === 'operativo'
        ? destinos.length
          ? 'incompatible'
          : 'operativo — no se imprime'
        : !destinos.length
          ? 'sin destino'
          : zonas.some((z) => !z)
            ? 'referencia inexistente'
            : zonas.some(
                  (z) => (c.tipo === 'foto') !== ['imagen', 'grilla_fotos'].includes(z!.tipo),
                )
              ? 'incompatible'
              : 'vinculado';
    return { campoId: c.id, estado, destinos };
  });
  for (const v of vinculos)
    if (!disponibles.some((c) => c.id === v.campoId))
      filas.push({
        campoId: v.campoId,
        estado: 'referencia inexistente',
        destinos: [v.destino.zonaId ?? 'Línea ' + v.destino.linea],
      });
  return filas;
}
export function validarVinculos(e: Esquema, config: ConfigPdf, vinculos: Vinculo[]): string[] {
  const errores = estadosVinculos(e, config, vinculos)
    .filter((f) => !['vinculado', 'operativo — no se imprime'].includes(f.estado))
    .map((f) => f.campoId + ': ' + f.estado);
  const secciones = new Set<number>();
  for (const s of config.secciones ?? []) {
    if (
      secciones.has(s.pagina) ||
      !config.paginas.some((p) => p.numero === s.pagina) ||
      !['portada', 'fija', 'actividad', 'anexo'].includes(s.tipo)
    )
      errores.push('Sección inválida');
    secciones.add(s.pagina);
    if (s.tipo === 'actividad' && !e.pasos.some((p) => p.id === s.actividadId))
      errores.push('Actividad de sección inexistente');
  }
  for (const z of config.zonas) {
    const s = config.secciones?.find((s) => s.pagina === z.pagina);
    if (
      s?.tipo === 'actividad' &&
      ['texto', 'imagen', 'grilla_fotos'].includes(z.tipo) &&
      !z.campoId.startsWith(s.actividadId + '.') &&
      !camposSistema.some((campo) => campo.id === z.campoId)
    )
      errores.push('Campo ajeno a la actividad: ' + z.id);
  }
  const ids = new Set<string>();
  for (const z of config.zonas) {
    const p = config.paginas.find((p) => p.numero === z.pagina);
    const d = p ? dimensionesVisibles(p) : null;
    if (
      ids.has(z.id) ||
      !d ||
      ![z.x, z.y, z.ancho, z.alto].every(Number.isFinite) ||
      z.x < 0 ||
      z.y < 0 ||
      z.ancho <= 0 ||
      z.alto <= 0 ||
      z.x + z.ancho > d.ancho + 0.01 ||
      z.y + z.alto > d.alto + 0.01
    )
      errores.push('Geometría inválida: ' + z.id);
    if (
      ![
        'texto',
        'imagen',
        'logo',
        'indice_actividades',
        'grilla_fotos',
        'evaluacion',
        'estado_actividad',
        'titulo_actividad',
        'tabla_revisiones',
      ].includes(z.tipo) ||
      !['anexo', 'advertir'].includes(z.desborde)
    )
      errores.push('Tipo o regla de zona inválidos: ' + z.id);
    if (
      z.tipo === 'texto' &&
      z.texto &&
      !['izquierda', 'centro', 'derecha'].includes(z.texto.alineacion)
    )
      errores.push('Alineación inválida: ' + z.id);
    if (
      z.tipo === 'imagen' &&
      z.imagen &&
      (!['encajar', 'recortar'].includes(z.imagen.ajuste) ||
        (z.imagen.modo && !['unica', 'galeria', 'anexo'].includes(z.imagen.modo)) ||
        (z.imagen.indice !== undefined &&
          (!Number.isInteger(z.imagen.indice) || z.imagen.indice < 0)))
    )
      errores.push('Configuración de imagen inválida: ' + z.id);
    ids.add(z.id);
    const refs = vinculos.filter((v) => v.destino.zonaId === z.id);
    const generada = [
      'logo',
      'indice_actividades',
      'estado_actividad',
      'titulo_actividad',
      'tabla_revisiones',
    ].includes(z.tipo);
    if (!generada && refs.length !== 1)
      errores.push('La zona requiere exactamente un campo: ' + z.id);
    if (generada && refs.length)
      errores.push('La zona genera sus datos y no admite campos: ' + z.id);
    if (refs[0] && refs[0].campoId !== z.campoId)
      errores.push('Campo de zona no coincide: ' + z.id);
    if (
      z.tipo === 'texto' &&
      (!z.texto ||
        !Number.isFinite(z.texto.tamano) ||
        z.texto.tamano < 4 ||
        (z.texto.tamanoMin ?? 6) > z.texto.tamano ||
        (z.texto.tamanoMin ?? 6) < 4)
    )
      errores.push('Tamaño de letra inválido: ' + z.id);
  }
  return errores;
}
