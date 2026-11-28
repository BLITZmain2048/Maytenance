# Decisiones del incremento 2

No hay bloqueos que requieran respuesta para este incremento.

- Se sigue §2 (organización en todas las entidades) agregando `org_id` también a versiones, ejecuciones, eventos, informes y sesiones, ausente en sus listas abreviadas de §3. Las FK compuestas impiden referencias entre organizaciones.
- `intentos_acceso.org_id` admite NULL: también se deben limitar nombres inexistentes, sin asignarles una organización ficticia. Su clave es el nombre normalizado globalmente único. `migraciones_aplicadas` es metadato global del esquema.
- `reintentarEn` se expresa en segundos y la interfaz lo redondea hacia arriba a minutos. El quinto fallo ya devuelve 429.
- La autenticación local no configura HTTPS ni proxy TLS. La cookie usa Secure si Fastify recibe HTTPS; HTTP local permite ejecutar la revisión solicitada. El despliegue TLS queda para un encargo posterior.
