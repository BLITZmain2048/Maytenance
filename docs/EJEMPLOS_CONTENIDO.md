# Contenido de las seis plantillas de ejemplo (definido por Claude, 27-11-2026)

Reglas comunes:

- Todas las actividades llevan estado (Realizada / No realizada con motivo / No aplica), «Observaciones» (texto largo, opcional) y «Fotografías» (foto, sin máximo; la plantilla imprime hasta 4 en grilla 2×2 y el resto en anexo).
- Los rangos `min`/`max` son **criterios de ejemplo** configurables. Se rotulan «Criterio de ejemplo» en la ayuda y no deben presentarse como límites normativos ni de fabricante. Ninguna plantilla cita normas.
- Portada (§15): logo, empresa, cliente, planta, equipos, OT, fechas, técnico, responsable, índice de actividades y tabla de revisiones con firmas.
- Cierre común: «Conclusiones» (texto largo, obligatorio), «Recomendaciones» (texto largo), «Estado final del equipo» (selección: Operativo / Operativo con observaciones / Fuera de servicio).
- Identificadores en minúsculas con guiones bajos, estables. Instrucciones de seguridad como campos `instruccion` de uso operativo (no se imprimen).

## 1. Genérica multiactividad (`generica`)

Generales: `contacto_cliente` (texto), `condiciones_trabajo` (texto largo).
Actividades:

- `seguridad` (fija): instrucción «Confirme permisos de trabajo y bloqueo antes de intervenir»; `permiso_trabajo` (texto, n.º de permiso); `bloqueo_aplicado` (casilla).
- `inspeccion_inicial` (fija): `estado_general` (selección: Bueno / Regular / Malo).
- `tarea` (repetible, mín. 1, rótulo «Tarea {n}», campo de rótulo `descripcion`): `descripcion` (texto), `resultado` (selección: Conforme / No conforme / Pendiente), `medicion` (número, unidad libre), `unidad_medicion` (texto corto).
- `prueba_final` (fija): `prueba_funcional` (selección: Satisfactoria / No satisfactoria).

## 2. Tableros eléctricos (`tableros`)

Generales: `tablero_id` (texto), `tension_nominal` (número, V), `corriente_nominal` (número, A).
Actividades:

- `inspeccion_visual` (fija): `envolvente` (selección: Bueno / Regular / Malo), `rotulacion_ok` (casilla), `senaletica_ok` (casilla), `cerraduras_ok` (casilla).
- `limpieza` (fija): `limpieza_realizada` (casilla), `metodo_limpieza` (selección: Aspirado / Paño seco / Aire seco).
- `reapriete` (fija): `torque_aplicado` (número, N·m), `puntos_reapretados` (número).
- `termografia` (repetible, rótulo «Circuito {n}», campo de rótulo `circuito`): `circuito` (texto), `temperatura_max` (número, °C, criterio de ejemplo 0–70), `delta_t` (número, °C, criterio de ejemplo 0–10), `carga_porcentaje` (número, %).
- `protecciones` (repetible, rótulo «Interruptor {n}», campo de rótulo `interruptor`): `interruptor` (texto), `corriente_ajuste` (número, A), `operacion` (selección: Correcta / Incorrecta), `prueba_diferencial` (casilla, permite No aplica), `tiempo_disparo` (número, ms, permite No aplica).
- `aislamiento` (fija): `tension_prueba` (número, V), `resistencia_aislamiento` (número, MΩ, criterio de ejemplo ≥ 100).
- `puesta_tierra` (fija): `continuidad_tierra` (número, Ω, criterio de ejemplo 0–1).

## 3. Transformadores (`transformadores`)

Generales: `transformador_id` (texto), `potencia` (número, kVA), `relacion_nominal` (texto, p. ej. «13,2/0,4 kV»), `tipo` (selección: En aceite / Seco).
Actividades:

- `inspeccion_visual` (fija): `fugas` (selección: Sin fugas / Leve / Severa; permite No aplica), `estado_pintura` (selección: Bueno / Regular / Malo), `silicagel` (selección: Normal / Saturado; permite No aplica).
- `aceite` (fija, permite No aplica): `nivel_aceite` (selección: Normal / Bajo / Alto), `temperatura_aceite` (número, °C), `temperatura_devanado` (número, °C), `muestra_tomada` (casilla), `numero_muestra` (texto).
- `aislamiento` (repetible, rótulo «Prueba {n}», campo de rótulo `configuracion`): `configuracion` (selección: AT–BT / AT–Tierra / BT–Tierra), `tension_prueba` (número, V), `r_1min` (número, MΩ), `r_10min` (número, MΩ), `indice_polarizacion` (número, sin unidad, criterio de ejemplo ≥ 2).
- `relacion_transformacion` (repetible, rótulo «Tap {n}», campo de rótulo `tap`): `tap` (texto), `relacion_medida` (número), `desviacion` (número, %, criterio de ejemplo −0,5 a 0,5).
- `resistencia_devanados` (fija): `r_fase_a`, `r_fase_b`, `r_fase_c` (número, mΩ).
- `conexiones_tierra` (fija): `conexiones_ok` (casilla), `resistencia_tierra` (número, Ω).

## 4. Motores (`motores`)

Generales: `motor_tag` (texto), `potencia` (número, kW), `tension` (número, V), `velocidad` (número, rpm).
Actividades:

- `inspeccion_visual` (fija): `estado_general` (selección: Bueno / Regular / Malo), `ventilacion_ok` (casilla).
- `limpieza` (fija): `limpieza_realizada` (casilla).
- `temperaturas` (fija): `temp_carcasa` (número, °C), `temp_rodamiento_la` (número, °C), `temp_rodamiento_loa` (número, °C).
- `vibraciones` (repetible, rótulo «Punto {n}», campo de rótulo `punto`): `punto` (selección: LA horizontal / LA vertical / LA axial / LOA horizontal / LOA vertical / LOA axial), `velocidad_vibracion` (número, mm/s, criterio de ejemplo 0–4,5).
- `aislamiento` (fija): `tension_prueba` (número, V), `resistencia_aislamiento` (número, MΩ), `indice_polarizacion` (número).
- `corrientes` (fija): `corriente_r`, `corriente_s`, `corriente_t` (número, A).
- `lubricacion` (fija, permite No aplica): `lubricado` (casilla), `cantidad_grasa` (número, g).
- `alineamiento` (fija, permite No aplica): `desalineamiento_radial` (número, mm), `desalineamiento_angular` (número, mm/100 mm).

## 5. Bancos de baterías (`baterias`)

Generales: `banco_id` (texto), `tecnologia` (selección: Plomo-ácido VRLA / Plomo-ácido ventilada / Níquel-cadmio / Ion-litio), `tension_nominal` (número, V), `numero_celdas` (número), `capacidad` (número, Ah).
Actividades:

- `inspeccion_visual` (fija): `fugas_sulfatacion` (selección: Sin hallazgos / Leve / Severa), `hinchamiento` (casilla «Se observa hinchamiento»), `ventilacion_sala_ok` (casilla).
- `banco` (fija): `tension_flotacion` (número, V), `corriente_flotacion` (número, A), `temperatura_sala` (número, °C).
- `celdas` (repetible, rótulo «Celda {n}», campo de rótulo `celda`): `celda` (texto), `tension_celda` (número, V), `resistencia_interna` (número, mΩ), `temperatura_borne` (número, °C), `densidad` (número, g/cm³, permite No aplica).
- `conexiones` (fija): `reapriete_realizado` (casilla), `torque_aplicado` (número, N·m).
- `cargador` (fija): `estado_cargador` (selección: Normal / Con alarma / Fuera de servicio), `alarmas` (texto).

## 6. Paneles solares (`paneles_solares`)

Generales: `planta_fv` (texto), `potencia_instalada` (número, kWp), `numero_strings` (número).
Actividades:

- `inspeccion_modulos` (fija): `suciedad` (selección: Baja / Media / Alta), `roturas` (casilla «Se observan roturas»), `puntos_calientes` (casilla «Se observan puntos calientes»).
- `limpieza_modulos` (fija, permite No aplica): `limpieza_realizada` (casilla), `metodo` (selección: Agua desmineralizada / En seco).
- `strings` (repetible, rótulo «String {n}», campo de rótulo `string`): `string` (texto), `voc` (número, V), `isc` (número, A), `irradiancia` (número, W/m²), `temperatura_modulo` (número, °C).
- `inversores` (repetible, rótulo «Inversor {n}», campo de rótulo `inversor`): `inversor` (texto), `potencia_activa` (número, kW), `estado_inversor` (selección: Operativo / Con alarma / Detenido), `alarmas` (texto).
- `estructura_tierra` (fija): `estructura_ok` (casilla), `resistencia_tierra` (número, Ω).
- `tableros_dc_ac` (fija): `fusibles_ok` (casilla), `protecciones_ok` (casilla).

## Diseño de los informes

- LaTeX: portada en página propia (logo, título, datos y tabla de revisiones), índice de actividades en la página 2, cada actividad como sección con tabla de mediciones (variable, valor, unidad, criterio de ejemplo y estado «Dentro / Fuera / Sin dato»), observaciones y grilla 2×2. Las repetibles se presentan como una tabla resumen (una fila por instancia) seguida del detalle por instancia con sus fotos. El cierre va al final, y `\anexofotos` después.
- PDF sobre base: base generada por script con DejaVu (portada, página de actividades fijas, una página modelo por actividad repetible y página de cierre), zonas ya vinculadas y grillas de fotos 2×2.

## Datos de muestra (`muestra.json`) — definidos por Claude (27-11-2026)

Los valores son ficticios, pero técnicamente coherentes. No representan límites ni resultados de equipos reales. Las instancias usan el rótulo de su campo (nunca «Ejemplo n»). Las fotos se reparten con 0, 1, 4 y 6 por actividad, como en el lote A. Formato numérico con coma decimal en la presentación.

### Motores (M-204, 75 kW, 400 V, 1480 rpm)

- Inspección visual: Realizada · Bueno · ventilación correcta.
- Limpieza: Realizada.
- Temperaturas: carcasa 62 °C, rodamiento LA 58 °C, rodamiento LOA 54 °C.
- Vibraciones (6 puntos, mm/s): LA horizontal 2,1 · LA vertical 1,6 · LA axial 1,2 · LOA horizontal 3,4 · LOA vertical 4,9 (fuera del criterio de ejemplo 0–4,5) · LOA axial 1,0.
- Aislamiento: tensión de prueba 1000 V · 850 MΩ · IP 3,1.
- Corrientes: R 118 A · S 121 A · T 119 A.
- Lubricación: **No aplica** — «Rodamientos sellados de por vida».
- Alineamiento: **No realizada** — «Acople no accesible sin retirar la guarda; se programa para la próxima detención».

### Bancos de baterías (BB-01 · Sala de control; plomo-ácido VRLA; 125 V nominal; 60 celdas; 200 Ah)

- Agregar al formulario criterios de ejemplo: `tension_celda` 2,20–2,30 V; `resistencia_interna` 0–1,0 mΩ.
- Inspección visual: Realizada · Sin hallazgos · sin hinchamiento · ventilación correcta.
- Banco: flotación 135,0 V · 0,4 A · sala 23 °C.
- Celdas (6 instancias «Celda 1» … «Celda 6»), en V / mΩ / °C:
  1: 2,25 / 0,82 / 24 · 2: 2,24 / 0,85 / 24 · 3: 2,26 / 0,80 / 24 · 4: 2,18 / 1,32 / 26 (fuera en tensión y resistencia) · 5: 2,25 / 0,83 / 24 · 6: 2,25 / 0,81 / 24. Densidad: No aplica (VRLA).
- Conexiones: **No realizada** — «Banco sin respaldo durante la intervención; el reapriete requiere ventana de mantenimiento».
- Cargador: **No aplica** — «Cargador fuera del alcance de esta OT (lo mantiene el contratista)».

### Paneles solares (PFV Los Maitenes · 1200 kWp · 96 strings)

- Agregar criterio de ejemplo: `voc` 780–860 V.
- Inspección de módulos: Realizada · suciedad Baja · sin roturas · se observan puntos calientes (1 módulo, mesa 12).
- Limpieza de módulos: **No aplica** — «Limpieza ejecutada por el contratista la semana anterior».
- Strings (5 instancias «S-01» … «S-05»), Voc V / Isc A / irradiancia W/m² / temperatura del módulo °C:
  S-01: 812 / 10,8 / 905 / 48 · S-02: 809 / 10,7 / 905 / 48 · S-03: 806 / 10,9 / 910 / 49 · S-04: 744 / 10,6 / 910 / 49 (fuera) · S-05: 811 / 10,8 / 915 / 50.
- Inversores: INV-01 · 498 kW · Operativo · «Sin alarmas»; INV-02 · 412 kW · Con alarma · «Advertencia de aislamiento DC (código de ejemplo)».
- Estructura y tierra: Realizada · estructura correcta · 2,8 Ω.
- Tableros DC/AC: **No realizada** — «Tablero AC energizado; requiere permiso de desconexión».

### Corrección en Transformadores (TR-01, 630 kVA, 13,2/0,4 kV)

- Aislamiento: AT–BT 5000 V · R1min 2400 MΩ · R10min 5800 MΩ · IP 2,4; AT–Tierra 5000 V · 2100 / 4300 MΩ · IP 2,0; BT–Tierra 1000 V · 900 / 1400 MΩ · IP 1,6 (fuera del criterio de ejemplo ≥ 2).
- Relación de transformación (taps con relaciones distintas, nominal 33,00): Tap 1 (+5 %) 34,67 / desv. 0,03 % · Tap 2 (+2,5 %) 33,84 / 0,06 % · Tap 3 (nominal) 33,02 / 0,06 % · Tap 4 (−2,5 %) 32,10 / −0,73 % (fuera del criterio de ejemplo ±0,5 %) · Tap 5 (−5 %) 31,36 / 0,03 %.
- Resistencia de devanados: 12,1 / 12,2 / 12,1 mΩ.

Ajuste de cierre de Codex: la fase C de resistencia de devanados usa 12,3 mΩ (fases A/B: 12,1 / 12,2). La propuesta 12,1 / 12,2 / 12,1 repetía dos de tres mediciones y contradecía la regla de contenido 2(b); se prioriza el cumplimiento estricto de esa regla.
