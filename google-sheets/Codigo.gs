/* =====================================================================
   Caja · La Casa del Buen Café — base de datos compartida en Google Sheets
   Pega este código en tu hoja: Extensiones → Apps Script.
   Luego: Implementar → Nueva implementación → Aplicación web
          Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario
   ===================================================================== */

// Clave secreta: la misma que pondrás en la caja. Cámbiala por una tuya (sin espacios).
const CLAVE = "CAMBIA_ESTA_CLAVE";

const ZONA = "America/Bogota";
const HOJA_SISTEMA = "_sistema";   // datos completos de la caja (no editar a mano)
const TROZO = 45000;               // una celda de Sheets admite máx. 50.000 caracteres

function doGet(e) { return responder(manejar(e.parameter || {})); }
function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { return responder({ error: "Datos inválidos" }); }
  return responder(manejar(p));
}
function responder(x) {
  return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);
}

function manejar(p) {
  if (!p.clave || p.clave !== CLAVE) return { error: "Clave incorrecta" };
  const props = PropertiesService.getScriptProperties();
  const version = () => Number(props.getProperty("version") || 0);
  if (p.accion === "version") return { version: version() };
  if (p.accion === "leer") return { version: version(), datos: leerModelo() };
  if (p.accion === "guardar") {
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      const v = version();
      if (Number(p.version) !== v) return { conflicto: true, version: v };
      escribirModelo(p.datos);
      props.setProperty("version", String(v + 1));
      SpreadsheetApp.flush();
      try { escribirTablas(p.datos); } catch (err) { console.error(err); }
      return { ok: true, version: v + 1 };
    } finally {
      lock.releaseLock();
    }
  }
  return { error: "Acción desconocida" };
}

// ---------------------------------------------------------------- datos completos (para los otros equipos)
function hoja(nombre) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(nombre) || ss.insertSheet(nombre);
}
function leerModelo() {
  const h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_SISTEMA);
  if (!h || h.getLastRow() === 0) return null;
  const txt = h.getRange(1, 1, h.getLastRow(), 1).getValues().map((r) => String(r[0]).slice(1)).join("");
  return txt ? JSON.parse(txt) : null;
}
function escribirModelo(datos) {
  const h = hoja(HOJA_SISTEMA);
  const txt = JSON.stringify(datos);
  const filas = [];
  // cada trozo empieza con "~" para que Sheets nunca lo tome como fórmula o número
  for (let i = 0; i < txt.length; i += TROZO) filas.push(["~" + txt.slice(i, i + TROZO)]);
  h.clear();
  if (filas.length) h.getRange(1, 1, filas.length, 1).setNumberFormat("@").setValues(filas);
  if (!h.isSheetHidden()) h.hideSheet();
}

// ---------------------------------------------------------------- tablas para consultar (se rehacen en cada guardado)
function fechaLocal(iso, formato) { return iso ? Utilities.formatDate(new Date(iso), ZONA, formato) : ""; }
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
function diaSemana(iso) { return DIAS[Number(Utilities.formatDate(new Date(iso), ZONA, "u")) % 7]; }

function escribirTabla(nombre, titulos, filas) {
  const h = hoja(nombre);
  h.clearContents();
  h.getRange(1, 1, 1, titulos.length).setValues([titulos]).setFontWeight("bold");
  if (filas.length) h.getRange(2, 1, filas.length, titulos.length).setValues(filas);
  h.setFrozenRows(1);
}
function escribirTablas(d) {
  const cats = {}; (d.categorias || []).forEach((c) => { cats[c.id] = c.nombre; });
  const catProd = {}; (d.productos || []).forEach((p) => { catProd[p.id] = cats[p.cat] || ""; });
  const ventas = (d.ventas || []).slice().sort((a, b) => a.numero - b.numero);

  escribirTabla("Ventas",
    ["Factura", "Fecha", "Hora", "Mes", "Día", "Empleado", "Cliente", "Total", "Método de pago", "Recibido", "Cambio", "Estado", "Motivo anulación", "Nota"],
    ventas.map((v) => [v.numero, fechaLocal(v.fecha, "yyyy-MM-dd"), fechaLocal(v.fecha, "HH:mm"), fechaLocal(v.fecha, "yyyy-MM"), diaSemana(v.fecha),
      v.usuarioNombre || "", v.cliente || "", v.total || 0, v.metodo || "", v.recibido || 0, v.cambio || 0, v.estado || "ok", v.motivo || "", v.nota || ""]));

  const detalle = [];
  ventas.forEach((v) => (v.items || []).forEach((i) => detalle.push([v.numero, fechaLocal(v.fecha, "yyyy-MM-dd"), fechaLocal(v.fecha, "HH:mm"), fechaLocal(v.fecha, "yyyy-MM"),
    v.usuarioNombre || "", catProd[i.pid] || "", i.nombre, i.opcion || "", i.cant, i.precio, i.cant * i.precio, v.metodo || "", v.estado || "ok"])));
  escribirTabla("Detalle", ["Factura", "Fecha", "Hora", "Mes", "Empleado", "Categoría", "Producto", "Opción", "Cantidad", "Precio unitario", "Subtotal", "Método de pago", "Estado"], detalle);

  escribirTabla("Turnos", ["Empleado", "Apertura", "Cierre", "Base", "Vendido", "Esperado", "Contado", "Diferencia", "Observaciones"],
    (d.turnos || []).map((t) => [t.usuarioNombre || "", fechaLocal(t.apertura, "yyyy-MM-dd HH:mm"), fechaLocal(t.cierre, "yyyy-MM-dd HH:mm"),
      t.base || 0, t.vendido == null ? "" : t.vendido, t.esperado == null ? "" : t.esperado, t.contado == null ? "" : t.contado, t.diferencia == null ? "" : t.diferencia, t.obs || ""]));

  const menu = [];
  (d.productos || []).forEach((p) => {
    if (!(p.opciones || []).length) menu.push([cats[p.cat] || "", p.nombre, "", p.precio || 0, p.activo === false ? "No" : "Sí"]);
    else p.opciones.forEach((o) => menu.push([cats[p.cat] || "", p.nombre, o.etq, o.precio == null ? (p.precio || 0) : o.precio, p.activo === false ? "No" : "Sí"]));
  });
  escribirTabla("Menú", ["Categoría", "Producto", "Opción", "Precio", "Activo"], menu);

  escribirTabla("Empleados", ["Nombre", "Usuario", "Rol", "Estado"], (d.usuarios || []).map((u) => [u.nombre, u.usuario, u.rol, u.estado]));
}

// Ejecuta esta función una vez desde el editor para dar permisos y crear las hojas.
function prepararHoja() {
  SpreadsheetApp.getActiveSpreadsheet().setSpreadsheetTimeZone(ZONA);
  escribirTablas({});
  hoja(HOJA_SISTEMA).hideSheet();
}
