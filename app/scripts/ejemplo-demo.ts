import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_DIR } from '../src/server/config.ts';
import type { Contexto } from '../src/server/servicios/contexto.ts';
import { guardarArchivo } from '../src/server/servicios/archivos.ts';
import { crearEjecucion } from '../src/server/servicios/ejecuciones.ts';
import type { Campo, ConfigPdf } from '../src/shared/modelo.ts';
import { validarEsquema } from '../src/shared/formularios.ts';
import { validarVinculos } from '../src/shared/vinculos.ts';
export async function sembrarEjemplo(ctx: Contexto) {
  const ing = (await ctx.repo.usuario('cingeniera'))!;
  const tec = (await ctx.repo.usuario('ltecnico'))!;
  if (!ing.es_demo || !tec.es_demo || ing.org_id !== tec.org_id)
    throw new Error('Se requieren cuentas demo de la misma organización');
  const org = ing.org_id;
  if (
    (
      await ctx.repo.consultar('SELECT id FROM ordenes WHERE org_id=$1 AND codigo=$2', [
        org,
        'OT-125',
      ])
    ).length
  )
    return;
  const campos: Campo[] = [
    {
      id: 'equipo_codigo',
      etiqueta: 'Código de equipo',
      tipo: 'texto',
      obligatorio: true,
      uso: 'informe',
    },
    {
      id: 'estado_general',
      etiqueta: 'Estado general',
      tipo: 'seleccion',
      opciones: ['Conforme', 'Requiere atención'],
      obligatorio: true,
      uso: 'informe',
    },
    {
      id: 'temperatura_carcasa',
      etiqueta: 'Temperatura de carcasa',
      tipo: 'numero',
      unidad: '°C',
      min: 0,
      max: 60,
      obligatorio: true,
      uso: 'informe',
    },
    {
      id: 'limpieza_ok',
      etiqueta: 'Limpieza correcta',
      tipo: 'casilla',
      obligatorio: true,
      uso: 'informe',
    },
    {
      id: 'fecha_inspeccion',
      etiqueta: 'Fecha de inspección',
      tipo: 'fecha',
      obligatorio: true,
      uso: 'informe',
    },
    {
      id: 'foto_placa',
      etiqueta: 'Foto de placa',
      tipo: 'foto',
      fotos: { min: 1, max: 1 },
      obligatorio: true,
      uso: 'informe',
    },
    {
      id: 'foto_resultado',
      etiqueta: 'Foto de resultado',
      tipo: 'foto',
      fotos: { min: 1, max: 1 },
      obligatorio: true,
      uso: 'informe',
    },
    {
      id: 'observaciones',
      etiqueta: 'Observaciones',
      tipo: 'texto_largo',
      obligatorio: false,
      permiteNoAplica: true,
      uso: 'informe',
    },
    {
      id: 'instr_seguridad',
      etiqueta: 'Seguridad antes de iniciar',
      ayuda: 'Aísla la energía y verifica ausencia de tensión según el procedimiento de la planta.',
      tipo: 'instruccion',
      obligatorio: false,
      uso: 'operativo',
    },
  ];
  const esquema = { pasos: [{ id: 'inspeccion', titulo: 'Inspección de motor', campos }] };
  const posiciones = [
    [50, 125, 490, 35],
    [50, 225, 490, 30],
    [50, 300, 490, 30],
    [50, 375, 240, 30],
    [305, 375, 235, 30],
    [50, 445, 235, 230],
    [305, 445, 235, 230],
    [50, 755, 490, 35],
  ];
  const config: ConfigPdf = {
    paginas: [{ numero: 1, ancho: 595.28, alto: 841.89, cropX: 0, cropY: 0, rotacion: 0 }],
    zonas: campos.slice(0, 8).map((c, i) => ({
      id: randomUUID(),
      campoId: c.id,
      pagina: 1,
      x: posiciones[i][0],
      y: posiciones[i][1],
      ancho: posiciones[i][2],
      alto: posiciones[i][3],
      tipo: c.tipo === 'foto' ? 'imagen' : 'texto',
      texto: { tamano: 12, tamanoMin: 8, alineacion: 'izquierda', mostrarUnidad: true },
      imagen: { ajuste: 'encajar', indice: 0, modo: 'unica' },
      desborde: 'anexo',
    })),
  };
  config.zonas.push({
    id: randomUUID(),
    campoId: 'sistema:ot_codigo',
    pagina: 1,
    x: 400,
    y: 48,
    ancho: 150,
    alto: 22,
    tipo: 'texto',
    texto: { tamano: 12, alineacion: 'derecha' },
    desborde: 'anexo',
  });
  config.zonas.push({
    id: randomUUID(),
    campoId: 'sistema:empresa_nombre',
    pagina: 1,
    x: 40,
    y: 66,
    ancho: 515,
    alto: 25,
    tipo: 'texto',
    texto: { tamano: 10, alineacion: 'izquierda' },
    desborde: 'anexo',
  });
  campos.unshift(campos.pop()!);
  const vinculos = config.zonas.map((z) => ({
    campoId: z.campoId,
    destino: { tipo: 'zona' as const, zonaId: z.id },
  }));
  const errores = [...validarEsquema(esquema), ...validarVinculos(esquema, config, vinculos)];
  if (errores.length) throw new Error(errores.join('; '));
  const archivo = await guardarArchivo(
    ctx,
    ing,
    await readFile(join(APP_DIR, 'assets/ejemplos/plantilla_base_inspeccion.pdf')),
    { tipo: 'pdf_base', mime: 'application/pdf' },
  );
  await ctx.repo.transaccion(async (tx) => {
    const [p, pv, f, fv, v, pub, o] = Array.from({ length: 7 }, () => randomUUID());
    await tx.consultar(
      "INSERT INTO plantillas(id,org_id,nombre,modalidad) VALUES($1,$2,'Inspección de motor','pdf')",
      [p, org],
    );
    await tx.consultar(
      "INSERT INTO plantilla_versiones(id,org_id,plantilla_id,version,estado,pdf_base_archivo_id,config) VALUES($1,$2,$3,1,'publicada',$4,$5)",
      [pv, org, p, archivo.id, config],
    );
    await tx.consultar(
      "INSERT INTO formularios(id,org_id,nombre) VALUES($1,$2,'Inspección de motor')",
      [f, org],
    );
    await tx.consultar(
      "INSERT INTO formulario_versiones(id,org_id,formulario_id,version,estado,esquema) VALUES($1,$2,$3,1,'publicada',$4)",
      [fv, org, f, esquema],
    );
    await tx.consultar(
      "INSERT INTO vinculacion_versiones(id,org_id,plantilla_version_id,formulario_version_id,version,estado,vinculos,no_impresos) VALUES($1,$2,$3,$4,1,'publicada',$5,$6)",
      [v, org, pv, fv, vinculos, ['instr_seguridad']],
    );
    await tx.consultar(
      "INSERT INTO publicaciones(id,org_id,nombre,plantilla_version_id,formulario_version_id,vinculacion_version_id,publicada_por) VALUES($1,$2,'Inspección de motor',$3,$4,$5,$6)",
      [pub, org, pv, fv, v, ing.id],
    );
    await tx.consultar(
      "INSERT INTO ordenes(id,org_id,codigo,titulo,equipo,ubicacion,tecnico_id,publicacion_id,duracion_prevista_min,creada_por) VALUES($1,$2,'OT-125','Inspección de motor M-204','M-204','Planta Norte / Sala de bombas 2',$3,$4,60,$5)",
      [o, org, tec.id, pub, ing.id],
    );
    await crearEjecucion(tx, org, o);
  });
}
