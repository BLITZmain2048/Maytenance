import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../src/server/config.ts';
import { esquemaV2Vinculable } from '../src/shared/multiactividad.ts';
import type { EsquemaV2, RespuestasV2, ConfigPdf, Vinculo } from '../src/shared/modelo.ts';
export async function cargarEjemplo(id: string) {
  const dir = join(APP_DIR, 'assets/ejemplos', id);
  const json = async (n: string) => JSON.parse(await readFile(join(dir, n), 'utf8'));
  const esquema: EsquemaV2 = await json('formulario.json'),
    respuestas: RespuestasV2 = await json('muestra.json');
  const config: ConfigPdf = await json('config.json');
  const vinculaciones: { pdf: Vinculo[]; latex: Vinculo[] } = await json('vinculaciones.json');
  const fotos = new Map(
    await Promise.all(
      [
        'gabinete-tablero',
        'placa-caracteristicas',
        'lectura-termografica',
        'bornes-potencia',
        'motor-industrial',
        'banco-baterias',
        'paneles-solares',
      ].map(
        async (nombre) =>
          [
            nombre,
            await readFile(join(APP_DIR, 'assets/ejemplos/_comun', nombre + '.jpg')),
          ] as const,
      ),
    ),
  );
  const entrada = {
    base: await readFile(join(dir, 'base.pdf')),
    config,
    esquema: esquemaV2Vinculable(esquema),
    respuestas: Object.fromEntries([
      ...Object.entries(respuestas.generales).map(([id, r]) => ['generales.' + id, r]),
      ...Object.entries(respuestas.cierre).map(([id, r]) => ['cierre.' + id, r]),
    ]),
    multi: { esquema, respuestas },
    leerFoto: async (nombre: string) => {
      const foto = fotos.get(nombre);
      if (!foto) throw new Error('Foto de ejemplo desconocida: ' + nombre);
      return foto;
    },
    fuentes: {
      regular: await readFile(join(APP_DIR, 'assets/fonts/DejaVuSans.ttf')),
      negrita: await readFile(join(APP_DIR, 'assets/fonts/DejaVuSans-Bold.ttf')),
    },
    sistema: {
      empresa_nombre: 'Servicios de mantenimiento · Ejemplo',
      cliente: 'Industrial Los Maitenes',
      planta: 'Planta central',
      equipos: 'Equipo de demostración',
      ot_codigo: 'OT-2026-184',
      fecha_entrega: '27-11-2026 14:30',
      fecha_generacion: '27-11-2026 15:00',
      tecnico_nombre: 'Luis Muñoz',
      responsable_revision: 'Camila Pérez',
    },
    revisiones: [
      {
        version: 1,
        fecha: '2026-11-27T18:00:00Z',
        elaboro: 'Luis Muñoz',
        reviso: 'Camila Pérez',
        aprobo: 'Camila Pérez',
        aprobado_en: '2026-11-27T18:30:00Z',
      },
    ],
  };
  return {
    entrada,
    vinculaciones,
    fuente: await readFile(join(dir, 'plantilla.tex'), 'utf8'),
    recursos: { 'estilo-informe.tex': await readFile(join(dir, 'estilo-informe.tex')) },
  };
}
