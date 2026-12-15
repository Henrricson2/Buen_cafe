/* =====================================================================
   Exportar la caja a una base de datos SQLite (.db)
   - ESQUEMA: tablas, índices y vistas pensados para hacer consultas.
   - construirBaseDatos(SQL, datos): arma el .db a partir de los datos de
     la caja (los mismos del respaldo .json) y devuelve sus bytes.
   - exportarSQLite(datos): lo usa el botón de Ajustes en el navegador.
   La librería SQLite (js/vendor/sql-wasm-inline.js) solo se carga al
   pulsar el botón, así la caja sigue abriendo igual de rápido.
   ===================================================================== */
(function (raiz) {
  "use strict";

  const VERSION_ESQUEMA = 1;

  const ESQUEMA = `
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
`;

  const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const pad = (n) => String(n).padStart(2, "0");
  // Fecha ISO (UTC) -> partes en la hora local del equipo, igual que muestra la caja
  function local(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d)) return null;
    const fecha = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    return {
      fecha, mes: fecha.slice(0, 7), hora: d.getHours(), dia: DIAS[d.getDay()],
      fechaHora: fecha + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds())
    };
  }
  const n = (x) => (x == null || x === "" || isNaN(Number(x)) ? null : Math.round(Number(x)));
  const t = (x) => (x == null || String(x).trim() === "" ? null : String(x));

  // opciones.conModelo: guarda además los datos completos de la caja (incluye claves cifradas)
  // en la tabla caja_datos, para que otros equipos puedan cargarlos (sincronización OneDrive).
  function construirBaseDatos(SQL, datos, opciones) {
    opciones = opciones || {};
    const bd = new SQL.Database();
    try {
      bd.exec(ESQUEMA);
      bd.exec("BEGIN");
      const ins = (sql, filas) => { const st = bd.prepare(sql); filas.forEach((f) => st.run(f)); st.free(); };

      const ahora = new Date();
      ins("INSERT INTO info VALUES (?, ?)", [
        ["version_esquema", String(VERSION_ESQUEMA)],
        ["exportado", local(ahora.toISOString()).fechaHora],
        ["origen", "Caja registradora · La Casa del Buen Café"],
        ["consecutivo_facturas", String(datos.consecutivo || 0)]
      ]);

      const neg = datos.negocio || {};
      ins("INSERT INTO negocio VALUES (1, ?, ?, ?, ?, ?)", [[neg.nombre || "La Casa del Buen Café", t(neg.nit), t(neg.direccion), t(neg.telefono), t(neg.mensaje)]]);

      const cats = datos.categorias || [];
      ins("INSERT INTO categorias VALUES (?, ?, ?, ?)", cats.map((c, i) => [c.id, c.nombre, t(c.icono), i + 1]));
      const catIds = new Set(cats.map((c) => c.id));

      const prods = datos.productos || [];
      const catDeProducto = {};
      ins("INSERT INTO productos VALUES (?, ?, ?, ?, ?, ?)", prods.map((p) => {
        catDeProducto[p.id] = catIds.has(p.cat) ? p.cat : null;
        return [p.id, catDeProducto[p.id], p.nombre, n(p.precio) || 0, p.activo === false ? 0 : 1, t(p.titulo)];
      }));
      const filasOpciones = [];
      prods.forEach((p) => (p.opciones || []).forEach((o, i) => filasOpciones.push([p.id, i + 1, o.etq, n(o.precio)])));
      ins("INSERT INTO producto_opciones (producto_id, orden, etiqueta, precio) VALUES (?, ?, ?, ?)", filasOpciones);

      const usuarios = datos.usuarios || [];
      ins("INSERT INTO empleados VALUES (?, ?, ?, ?, ?, ?)", usuarios.map((u) => [
        u.id, u.nombre, u.usuario, u.rol === "admin" ? "admin" : "empleado",
        ["activo", "pendiente", "inactivo"].includes(u.estado) ? u.estado : "activo",
        u.creado ? local(u.creado).fechaHora : null
      ]));
      const empIds = new Set(usuarios.map((u) => u.id));
      const emp = (id) => (empIds.has(id) ? id : null);

      const turnos = datos.turnos || [];
      ins("INSERT INTO turnos VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", turnos.map((x) => {
        const a = local(x.apertura);
        return [x.id, emp(x.usuarioId), x.usuarioNombre || "", a ? a.fechaHora : "", x.cierre ? local(x.cierre).fechaHora : null,
          a ? a.fecha : "", n(x.base) || 0, n(x.vendido), n(x.esperado), n(x.contado), n(x.diferencia), t(x.obs)];
      }));
      const turnoIds = new Set(turnos.map((x) => x.id));

      const stV = bd.prepare("INSERT INTO ventas VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
      const stI = bd.prepare("INSERT INTO venta_items (venta_id, linea, producto_id, categoria_id, producto, opcion, cantidad, precio_unitario) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
      (datos.ventas || []).forEach((v) => {
        const f = local(v.fecha);
        stV.run([v.id, v.numero, f.fechaHora, f.fecha, f.mes, f.hora, f.dia, emp(v.usuarioId), v.usuarioNombre || "",
          turnoIds.has(v.turnoId) ? v.turnoId : null, t(v.cliente), n(v.total) || 0, v.metodo || "Efectivo",
          n(v.recibido), n(v.cambio), t(v.nota), v.estado === "anulada" ? "anulada" : "ok", t(v.motivo), t(v.anuladaPor), v.fecha]);
        (v.items || []).forEach((i, k) => stI.run([v.id, k + 1, t(i.pid), catDeProducto[i.pid] ?? null, i.nombre, t(i.opcion), n(i.cant) || 1, n(i.precio) || 0]));
      });
      stV.free(); stI.free();

      const stC = bd.prepare("INSERT INTO cuentas_abiertas VALUES (?, ?, ?, ?, ?, ?)");
      const stCI = bd.prepare("INSERT INTO cuenta_items (cuenta_id, linea, producto_id, producto, opcion, cantidad, precio_unitario) VALUES (?, ?, ?, ?, ?, ?, ?)");
      (datos.cuentas || []).forEach((c) => {
        stC.run([c.id, t(c.cliente), emp(c.usuarioId), t(c.usuarioNombre), c.creada ? local(c.creada).fechaHora : null, c.actualizada ? local(c.actualizada).fechaHora : null]);
        (c.items || []).forEach((i, k) => stCI.run([c.id, k + 1, t(i.pid), i.nombre, t(i.opcion), n(i.cant) || 1, n(i.precio) || 0]));
      });
      stC.free(); stCI.free();

      if (opciones.conModelo) {
        bd.exec("CREATE TABLE caja_datos (clave TEXT PRIMARY KEY, json TEXT NOT NULL)");
        ins("INSERT INTO caja_datos VALUES (?, ?)", [["modelo", JSON.stringify(datos)]]);
      }

      bd.exec("COMMIT");
      const malas = bd.exec("PRAGMA foreign_key_check");
      if (malas.length) throw new Error("Datos inconsistentes: " + JSON.stringify(malas[0].values.slice(0, 3)));
      bd.exec("ANALYZE");
      return bd.export();
    } finally {
      bd.close();
    }
  }

  // ---------------------------------------------------------------- navegador
  let cargaSQL = null;
  function cargarSQL() {
    if (!cargaSQL) {
      cargaSQL = new Promise((ok, mal) => {
        const s = document.createElement("script");
        s.src = "js/vendor/sql-wasm-inline.js";
        s.onload = () => raiz.initSqlJs().then(ok, mal);
        s.onerror = () => { cargaSQL = null; mal(new Error("No se pudo cargar la librería SQLite")); };
        document.head.appendChild(s);
      });
    }
    return cargaSQL;
  }
  async function exportarSQLite(datos, opciones) {
    const SQL = await cargarSQL();
    return construirBaseDatos(SQL, datos, opciones);
  }
  // Lee los datos completos de la caja guardados en un .db (null si el archivo no los trae)
  function leerModelo(SQL, bytes) {
    if (!bytes || !bytes.length) return null;
    const bd = new SQL.Database(bytes);
    try {
      const t = bd.exec("SELECT json FROM caja_datos WHERE clave = 'modelo'");
      return t.length ? JSON.parse(t[0].values[0][0]) : null;
    } catch (e) { return null; } finally { bd.close(); }
  }
  async function leerModeloDe(bytes) { return leerModelo(await cargarSQL(), bytes); }

  // ---------------------------------------------------------------- guardado automático en un archivo
  // Usa la API de acceso a archivos de Chrome/Edge en el computador: el usuario
  // elige una vez dónde va el .db (por ejemplo su carpeta de OneDrive) y la caja
  // lo reescribe después de cada cambio. OneDrive lo sincroniza solo.
  const IDB = "buencafe_archivos", ALMACEN = "handles", CLAVE = "auto_db";
  const soportaArchivo = () => typeof raiz.showSaveFilePicker === "function";
  function idb(modo, fn) {
    return new Promise((ok, mal) => {
      const r = indexedDB.open(IDB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ALMACEN);
      r.onerror = () => mal(r.error);
      r.onsuccess = () => {
        const tx = r.result.transaction(ALMACEN, modo); const st = tx.objectStore(ALMACEN);
        const q = fn(st); tx.oncomplete = () => { r.result.close(); ok(q && q.result); }; tx.onerror = () => mal(tx.error);
      };
    });
  }
  const auto = {
    handle: null, estado: "apagado", ultimo: null, error: null, alCambiar: null, _datos: null, _escribiendo: false, _pendiente: false, _timer: null,
    soportado: soportaArchivo,
    _avisar() { if (this.alCambiar) this.alCambiar(this); },
    async iniciar(obtenerDatos) {
      this._datos = obtenerDatos;
      try { this.handle = (await idb("readonly", (st) => st.get(CLAVE))) || null; } catch (e) { this.handle = null; }
      if (this.handle) await this._revisarPermiso(false);
      this._avisar();
    },
    async _revisarPermiso(pedir) {
      const op = { mode: "readwrite" };
      let p = this.handle.queryPermission ? await this.handle.queryPermission(op) : "granted";
      if (p !== "granted" && pedir && this.handle.requestPermission) p = await this.handle.requestPermission(op);
      this.estado = p === "granted" ? "activo" : "sin_permiso";
      return p === "granted";
    },
    async elegir() {
      const h = await raiz.showSaveFilePicker({ suggestedName: "buen_cafe.db", types: [{ description: "Base de datos SQLite", accept: { "application/vnd.sqlite3": [".db"] } }] });
      await this.conectar(h);
    },
    async conectar(h) {
      this.handle = h; await idb("readwrite", (st) => st.put(h, CLAVE));
      await this._revisarPermiso(true); this._avisar();
      if (this.estado === "activo") await this.guardarAhora();
    },
    async reactivar() { if (this.handle && (await this._revisarPermiso(true))) { this._avisar(); await this.guardarAhora(); } else this._avisar(); },
    async desconectar() { this.handle = null; this.estado = "apagado"; this.ultimo = null; this.error = null; await idb("readwrite", (st) => st.delete(CLAVE)); this._avisar(); },
    programar() {
      if (!this.handle || this.estado !== "activo") return;
      clearTimeout(this._timer); this._timer = setTimeout(() => this.guardarAhora(), 1200);
    },
    async guardarAhora() {
      if (!this.handle || this.estado !== "activo") return;
      if (this._escribiendo) { this._pendiente = true; return; }
      this._escribiendo = true; this.estado = "guardando"; this._avisar();
      try {
        const bytes = await exportarSQLite(this._datos());
        const w = await this.handle.createWritable();
        await w.write(bytes); await w.close();
        this.ultimo = new Date(); this.error = null; this.estado = "activo";
      } catch (e) {
        this.error = (e && e.message) || String(e);
        this.estado = e && e.name === "NotAllowedError" ? "sin_permiso" : "activo";
      } finally {
        this._escribiendo = false; this._avisar();
        if (this._pendiente) { this._pendiente = false; this.programar(); }
      }
    }
  };

  raiz.BaseDatosCaja = { ESQUEMA, VERSION_ESQUEMA, construirBaseDatos, exportarSQLite, leerModelo, leerModeloDe, auto };
})(typeof window !== "undefined" ? window : globalThis);
