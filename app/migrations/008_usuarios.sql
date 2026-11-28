ALTER TABLE usuarios ADD contrasena_temporal boolean NOT NULL DEFAULT false, ADD ultimo_ingreso timestamptz;
CREATE TABLE auditoria_usuarios (id uuid PRIMARY KEY, org_id uuid NOT NULL, actor_id uuid NOT NULL, usuario_id uuid NOT NULL, accion text NOT NULL, en timestamptz NOT NULL DEFAULT now());
ALTER TABLE ejecucion_eventos DROP CONSTRAINT ejecucion_eventos_tipo_check;
ALTER TABLE ejecucion_eventos ADD CHECK(tipo IN ('inicio','pausa','reanudacion','impedimento','entrega','devolucion','reasignacion'));
CREATE TABLE orden_reasignaciones (org_id uuid NOT NULL, orden_id uuid NOT NULL, anterior_id uuid NOT NULL, nuevo_id uuid NOT NULL, actor_id uuid NOT NULL, en timestamptz NOT NULL DEFAULT now());
