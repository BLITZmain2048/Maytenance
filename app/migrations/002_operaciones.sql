CREATE TABLE operaciones (
 op_id uuid PRIMARY KEY, org_id uuid NOT NULL, usuario_id uuid NOT NULL,
 huella text NOT NULL, resultado jsonb NOT NULL, creada_en timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(org_id,usuario_id) REFERENCES usuarios(org_id,id)
);
-- Defensa adicional: una publicación y las versiones que referencia no se reescriben.
CREATE FUNCTION proteger_version_publicada() RETURNS trigger AS $$
BEGIN
 IF OLD.estado = 'publicada' THEN RAISE EXCEPTION 'Una versión publicada es inmutable'; END IF;
 RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER plantilla_inmutable BEFORE UPDATE OR DELETE ON plantilla_versiones FOR EACH ROW EXECUTE FUNCTION proteger_version_publicada();
CREATE TRIGGER formulario_inmutable BEFORE UPDATE OR DELETE ON formulario_versiones FOR EACH ROW EXECUTE FUNCTION proteger_version_publicada();
CREATE TRIGGER vinculo_inmutable BEFORE UPDATE OR DELETE ON vinculacion_versiones FOR EACH ROW EXECUTE FUNCTION proteger_version_publicada();
CREATE FUNCTION proteger_publicacion() RETURNS trigger AS $$
BEGIN
 RAISE EXCEPTION 'Una publicación es inmutable';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER publicacion_inmutable BEFORE UPDATE OR DELETE ON publicaciones FOR EACH ROW EXECUTE FUNCTION proteger_publicacion();
CREATE FUNCTION proteger_publicacion_orden() RETURNS trigger AS $$
BEGIN
 IF OLD.publicacion_id <> NEW.publicacion_id THEN RAISE EXCEPTION 'La OT conserva su publicación'; END IF;
 RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER orden_publicacion BEFORE UPDATE ON ordenes FOR EACH ROW EXECUTE FUNCTION proteger_publicacion_orden();

ALTER TABLE ejecuciones ADD COLUMN observaciones text NOT NULL DEFAULT '';
