export async function api(ruta: string, body?: unknown, method?: string) {
  const res = await fetch('/api' + ruta, {
    credentials: 'same-origin',
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const datos = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(datos.mensaje ?? 'No se pudo completar la operación'), {
      status: res.status,
      ...datos,
    });
  return datos;
}
export async function binario(ruta: string, body: Blob, tipo: string) {
  const res = await fetch('/api' + ruta, {
    method: 'PUT',
    headers: { 'Content-Type': tipo },
    body,
  });
  const datos = await res.json();
  if (!res.ok) throw new Error(datos.mensaje);
  return datos;
}
export async function preview(ruta: string, body: unknown) {
  const res = await fetch('/api' + ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error((await res.json()).mensaje);
  return URL.createObjectURL(await res.blob());
}
