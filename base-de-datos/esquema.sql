-- Esquema de la base de datos SQLite de la caja (generado desde js/base-datos.js; editar allá)
PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------ información
CREATE TABLE info (
  clave TEXT PRIMARY KEY,
  valor TEXT
);

CREATE TABLE negocio (
  id        INTEGER PRIMARY KEY CHECK (id = 1),
  nombre    TEXT NOT NULL,
  nit       TEXT,
  direccion TEXT,
  telefono  TEXT,
  mensaje   TEXT
);

-- ------------------------------------------------------------ menú
CREATE TABLE categorias (
  id     TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  icono  TEXT,
  orden  INTEGER NOT NULL
);

CREATE TABLE productos (
  id            TEXT PRIMARY KEY,
  categoria_id  TEXT REFERENCES categorias(id),
  nombre        TEXT NOT NULL,
  precio        INTEGER NOT NULL DEFAULT 0 CHECK (precio >= 0),  -- pesos; 0 = se pregunta al vender
  activo        INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  titulo_opcion TEXT
);
CREATE INDEX ix_productos_categoria ON productos(categoria_id);

CREATE TABLE producto_opciones (
  id          INTEGER PRIMARY KEY,
  producto_id TEXT NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  orden       INTEGER NOT NULL,
  etiqueta    TEXT NOT NULL,
  precio      INTEGER CHECK (precio IS NULL OR precio >= 0),        -- NULL = usa el precio del producto
  UNIQUE (producto_id, orden)
);

-- ------------------------------------------------------------ personas
-- Las contraseñas NO se exportan.
CREATE TABLE empleados (
  id      TEXT PRIMARY KEY,
  nombre  TEXT NOT NULL,
  usuario TEXT NOT NULL UNIQUE COLLATE NOCASE,
  rol     TEXT NOT NULL CHECK (rol IN ('admin', 'empleado')),
  estado  TEXT NOT NULL CHECK (estado IN ('activo', 'pendiente', 'inactivo')),
  creado  TEXT                                                     -- fecha y hora local
);

-- ------------------------------------------------------------ turnos
CREATE TABLE turnos (
  id             TEXT PRIMARY KEY,
  empleado_id    TEXT REFERENCES empleados(id),
  empleado       TEXT NOT NULL,                                    -- nombre al momento del turno
  apertura       TEXT NOT NULL,                                    -- 'AAAA-MM-DD HH:MM:SS' hora local
  cierre         TEXT,                                             -- NULL = turno abierto
  fecha          TEXT NOT NULL,                                    -- día de apertura 'AAAA-MM-DD'
  base           INTEGER NOT NULL DEFAULT 0,
  vendido        INTEGER,
  esperado       INTEGER,
  contado        INTEGER,
  diferencia     INTEGER,                                          -- contado - esperado (+ sobra / - falta)
  observaciones  TEXT
);
CREATE INDEX ix_turnos_fecha    ON turnos(fecha);
CREATE INDEX ix_turnos_empleado ON turnos(empleado_id, fecha);

-- ------------------------------------------------------------ ventas
CREATE TABLE ventas (
  id               TEXT PRIMARY KEY,
  numero           INTEGER NOT NULL UNIQUE,                        -- número de factura
  fecha_hora       TEXT NOT NULL,                                  -- 'AAAA-MM-DD HH:MM:SS' hora local
  fecha            TEXT NOT NULL,                                  -- 'AAAA-MM-DD'
  mes              TEXT NOT NULL,                                  -- 'AAAA-MM'
  hora             INTEGER NOT NULL CHECK (hora BETWEEN 0 AND 23),
  dia_semana       TEXT NOT NULL,                                  -- lunes, martes, ...
  empleado_id      TEXT REFERENCES empleados(id),
  empleado         TEXT NOT NULL,                                  -- nombre al momento de la venta
  turno_id         TEXT REFERENCES turnos(id),
  cliente          TEXT,
  total            INTEGER NOT NULL CHECK (total >= 0),
  metodo_pago      TEXT NOT NULL,
  recibido         INTEGER,
  cambio           INTEGER,
  nota             TEXT,
  estado           TEXT NOT NULL DEFAULT 'ok' CHECK (estado IN ('ok', 'anulada')),
  motivo_anulacion TEXT,
  anulada_por      TEXT,
  fecha_hora_utc   TEXT NOT NULL                                   -- tal como lo guarda la caja
);
CREATE INDEX ix_ventas_fecha          ON ventas(estado, fecha);
CREATE INDEX ix_ventas_mes            ON ventas(estado, mes);
CREATE INDEX ix_ventas_empleado_fecha ON ventas(empleado_id, fecha);
CREATE INDEX ix_ventas_metodo_fecha   ON ventas(metodo_pago, fecha);
CREATE INDEX ix_ventas_turno          ON ventas(turno_id);
CREATE INDEX ix_ventas_fecha_hora     ON ventas(fecha_hora);

CREATE TABLE venta_items (
  id              INTEGER PRIMARY KEY,
  venta_id        TEXT NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  linea           INTEGER NOT NULL,
  producto_id     TEXT,             -- sin llave foránea: el producto pudo borrarse del menú después
  categoria_id    TEXT,             -- categoría del producto al exportar (NULL si ya no existe)
  producto        TEXT NOT NULL,    -- nombre tal como se vendió
  opcion          TEXT,
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario INTEGER NOT NULL CHECK (precio_unitario >= 0),
  subtotal        INTEGER GENERATED ALWAYS AS (cantidad * precio_unitario) STORED,
  UNIQUE (venta_id, linea)
);
CREATE INDEX ix_items_venta     ON venta_items(venta_id);
CREATE INDEX ix_items_producto  ON venta_items(producto_id);
CREATE INDEX ix_items_categoria ON venta_items(categoria_id);
CREATE INDEX ix_items_nombre    ON venta_items(producto, opcion);

-- ------------------------------------------------------------ cuentas guardadas (mesas sin cobrar)
CREATE TABLE cuentas_abiertas (
  id          TEXT PRIMARY KEY,
  cliente     TEXT,
  empleado_id TEXT REFERENCES empleados(id),
  empleado    TEXT,
  creada      TEXT,
  actualizada TEXT
);
CREATE TABLE cuenta_items (
  id              INTEGER PRIMARY KEY,
  cuenta_id       TEXT NOT NULL REFERENCES cuentas_abiertas(id) ON DELETE CASCADE,
  linea           INTEGER NOT NULL,
  producto_id     TEXT,
  producto        TEXT NOT NULL,
  opcion          TEXT,
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario INTEGER NOT NULL,
  subtotal        INTEGER GENERATED ALWAYS AS (cantidad * precio_unitario) STORED,
  UNIQUE (cuenta_id, linea)
);

-- ============================================================ VISTAS (consultas listas)
-- Todas ignoran las ventas anuladas, salvo v_ventas_anuladas.

-- Cada producto vendido con su fecha, empleado, método y categoría
CREATE VIEW v_detalle_ventas AS
SELECT v.numero AS factura, v.fecha, v.fecha_hora, v.mes, v.hora, v.dia_semana,
       v.empleado, v.metodo_pago, v.cliente,
       COALESCE(c.nombre, 'Sin categoría') AS categoria,
       i.producto, i.opcion, i.cantidad, i.precio_unitario, i.subtotal,
       v.id AS venta_id, i.producto_id, v.empleado_id, v.turno_id
FROM venta_items i
JOIN ventas v      ON v.id = i.venta_id AND v.estado = 'ok'
LEFT JOIN categorias c ON c.id = i.categoria_id;

CREATE VIEW v_ventas_por_dia AS
SELECT fecha, dia_semana,
       COUNT(*)            AS facturas,
       SUM(total)          AS total,
       CAST(ROUND(AVG(total)) AS INTEGER)   AS ticket_promedio
FROM ventas WHERE estado = 'ok'
GROUP BY fecha ORDER BY fecha;

CREATE VIEW v_ventas_por_mes AS
SELECT mes,
       COUNT(*)               AS facturas,
       SUM(total)             AS total,
       CAST(ROUND(AVG(total)) AS INTEGER)      AS ticket_promedio,
       COUNT(DISTINCT fecha)  AS dias_con_ventas
FROM ventas WHERE estado = 'ok'
GROUP BY mes ORDER BY mes;

-- Un renglón por día con cada método de pago en su columna (para cuadrar con el banco)
CREATE VIEW v_resumen_diario AS
SELECT fecha,
       COUNT(*) AS facturas,
       SUM(total) AS total,
       SUM(CASE WHEN metodo_pago = 'Efectivo'       THEN total ELSE 0 END) AS efectivo,
       SUM(CASE WHEN metodo_pago = 'Nequi'          THEN total ELSE 0 END) AS nequi,
       SUM(CASE WHEN metodo_pago = 'Daviplata'      THEN total ELSE 0 END) AS daviplata,
       SUM(CASE WHEN metodo_pago = 'Tarjeta'        THEN total ELSE 0 END) AS tarjeta,
       SUM(CASE WHEN metodo_pago = 'Transferencia'  THEN total ELSE 0 END) AS transferencia,
       SUM(CASE WHEN metodo_pago = 'Bancolombia QR' THEN total ELSE 0 END) AS bancolombia_qr
FROM ventas WHERE estado = 'ok'
GROUP BY fecha ORDER BY fecha;

CREATE VIEW v_ventas_por_metodo AS
SELECT fecha, metodo_pago, COUNT(*) AS facturas, SUM(total) AS total
FROM ventas WHERE estado = 'ok'
GROUP BY fecha, metodo_pago ORDER BY fecha, total DESC;

CREATE VIEW v_ventas_por_empleado AS
SELECT fecha, empleado, COUNT(*) AS facturas, SUM(total) AS total, CAST(ROUND(AVG(total)) AS INTEGER) AS ticket_promedio
FROM ventas WHERE estado = 'ok'
GROUP BY fecha, empleado_id ORDER BY fecha, total DESC;

CREATE VIEW v_ventas_por_hora AS
SELECT hora, printf('%02d:00 - %02d:59', hora, hora) AS franja,
       COUNT(*) AS facturas, SUM(total) AS total,
       COUNT(DISTINCT fecha) AS dias,
       CAST(ROUND(1.0 * SUM(total) / COUNT(DISTINCT fecha)) AS INTEGER) AS promedio_por_dia
FROM ventas WHERE estado = 'ok'
GROUP BY hora ORDER BY hora;

CREATE VIEW v_ventas_por_dia_semana AS
SELECT dia_semana, COUNT(*) AS facturas, SUM(total) AS total,
       COUNT(DISTINCT fecha) AS dias,
       CAST(ROUND(1.0 * SUM(total) / COUNT(DISTINCT fecha)) AS INTEGER) AS promedio_por_dia
FROM ventas WHERE estado = 'ok'
GROUP BY dia_semana
ORDER BY CASE dia_semana WHEN 'lunes' THEN 1 WHEN 'martes' THEN 2 WHEN 'miércoles' THEN 3
  WHEN 'jueves' THEN 4 WHEN 'viernes' THEN 5 WHEN 'sábado' THEN 6 ELSE 7 END;

-- Ranking histórico de productos (para un período usa v_detalle_ventas con WHERE fecha BETWEEN ...)
CREATE VIEW v_productos_mas_vendidos AS
SELECT producto, categoria, SUM(cantidad) AS unidades, SUM(subtotal) AS total,
       COUNT(DISTINCT venta_id) AS facturas
FROM v_detalle_ventas
GROUP BY producto, categoria ORDER BY unidades DESC;

CREATE VIEW v_productos_por_opcion AS
SELECT producto, COALESCE(opcion, '—') AS opcion, SUM(cantidad) AS unidades, SUM(subtotal) AS total
FROM v_detalle_ventas
GROUP BY producto, opcion ORDER BY producto, unidades DESC;

CREATE VIEW v_ventas_por_categoria AS
SELECT categoria, SUM(cantidad) AS unidades, SUM(subtotal) AS total
FROM v_detalle_ventas
GROUP BY categoria ORDER BY total DESC;

-- Productos activos del menú que nunca se han vendido
CREATE VIEW v_productos_sin_ventas AS
SELECT p.id, p.nombre, c.nombre AS categoria, p.precio
FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id
WHERE p.activo = 1
  AND NOT EXISTS (SELECT 1 FROM venta_items i JOIN ventas v ON v.id = i.venta_id AND v.estado = 'ok'
                  WHERE i.producto_id = p.id);

CREATE VIEW v_cuadre_turnos AS
SELECT t.fecha, t.empleado, t.apertura, t.cierre, t.base, t.vendido, t.esperado, t.contado, t.diferencia,
       CASE WHEN t.cierre IS NULL THEN 'abierto'
            WHEN t.diferencia = 0 THEN 'cuadra'
            WHEN t.diferencia > 0 THEN 'sobra'
            ELSE 'falta' END AS resultado,
       (SELECT COUNT(*) FROM ventas v WHERE v.turno_id = t.id AND v.estado = 'ok') AS facturas,
       t.observaciones
FROM turnos t ORDER BY t.apertura;

CREATE VIEW v_ventas_anuladas AS
SELECT numero AS factura, fecha_hora, empleado, total, metodo_pago, motivo_anulacion, anulada_por
FROM ventas WHERE estado = 'anulada' ORDER BY fecha_hora;

-- Menú con todas sus opciones y el precio final de cada una
CREATE VIEW v_menu AS
SELECT c.nombre AS categoria, p.nombre AS producto, o.etiqueta AS opcion,
       COALESCE(o.precio, p.precio) AS precio, p.activo
FROM productos p
LEFT JOIN categorias c ON c.id = p.categoria_id
LEFT JOIN producto_opciones o ON o.producto_id = p.id
ORDER BY c.orden, p.nombre, o.orden;
