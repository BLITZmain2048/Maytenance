import { convertirEsquemaV2, esquemaV2Vinculable } from '../../shared/multiactividad.ts';
import type { EsquemaV2 } from '../../shared/modelo.ts';
import type { Repositorio } from '../repositorio.ts';
import type { PlantillaVersion, FormularioVersion } from '../../shared/modelo.ts';
import { exigir, uuid } from './contexto.ts';
export async function plantilla(repo: Repositorio, org: string, id: string) {
  const v = (
    await repo.consultar<PlantillaVersion>(
      'SELECT v.*,p.nombre,p.modalidad FROM plantilla_versiones v JOIN plantillas p ON p.id=v.plantilla_id AND p.org_id=v.org_id WHERE v.org_id=$1 AND v.id=$2',
      [org, uuid(id)],
    )
  )[0];
  exigir(v, 'Plantilla no encontrada', 404);
  return v;
}
export async function formulario(repo: Repositorio, org: string, id: string) {
  const v = (
    await repo.consultar<FormularioVersion>(
      'SELECT v.*,f.nombre FROM formulario_versiones v JOIN formularios f ON f.id=v.formulario_id AND f.org_id=v.org_id WHERE v.org_id=$1 AND v.id=$2',
      [org, uuid(id)],
    )
  )[0];
  exigir(v, 'Formulario no encontrado', 404);
  const original = v.esquema as typeof v.esquema | EsquemaV2;
  v.nativaV2 = 'formato' in original;
  v.esquemaV2 = convertirEsquemaV2(original);
  if ('formato' in original) v.esquema = esquemaV2Vinculable(original);
  return v;
}
export function borrador(v: { estado: string }) {
  exigir(
    v.estado === 'borrador',
    'La versión publicada es inmutable. Crea un nuevo borrador.',
    409,
  );
}
