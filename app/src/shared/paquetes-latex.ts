import aprobados from '../../assets/latex/paquetes-aprobados.json' with { type: 'json' };
export const paquetesAprobados = aprobados.paquetes;
export function paquetesNoAprobados(fuente: string) {
  const errores: { tipo: 'Error'; mensaje: string; linea: number; columna: number }[] = [];
  for (let i = 0; i < fuente.length; i++) {
    if (fuente[i] === '%') {
      while (i < fuente.length && fuente[i] !== '\n') i++;
      continue;
    }
    if (fuente[i] !== '\\') continue;
    const inicio = i++;
    const m = /^[A-Za-z]+/.exec(fuente.slice(i));
    if (!m) continue;
    i += m[0].length - 1;
    if (!['usepackage', 'RequirePackage', 'documentclass'].includes(m[0])) continue;
    let resto = fuente
      .slice(i + 1)
      .replace(/%[^\r\n]*/g, '')
      .trimStart();
    if (resto.startsWith('[')) resto = resto.slice(resto.indexOf(']') + 1).trimStart();
    const grupo = /^\{([^}]*)\}/.exec(resto);
    const permitidos = m[0] === 'documentclass' ? aprobados.clases : aprobados.paquetes;
    for (const nombre of (grupo?.[1] ?? '(declaración inválida)').split(',').map((s) => s.trim()))
      if (!permitidos.includes(nombre))
        errores.push({
          tipo: 'Error',
          mensaje: `Paquete no aprobado: ${nombre}. Pida al administrador agregarlo`,
          linea: fuente.slice(0, inicio).split('\n').length,
          columna: inicio - fuente.lastIndexOf('\n', inicio - 1),
        });
  }
  return errores;
}
