/* =====================================================================
   Caja registradora — La Casa del Buen Café
   Todo se guarda en este computador (almacenamiento del navegador).
   Haz respaldos desde la pestaña "Ajustes".
   ===================================================================== */
(function () {
  "use strict";

  const CLAVE_DB = "buencafe_caja_v1";
  const CLAVE_SESION = "buencafe_sesion";
  const METODOS = ["Efectivo", "Nequi", "Daviplata", "Tarjeta", "Transferencia", "Bancolombia QR"];

  // ---------------------------------------------------------------- utilidades
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plata = (n) => "$" + Math.round(n || 0).toLocaleString("es-CO");
  const numero = (t) => Number(String(t ?? "").replace(/[^\d-]/g, "")) || 0;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = (n) => String(n).padStart(2, "0");
  const diaLocal = (d) => { d = new Date(d); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const hora = (d) => new Date(d).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
  const fechaHora = (d) => new Date(d).toLocaleString("es-CO", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  const iniciales = (n) => String(n).trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

  // SHA-256 en JS puro (funciona aunque el archivo se abra con doble clic)
  function sha256(ascii) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    const maxWord = Math.pow(2, 32); let result = ""; const words = []; const bitLen = ascii.length * 8;
    let hash = [], k = []; let primeCounter = 0; const isComposite = {};
    for (let c = 2; primeCounter < 64; c++) {
      if (!isComposite[c]) {
        for (let i = 0; i < 313; i += c) isComposite[i] = c;
        hash[primeCounter] = (Math.pow(c, .5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(c, 1 / 3) * maxWord) | 0;
      }
    }
    hash = hash.slice(0, 8);
    ascii += "\x80";
    while (ascii.length % 64 - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) words[i >> 2] |= ascii.charCodeAt(i) << ((3 - i) % 4) * 8;
    words[words.length] = ((bitLen / maxWord) | 0); words[words.length] = bitLen;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, j += 16); const oldHash = hash; hash = hash.slice(0, 8);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2]; const a = hash[0], e = hash[4];
        const temp1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + k[i] +
          (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        const temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash); hash[4] = (hash[4] + temp1) | 0;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) for (let j = 3; j + 1; j--) { const b = (hash[i] >> (j * 8)) & 255; result += ((b < 16) ? 0 : "") + b.toString(16); }
    return result;
  }
  const hashClave = (clave, sal) => sha256(unescape(encodeURIComponent(sal + "|" + clave)));

  // ---------------------------------------------------------------- base de datos
  let db;
  function dbNueva() {
    const m = window.MENU_INICIAL;
    let n = 0;
    return {
      version: 1,
      creada: new Date().toISOString(),
      negocio: { nombre: "La Casa del Buen Café", nit: "", direccion: "", telefono: "", mensaje: "¡Gracias por tu visita! Vuelve pronto 🦋" },
      categorias: m.categorias.map((c) => ({ ...c })),
      productos: m.productos.map((p) => ({
        id: "p" + (++n), cat: p.cat, nombre: p.nombre, precio: p.precio ?? 0, activo: true,
        titulo: p.titulo || "Opción",
        opciones: (p.opciones || []).map(([etq, pr]) => ({ etq, precio: pr ?? null }))
      })),
      usuarios: [], ventas: [], cuentas: [], turnos: [], consecutivo: 0
    };
  }
  function cargar() {
    try { db = JSON.parse(localStorage.getItem(CLAVE_DB)); } catch (e) { db = null; }
    if (!db || !db.usuarios) { db = dbNueva(); guardar(); }
  }
  function guardar() {
    try { localStorage.setItem(CLAVE_DB, JSON.stringify(db)); if (window.BaseDatosCaja) BaseDatosCaja.auto.programar(); if (window.CajaNube) CajaNube.programar(); }
    catch (e) { alerta("No se pudo guardar", "El navegador no permitió guardar los datos. Haz un respaldo desde Ajustes."); }
  }

  // ---------------------------------------------------------------- estado
  let yo = null;
  let vista = "vender";
  let catActiva = "todas";
  let pedido = nuevoPedido();
  function nuevoPedido() { return { cuentaId: null, cliente: "", items: [] }; }
  const esAdmin = () => yo && yo.rol === "admin";
  const turnoAbierto = (uidU = yo && yo.id) => db.turnos.find((t) => t.usuarioId === uidU && !t.cierre);

  // ---------------------------------------------------------------- toast / modales
  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("ver");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("ver"), 2200);
  }
  function modal(html, alMontar) {
    const raiz = $("#modal-raiz");
    raiz.innerHTML = `<div class="fondo-modal"><div class="modal">${html}</div></div>`;
    const fondo = raiz.firstElementChild;
    fondo.addEventListener("mousedown", (e) => { if (e.target === fondo) cerrarModal(); });
    if (alMontar) alMontar(fondo.firstElementChild);
    const primero = fondo.querySelector("input:not([type=hidden]), select, textarea");
    if (primero) setTimeout(() => primero.focus(), 30);
    return fondo.firstElementChild;
  }
  function cerrarModal() { $("#modal-raiz").innerHTML = ""; }
  function alerta(titulo, texto) {
    modal(`<h2>${esc(titulo)}</h2><p>${texto}</p><div class="pie"><button class="btn" data-cerrar>Entendido</button></div>`,
      (m) => m.querySelector("[data-cerrar]").onclick = cerrarModal);
  }
  function confirmar(titulo, texto, siTexto, alConfirmar) {
    modal(`<h2>${esc(titulo)}</h2><p>${texto}</p><div class="pie"><button class="btn linea" data-no>Cancelar</button><button class="btn" data-si>${esc(siTexto)}</button></div>`,
      (m) => { m.querySelector("[data-no]").onclick = cerrarModal; m.querySelector("[data-si]").onclick = () => { cerrarModal(); alConfirmar(); }; });
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarModal(); });

  // ================================================================ ACCESO
  function mostrarAcceso(cual) {
    $("#pantalla-acceso").classList.remove("oculto");
    $("#app").classList.add("oculto");
    // sin conexión a la base de datos no se entra (todo vive en la base, no en el navegador)
    if (window.CajaNube && !CajaNube.conSesion()) cual = "nube";
    $("#nube-cargando").classList.toggle("oculto", cual !== "cargando");
    $("#form-nube").classList.toggle("oculto", cual !== "nube");
    if (cual === "nube" || cual === "cargando") {
      $("#form-login").classList.add("oculto"); $("#form-registro").classList.add("oculto");
      $("#acceso-titulo").textContent = cual === "nube" ? "Conectar con la base de datos" : "Caja registradora";
      $("#acceso-sub").textContent = cual === "nube" ? "Una sola vez en cada equipo (PC o celular)" : "Un momento…";
      if (cual === "nube") { $("#nube-correo").value = CajaNube.correo() || $("#nube-correo").value; setTimeout(() => $(CajaNube.correo() ? "#nube-clave" : "#nube-correo").focus(), 30); }
      return;
    }
    const primero = db.usuarios.length === 0;
    if (primero) cual = "registro";
    $("#form-login").classList.toggle("oculto", cual !== "login");
    $("#form-registro").classList.toggle("oculto", cual !== "registro");
    $("#aviso-primer-admin").classList.toggle("oculto", !primero);
    $("#aviso-pendiente").classList.toggle("oculto", primero);
    $("#acceso-titulo").textContent = cual === "login" ? "Caja registradora" : (primero ? "¡Bienvenido! Configuremos tu caja" : "Registro de empleado");
    $("#acceso-sub").textContent = cual === "login" ? "Ingresa con tu usuario para empezar a vender" : "Crea tu cuenta para registrar tus ventas";
    $$(".error").forEach((e) => e.classList.add("oculto"));
    const f = cual === "login" ? $("#login-usuario") : $("#reg-nombre");
    setTimeout(() => f.focus(), 30);
  }
  $$("[data-ir]").forEach((b) => b.addEventListener("click", () => mostrarAcceso(b.dataset.ir)));

  function errorEn(id, msg) { const e = $(id); e.textContent = msg; e.classList.remove("oculto"); }

  // ---- formulario de conexión con la base de datos
  async function accionNube(crear) {
    const correo = $("#nube-correo").value.trim(), clave = $("#nube-clave").value;
    $("#nube-error").classList.add("oculto");
    if (!/^\S+@\S+\.\S+$/.test(correo)) return errorEn("#nube-error", "Escribe el correo de la cuenta de la caja.");
    if (clave.length < 6) return errorEn("#nube-error", "La contraseña debe tener mínimo 6 caracteres.");
    const b = $("#nube-entrar"); b.disabled = true; b.textContent = crear ? "Creando cuenta…" : "Conectando…";
    try {
      if (crear) {
        const r = await CajaNube.crearCuenta({ correo, clave });
        if (r.confirmar) { alerta("Revisa tu correo 📧", `Supabase envió un correo a <b>${esc(correo)}</b> para confirmar la cuenta. Ábrelo, confirma y luego vuelve aquí y pulsa <b>Conectar</b>.`); return; }
      } else await CajaNube.conectar({ correo, clave });
      $("#nube-clave").value = "";
      toast("☁️ Conectado con la base de datos");
      entrarTrasConectar();
    } catch (er) { errorEn("#nube-error", er.message || String(er)); }
    finally { b.disabled = false; b.textContent = "Conectar ☁️"; }
  }
  $("#form-nube").addEventListener("submit", (e) => { e.preventDefault(); accionNube(false); });
  $("#nube-crear").addEventListener("click", () => {
    if (!$("#nube-correo").value.trim() || $("#nube-clave").value.length < 6) return errorEn("#nube-error", "Escribe el correo y una contraseña (mínimo 6 caracteres) para la nueva cuenta de la caja y vuelve a pulsar Crear.");
    confirmar("Crear la cuenta de la caja", `Se creará la cuenta <b>${esc($("#nube-correo").value.trim())}</b>. Es la que usarán todos los equipos de la cafetería para conectarse; guarda bien la contraseña.`, "Crear cuenta", () => accionNube(true));
  });
  function entrarTrasConectar() {
    let id = null; try { id = sessionStorage.getItem(CLAVE_SESION); } catch (e) { }
    const u = id && db.usuarios.find((x) => x.id === id && x.estado === "activo");
    if (u) iniciarSesion(u); else mostrarAcceso("login");
  }

  $("#form-login").addEventListener("submit", (e) => {
    e.preventDefault();
    const usuario = $("#login-usuario").value.trim().toLowerCase();
    const clave = $("#login-clave").value;
    const u = db.usuarios.find((x) => x.usuario === usuario);
    if (!u || u.hash !== hashClave(clave, u.sal)) return errorEn("#login-error", "Usuario o contraseña incorrectos.");
    if (u.estado === "pendiente") return errorEn("#login-error", "Tu cuenta aún no ha sido aprobada por el administrador.");
    if (u.estado === "inactivo") return errorEn("#login-error", "Esta cuenta está desactivada. Habla con el administrador.");
    $("#login-clave").value = "";
    iniciarSesion(u);
  });

  $("#form-registro").addEventListener("submit", (e) => {
    e.preventDefault();
    const nombre = $("#reg-nombre").value.trim();
    const usuario = $("#reg-usuario").value.trim().toLowerCase();
    const c1 = $("#reg-clave").value, c2 = $("#reg-clave2").value;
    if (nombre.length < 2) return errorEn("#reg-error", "Escribe tu nombre.");
    if (!/^[a-z0-9._-]{3,}$/.test(usuario)) return errorEn("#reg-error", "El usuario debe tener mínimo 3 letras o números, sin espacios.");
    if (db.usuarios.some((u) => u.usuario === usuario)) return errorEn("#reg-error", "Ese usuario ya existe, elige otro.");
    if (c1.length < 4) return errorEn("#reg-error", "La contraseña debe tener mínimo 4 caracteres.");
    if (c1 !== c2) return errorEn("#reg-error", "Las contraseñas no coinciden.");
    const primero = db.usuarios.length === 0;
    const u = crearUsuario(nombre, usuario, c1, primero ? "admin" : "empleado", primero ? "activo" : "pendiente");
    $("#form-registro").reset();
    if (primero) { toast("¡Cuenta de administrador creada!"); iniciarSesion(u); }
    else {
      mostrarAcceso("login");
      alerta("Cuenta creada 🦋", `Listo, <b>${esc(nombre)}</b>. Pídele al administrador que apruebe tu cuenta en la pestaña <b>Empleados</b> y luego podrás entrar con el usuario <b>${esc(usuario)}</b>.`);
    }
  });

  function crearUsuario(nombre, usuario, clave, rol, estado) {
    const sal = uid();
    const u = { id: uid(), nombre, usuario, sal, hash: hashClave(clave, sal), rol, estado, creado: new Date().toISOString() };
    db.usuarios.push(u); guardar(); return u;
  }

  function iniciarSesion(u) {
    yo = u;
    try { sessionStorage.setItem(CLAVE_SESION, u.id); } catch (e) { /* sin sesión persistente */ }
    $("#pantalla-acceso").classList.add("oculto");
    $("#app").classList.remove("oculto");
    $("#yo-nombre").textContent = u.nombre;
    $("#yo-rol").textContent = u.rol === "admin" ? "Administrador" : "Empleado";
    $("#yo-avatar").textContent = iniciales(u.nombre);
    pedido = nuevoPedido(); catActiva = "todas";
    pintarPestanas(); irA("vender"); pintarAvisoAuto();
    if (!turnoAbierto()) setTimeout(() => modalAbrirTurno(), 250);
    else toast("¡Hola de nuevo, " + u.nombre.split(" ")[0] + "!");
  }
  $("#btn-salir").addEventListener("click", () => {
    const salir = () => { yo = null; try { sessionStorage.removeItem(CLAVE_SESION); } catch (e) { } mostrarAcceso("login"); pintarAvisoAuto(); };
    if (pedido.items.length) confirmar("¿Salir?", "Tienes un pedido sin cobrar. Si sales se perderá (puedes usar <b>Guardar cuenta</b> antes).", "Salir de todos modos", salir);
    else salir();
  });

  // ================================================================ NAVEGACIÓN
  function pestanasVisibles() {
    const p = [["vender", "🛒 Vender"], ["ventas", "🧾 Ventas"], ["turno", "💰 Mi turno"]];
    if (esAdmin()) p.push(["reportes", "📊 Reportes"], ["menu", "☕ Menú"], ["empleados", "👥 Empleados"], ["ajustes", "⚙️ Ajustes"]);
    return p;
  }
  function pintarPestanas() {
    const pendientes = db.usuarios.filter((u) => u.estado === "pendiente").length;
    $("#pestanas").innerHTML = pestanasVisibles().map(([id, t]) =>
      `<button data-vista="${id}" class="${id === vista ? "activa" : ""}">${t}${id === "empleados" && pendientes ? ` <span class="etiqueta">${pendientes}</span>` : ""}</button>`).join("");
    $$("#pestanas button").forEach((b) => b.onclick = () => irA(b.dataset.vista));
  }
  function irA(v) {
    vista = v;
    $$(".vista").forEach((s) => s.classList.toggle("activa", s.id === "vista-" + v));
    pintarPestanas();
    ({ vender: pintarVender, ventas: pintarVentas, turno: pintarTurno, reportes: pintarReportes, menu: pintarMenu, empleados: pintarEmpleados, ajustes: pintarAjustes })[v]();
  }

  // ================================================================ VENDER
  function icono(catId) { const c = db.categorias.find((x) => x.id === catId); return c ? c.icono : "☕"; }
  function precioDesde(p) {
    const con = p.opciones.filter((o) => o.precio != null).map((o) => o.precio);
    if (con.length) { const min = Math.min(...con), max = Math.max(...con); return min === max ? plata(min) : `<small>desde</small> ${plata(min)}`; }
    return p.precio ? plata(p.precio) : "<small>precio a convenir</small>";
  }
  function pintarVender() {
    $("#categorias").innerHTML = [`<button data-cat="todas" class="${catActiva === "todas" ? "activa" : ""}">⭐ Todo</button>`]
      .concat(db.categorias.map((c) => `<button data-cat="${c.id}" class="${catActiva === c.id ? "activa" : ""}">${c.icono} ${esc(c.nombre)}</button>`)).join("");
    $$("#categorias button").forEach((b) => b.onclick = () => { catActiva = b.dataset.cat; pintarVender(); });
    pintarProductos(); pintarTicket(); pintarEstadoTurno();
  }
  function pintarEstadoTurno() {
    const t = turnoAbierto();
    $("#estado-turno").innerHTML = t ? `<span class="etiqueta verde">● Turno abierto desde ${hora(t.apertura)}</span>`
      : `<button class="btn peq" id="btn-abrir-turno-rapido">Abrir turno</button>`;
    const b = $("#btn-abrir-turno-rapido"); if (b) b.onclick = () => modalAbrirTurno();
  }
  function pintarProductos() {
    const q = $("#buscar").value.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const lista = db.productos.filter((p) => p.activo &&
      (q ? (p.nombre + " " + p.opciones.map((o) => o.etq).join(" ")).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q)
        : (catActiva === "todas" || p.cat === catActiva)));
    $("#productos").innerHTML = lista.length ? lista.map((p) =>
      `<button class="producto" data-id="${p.id}"><span class="ico">${icono(p.cat)}</span><span class="nom">${esc(p.nombre)}</span><span class="pre">${precioDesde(p)}</span></button>`).join("")
      : `<div class="vacio" style="grid-column:1/-1"><div class="grande">🔎</div>No hay productos con ese nombre.</div>`;
    $$("#productos .producto").forEach((b) => b.onclick = () => {
      b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
      elegirProducto(db.productos.find((p) => p.id === b.dataset.id));
    });
  }
  $("#buscar").addEventListener("input", pintarProductos);

  function elegirProducto(p) {
    if (p.opciones.length) {
      modal(`<h2>${esc(p.nombre)}</h2><p style="margin-top:-.3em">${esc(p.titulo || "Elige una opción")}:</p>
        <div class="opciones">${p.opciones.map((o, i) => {
          const pr = o.precio != null ? o.precio : p.precio;
          return `<button data-i="${i}">${esc(o.etq)}<small>${pr ? plata(pr) : "precio a convenir"}</small></button>`;
        }).join("")}</div>
        <div class="pie"><button class="btn linea" data-no>Cancelar</button></div>`, (m) => {
        m.querySelector("[data-no]").onclick = cerrarModal;
        $$("[data-i]", m).forEach((b) => b.onclick = () => {
          const o = p.opciones[+b.dataset.i];
          const pr = o.precio != null ? o.precio : p.precio;
          cerrarModal();
          if (!pr) pedirPrecio(p.nombre + " · " + o.etq, (v) => agregar(p.id, p.nombre, o.etq, v));
          else agregar(p.id, p.nombre, o.etq, pr);
        });
      });
    } else if (!p.precio) pedirPrecio(p.nombre, (v) => agregar(p.id, p.nombre, "", v));
    else agregar(p.id, p.nombre, "", p.precio);
  }
  function pedirPrecio(nombre, cb, conNombre) {
    modal(`<h2>${conNombre ? "Producto libre" : esc(nombre)}</h2>
      <form id="f-precio">${conNombre ? `<label>Descripción</label><input id="pp-nombre" required placeholder="ej: Torta de cumpleaños">` : `<p>Este producto no tiene precio fijo. Escribe el valor:</p>`}
      <label>Precio</label><input id="pp-valor" inputmode="numeric" required placeholder="$0">
      <div class="pie"><button type="button" class="btn linea" data-no>Cancelar</button><button class="btn">Agregar</button></div></form>`, (m) => {
      m.querySelector("[data-no]").onclick = cerrarModal;
      formatoPlata($("#pp-valor", m));
      $("#f-precio", m).onsubmit = (e) => {
        e.preventDefault();
        const v = numero($("#pp-valor", m).value); if (v <= 0) return;
        const n = conNombre ? $("#pp-nombre", m).value.trim() : nombre;
        cerrarModal(); cb(v, n);
      };
    });
  }
  $("#btn-libre").addEventListener("click", () => pedirPrecio("", (v, n) => agregar("libre", n, "", v), true));

  function formatoPlata(inp) {
    inp.addEventListener("input", () => { const n = numero(inp.value); inp.value = n ? plata(n) : ""; });
  }

  function agregar(pid, nombre, opcion, precio) {
    const ex = pedido.items.find((i) => i.pid === pid && i.nombre === nombre && i.opcion === opcion && i.precio === precio);
    if (ex) ex.cant++; else pedido.items.push({ pid, nombre, opcion, precio, cant: 1 });
    pintarTicket(); toast("➕ " + nombre + (opcion ? " · " + opcion : ""));
  }
  const totalItems = (items) => items.reduce((s, i) => s + i.precio * i.cant, 0);

  function pintarTicket() {
    // cuentas abiertas
    $("#cuentas-abiertas").innerHTML = db.cuentas.length
      ? db.cuentas.map((c) => `<button class="chip-cuenta" data-c="${c.id}" title="Abierta por ${esc(c.usuarioNombre)}">🪑 ${esc(c.cliente || "Sin nombre")} · ${plata(totalItems(c.items))}</button>`).join("")
      : "";
    $("#cuentas-movil").innerHTML = $("#cuentas-abiertas").innerHTML;
    $$("#cuentas-abiertas [data-c], #cuentas-movil [data-c]").forEach((b) => b.onclick = () => abrirCuenta(b.dataset.c));

    $("#ticket-titulo").textContent = pedido.cuentaId ? "Cuenta abierta" : "Pedido nuevo";
    $("#ticket-cliente").value = pedido.cliente;
    const n = pedido.items.reduce((s, i) => s + i.cant, 0);
    $("#ticket-items").textContent = n + (n === 1 ? " item" : " items");
    $("#lineas").innerHTML = pedido.items.length ? pedido.items.map((i, k) => `
      <div class="linea">
        <div><div class="n">${esc(i.nombre)}</div>${i.opcion ? `<div class="o">${esc(i.opcion)}</div>` : ""}<div class="o">${plata(i.precio)} c/u</div></div>
        <div class="st">${plata(i.precio * i.cant)}</div>
        <div class="ctr"><button data-menos="${k}">−</button><span class="q">${i.cant}</span><button data-mas="${k}">+</button><button class="borrar" data-quitar="${k}" title="Quitar">🗑️</button></div>
      </div>`).join("")
      : `<div class="vacio"><div class="grande">☕</div>Toca un producto para agregarlo al pedido</div>`;
    $$("[data-mas]").forEach((b) => b.onclick = () => { pedido.items[+b.dataset.mas].cant++; pintarTicket(); });
    $$("[data-menos]").forEach((b) => b.onclick = () => { const it = pedido.items[+b.dataset.menos]; it.cant--; if (it.cant <= 0) pedido.items.splice(+b.dataset.menos, 1); pintarTicket(); });
    $$("[data-quitar]").forEach((b) => b.onclick = () => { pedido.items.splice(+b.dataset.quitar, 1); pintarTicket(); });
    $("#ticket-total").textContent = plata(totalItems(pedido.items));
    $("#btn-cobrar").disabled = !pedido.items.length;
    $("#btn-guardar-cuenta").disabled = !pedido.items.length;
    $("#btn-cobrar").textContent = pedido.items.length ? "Cobrar " + plata(totalItems(pedido.items)) : "Cobrar";
    // barra flotante en celular
    $("#barra-pedido").classList.toggle("vacia", !pedido.items.length);
    $("#barra-pedido-n").textContent = "🛒 Ver pedido (" + n + ")";
    $("#barra-pedido-t").textContent = plata(totalItems(pedido.items));
    if (!pedido.items.length && !pedido.cuentaId) verTicket(false);
  }
  function verTicket(si) { $("#vista-vender").classList.toggle("ticket-abierto", si); }
  $("#barra-pedido").addEventListener("click", () => verTicket(true));
  $("#btn-cerrar-ticket").addEventListener("click", () => verTicket(false));
  $("#ticket-cliente").addEventListener("input", (e) => { pedido.cliente = e.target.value; });

  function abrirCuenta(id) {
    const c = db.cuentas.find((x) => x.id === id); if (!c) return;
    const cargarla = () => { pedido = { cuentaId: c.id, cliente: c.cliente, items: JSON.parse(JSON.stringify(c.items)) }; pintarTicket(); verTicket(true); toast("Cuenta de " + (c.cliente || "cliente") + " cargada"); };
    if (pedido.items.length && pedido.cuentaId !== id)
      confirmar("Cambiar de cuenta", "El pedido actual no está guardado. ¿Quieres reemplazarlo?", "Sí, cambiar", cargarla);
    else cargarla();
  }
  $("#btn-guardar-cuenta").addEventListener("click", () => {
    if (!pedido.items.length) return;
    const guardarla = () => {
      let c = pedido.cuentaId && db.cuentas.find((x) => x.id === pedido.cuentaId);
      if (!c) { c = { id: uid(), creada: new Date().toISOString(), usuarioId: yo.id, usuarioNombre: yo.nombre }; db.cuentas.push(c); }
      c.cliente = pedido.cliente.trim(); c.items = JSON.parse(JSON.stringify(pedido.items)); c.actualizada = new Date().toISOString();
      guardar(); pedido = nuevoPedido(); pintarTicket(); toast("💾 Cuenta guardada");
    };
    if (!pedido.cliente.trim()) {
      modal(`<h2>Guardar cuenta</h2><form id="f-c"><label>Mesa o nombre del cliente</label><input id="c-nom" required placeholder="ej: Mesa 3 · Juan">
        <div class="pie"><button type="button" class="btn linea" data-no>Cancelar</button><button class="btn">Guardar</button></div></form>`, (m) => {
        m.querySelector("[data-no]").onclick = cerrarModal;
        $("#f-c", m).onsubmit = (e) => { e.preventDefault(); pedido.cliente = $("#c-nom", m).value; cerrarModal(); guardarla(); };
      });
    } else guardarla();
  });
  $("#btn-vaciar").addEventListener("click", () => {
    if (!pedido.items.length && !pedido.cuentaId) return;
    if (pedido.cuentaId) {
      confirmar("¿Qué hacemos con esta cuenta?", "Puedes cerrarla sin guardar cambios o <b>eliminarla</b> por completo.", "Eliminar cuenta", () => {
        db.cuentas = db.cuentas.filter((c) => c.id !== pedido.cuentaId); guardar(); pedido = nuevoPedido(); pintarTicket(); toast("Cuenta eliminada");
      });
    } else { pedido = nuevoPedido(); pintarTicket(); }
  });

  // ---------------------------------------------------------------- COBRAR
  $("#btn-cobrar").addEventListener("click", () => {
    if (!pedido.items.length) return;
    if (!turnoAbierto()) return modalAbrirTurno(() => modalCobrar());
    modalCobrar();
  });
  function modalCobrar() {
    const total = totalItems(pedido.items);
    let metodo = "Efectivo";
    modal(`<h2>Cobrar</h2>
      <div class="total-cobro">${plata(total)}</div>
      <label>Método de pago</label>
      <div class="metodos">${METODOS.map((x) => `<button type="button" data-m="${x}" class="${x === metodo ? "sel" : ""}">${x}</button>`).join("")}</div>
      <div id="zona-efectivo">
        <label>Efectivo recibido</label>
        <input id="recibido" inputmode="numeric" placeholder="${plata(total)}">
        <div class="billetes">${[["Exacto", total], ["$10.000", 10000], ["$20.000", 20000], ["$50.000", 50000], ["$100.000", 100000]]
          .filter(([, v]) => v >= total || v === total).map(([t, v]) => `<button type="button" data-b="${v}">${t}</button>`).join("")}</div>
        <div class="cambio" id="cambio"></div>
      </div>
      <label>Nota (opcional)</label><input id="nota-venta" placeholder="ej: para llevar">
      <div class="pie"><button class="btn linea" data-no>Cancelar</button><button class="btn verde" data-ok>✔ Confirmar venta</button></div>`, (m) => {
      const rec = $("#recibido", m);
      formatoPlata(rec);
      const calc = () => {
        const r = numero(rec.value);
        const el = $("#cambio", m);
        if (!rec.value) { el.textContent = ""; el.classList.remove("falta"); return; }
        el.classList.toggle("falta", r < total);
        el.textContent = r < total ? "Faltan " + plata(total - r) : "Cambio: " + plata(r - total);
      };
      rec.addEventListener("input", calc);
      $$("[data-b]", m).forEach((b) => b.onclick = () => { rec.value = plata(+b.dataset.b); calc(); });
      $$("[data-m]", m).forEach((b) => b.onclick = () => {
        metodo = b.dataset.m; $$("[data-m]", m).forEach((x) => x.classList.toggle("sel", x === b));
        $("#zona-efectivo", m).classList.toggle("oculto", metodo !== "Efectivo");
      });
      m.querySelector("[data-no]").onclick = cerrarModal;
      m.querySelector("[data-ok]").onclick = () => {
        const recibido = metodo === "Efectivo" ? (numero(rec.value) || total) : total;
        if (recibido < total) { toast("El efectivo recibido no alcanza"); rec.focus(); return; }
        registrarVenta(metodo, recibido, $("#nota-venta", m).value.trim());
      };
    });
  }
  function registrarVenta(metodo, recibido, nota) {
    const total = totalItems(pedido.items);
    const t = turnoAbierto();
    const v = {
      id: uid(), numero: ++db.consecutivo, fecha: new Date().toISOString(),
      usuarioId: yo.id, usuarioNombre: yo.nombre, turnoId: t ? t.id : null,
      cliente: pedido.cliente.trim(), items: JSON.parse(JSON.stringify(pedido.items)),
      total, metodo, recibido, cambio: recibido - total, nota, estado: "ok"
    };
    db.ventas.push(v);
    if (pedido.cuentaId) db.cuentas = db.cuentas.filter((c) => c.id !== pedido.cuentaId);
    guardar();
    pedido = nuevoPedido(); pintarTicket();
    modal(`<div style="text-align:center"><div style="font-size:3rem">🦋</div><h2>¡Venta registrada!</h2>
      <p>Factura <b>#${v.numero}</b> · ${esc(metodo)} · <b>${plata(total)}</b></p>
      ${metodo === "Efectivo" && v.cambio > 0 ? `<div class="cambio">Entregar cambio: ${plata(v.cambio)}</div>` : ""}</div>
      <div class="pie" style="justify-content:center"><button class="btn suave" data-imp>🖨️ Imprimir recibo</button><button class="btn verde" data-ok>Nueva venta</button></div>`, (m) => {
      m.querySelector("[data-ok]").onclick = cerrarModal;
      m.querySelector("[data-imp]").onclick = () => imprimirRecibo(v);
      setTimeout(() => m.querySelector("[data-ok]").focus(), 40);
    });
  }
  // Papel térmico: 80 mm (área imprimible ~72 mm) o 58 mm (~48 mm)
  const PAPELES = { "80": { ancho: "72mm", letra: "11.5px" }, "58": { ancho: "48mm", letra: "9.5px" } };
  function estiloPapel() {
    const papel = PAPELES[db.negocio.papel] ? db.negocio.papel : "80";
    const cfg = PAPELES[papel];
    const r = $("#recibo");
    r.style.setProperty("--ancho-recibo", cfg.ancho);
    r.style.setProperty("--letra-recibo", cfg.letra);
    // medir el alto real del recibo para que la hoja tenga exactamente el largo necesario
    r.classList.add("midiendo");
    const altoMm = Math.ceil(r.offsetHeight * 25.4 / 96) + 12;
    r.classList.toggle("midiendo", false);
    let st = $("#estilo-papel");
    if (!st) { st = document.createElement("style"); st.id = "estilo-papel"; document.head.appendChild(st); }
    st.textContent = `@page { size: ${papel}mm ${Math.max(altoMm, 60)}mm; margin: 0; }`;
  }
  function imprimirRecibo(v) {
    const n = db.negocio;
    $("#recibo").innerHTML = `
      <img src="img/logo.png" alt="">
      <div class="c"><b>${esc(n.nombre)}</b>${n.nit ? "<br>NIT " + esc(n.nit) : ""}${n.direccion ? "<br>" + esc(n.direccion) : ""}${n.telefono ? "<br>Tel. " + esc(n.telefono) : ""}</div>
      <hr>
      <p>Recibo #${v.numero}<br>${new Date(v.fecha).toLocaleString("es-CO")}<br>Atendió: ${esc(v.usuarioNombre)}${v.cliente ? "<br>Cliente: " + esc(v.cliente) : ""}</p>
      <hr>
      <table>${v.items.map((i) => `<tr><td>${i.cant} ${esc(i.nombre)}${i.opcion ? " (" + esc(i.opcion) + ")" : ""}</td><td class="num">${plata(i.precio * i.cant)}</td></tr>`).join("")}</table>
      <hr>
      <table><tr class="total"><td>TOTAL</td><td class="num">${plata(v.total)}</td></tr>
      <tr><td>${esc(v.metodo)}</td><td class="num">${plata(v.recibido)}</td></tr>
      ${v.cambio > 0 ? `<tr><td>Cambio</td><td class="num">${plata(v.cambio)}</td></tr>` : ""}</table>
      ${v.estado === "anulada" ? "<p class='c'><b>*** ANULADA ***</b></p>" : ""}
      <hr>
      <p class="c">${esc(n.mensaje)}</p>`;
    const img = $("#recibo img");
    const imprimir = () => { estiloPapel(); setTimeout(() => window.print(), 50); };
    if (img.complete) imprimir(); else { img.onload = imprimir; img.onerror = imprimir; }
  }

  // ================================================================ TURNOS
  function modalAbrirTurno(despues) {
    modal(`<h2>Abrir turno 💰</h2>
      <p>Hola <b>${esc(yo.nombre.split(" ")[0])}</b>. Cuenta el efectivo con el que empiezas en la caja (la base) para poder cuadrar al final.</p>
      <form id="f-turno"><label>Base en efectivo</label><input id="t-base" inputmode="numeric" placeholder="$0">
      <div class="pie"><button type="button" class="btn linea" data-no>Ahora no</button><button class="btn verde">Abrir turno</button></div></form>`, (m) => {
      formatoPlata($("#t-base", m));
      m.querySelector("[data-no]").onclick = cerrarModal;
      $("#f-turno", m).onsubmit = (e) => {
        e.preventDefault();
        db.turnos.push({ id: uid(), usuarioId: yo.id, usuarioNombre: yo.nombre, apertura: new Date().toISOString(), base: numero($("#t-base", m).value) });
        guardar(); cerrarModal(); toast("Turno abierto. ¡Buenas ventas! ☕");
        if (vista === "vender") pintarEstadoTurno(); else irA(vista);
        if (despues) despues();
      };
    });
  }
  function resumenTurno(t) {
    const ventas = db.ventas.filter((v) => v.turnoId === t.id && v.estado === "ok");
    const porMetodo = {};
    ventas.forEach((v) => { porMetodo[v.metodo] = (porMetodo[v.metodo] || 0) + v.total; });
    const total = ventas.reduce((s, v) => s + v.total, 0);
    const efectivo = porMetodo["Efectivo"] || 0;
    return { ventas, porMetodo, total, efectivo, esperado: t.base + efectivo };
  }
  function pintarTurno() {
    const t = turnoAbierto();
    let html = `<div class="titulo-vista"><h2>💰 Mi turno</h2></div>`;
    if (!t) {
      html += `<div class="panel" style="text-align:center;padding:40px"><div style="font-size:3rem">🌙</div><p>No tienes un turno abierto.</p><button class="btn verde" id="btn-abrir-t">Abrir turno</button></div>`;
    } else {
      const r = resumenTurno(t);
      html += `<div class="tarjetas-kpi">
          <div class="kpi"><div class="t">Abierto desde</div><div class="v">${hora(t.apertura)}</div></div>
          <div class="kpi"><div class="t">Vendido en el turno</div><div class="v">${plata(r.total)}</div></div>
          <div class="kpi"><div class="t">Efectivo esperado en caja</div><div class="v">${plata(r.esperado)}</div></div>
          <div class="kpi"><div class="t">Ventas</div><div class="v">${r.ventas.length}</div></div>
        </div>
        <div class="dos-col" style="margin-top:18px">
          <div class="panel"><h3>Por método de pago</h3><table>
            <tr><td>Base inicial</td><td class="num">${plata(t.base)}</td></tr>
            ${METODOS.map((m) => `<tr><td>${m}</td><td class="num">${plata(r.porMetodo[m] || 0)}</td></tr>`).join("")}
            <tr><th>Total vendido</th><th class="num">${plata(r.total)}</th></tr></table></div>
          <div class="panel"><h3>Cerrar turno</h3>
            <p>Cuenta el efectivo que hay en la caja al terminar.</p>
            <label>Efectivo contado</label><input id="t-contado" inputmode="numeric" placeholder="$0">
            <div class="cambio" id="t-dif"></div>
            <label>Observaciones</label><textarea id="t-obs" rows="2" placeholder="Opcional"></textarea>
            <button class="btn grande" id="btn-cerrar-t" style="margin-top:12px">Cerrar turno</button></div>
        </div>`;
    }
    // historial de turnos
    const lista = db.turnos.filter((x) => x.cierre && (esAdmin() || x.usuarioId === yo.id)).slice(-30).reverse();
    html += `<div class="panel" style="margin-top:18px"><h3>Turnos cerrados ${esAdmin() ? "(todos)" : ""}</h3><div class="scroll-x"><table>
      <tr><th>Empleado</th><th>Apertura</th><th>Cierre</th><th class="num">Vendido</th><th class="num">Esperado</th><th class="num">Contado</th><th class="num">Diferencia</th></tr>
      ${lista.map((x) => `<tr><td>${esc(x.usuarioNombre)}</td><td>${fechaHora(x.apertura)}</td><td>${fechaHora(x.cierre)}</td><td class="num">${plata(x.vendido)}</td><td class="num">${plata(x.esperado)}</td><td class="num">${plata(x.contado)}</td>
        <td class="num"><span class="etiqueta ${x.diferencia === 0 ? "verde" : ""}">${x.diferencia > 0 ? "+" : ""}${plata(x.diferencia)}</span></td></tr>`).join("") || `<tr><td colspan="7" class="vacio">Aún no hay turnos cerrados.</td></tr>`}
      </table></div></div>`;
    $("#vista-turno").innerHTML = html;
    const ba = $("#btn-abrir-t"); if (ba) ba.onclick = () => modalAbrirTurno();
    if (t) {
      const r = resumenTurno(t);
      const inp = $("#t-contado"); formatoPlata(inp);
      inp.addEventListener("input", () => {
        const d = numero(inp.value) - r.esperado; const el = $("#t-dif");
        el.classList.toggle("falta", d < 0);
        el.textContent = !inp.value ? "" : d === 0 ? "✔ La caja cuadra perfecto" : d > 0 ? "Sobran " + plata(d) : "Faltan " + plata(-d);
      });
      $("#btn-cerrar-t").onclick = () => {
        if (!inp.value) { toast("Escribe el efectivo contado"); inp.focus(); return; }
        const contado = numero(inp.value);
        confirmar("¿Cerrar turno?", `Efectivo esperado: <b>${plata(r.esperado)}</b><br>Efectivo contado: <b>${plata(contado)}</b>`, "Cerrar turno", () => {
          Object.assign(t, { cierre: new Date().toISOString(), contado, vendido: r.total, esperado: r.esperado, diferencia: contado - r.esperado, obs: $("#t-obs").value.trim(), porMetodo: r.porMetodo });
          guardar(); pintarTurno(); toast("Turno cerrado. ¡Gracias por tu trabajo! 🦋");
          if (esAdmin()) setTimeout(() => confirmar("Respaldo", "¿Quieres descargar una copia de seguridad de los datos ahora?", "Descargar respaldo", exportarJSON), 400);
        });
      };
    }
  }

  // ================================================================ VENTAS (historial)
  let filtroVentas = { dia: diaLocal(new Date()), emp: "" };
  function pintarVentas() {
    const lista = db.ventas.filter((v) => diaLocal(v.fecha) === filtroVentas.dia &&
      (esAdmin() ? (!filtroVentas.emp || v.usuarioId === filtroVentas.emp) : v.usuarioId === yo.id)).slice().reverse();
    const ok = lista.filter((v) => v.estado === "ok");
    $("#vista-ventas").innerHTML = `
      <div class="titulo-vista"><h2>🧾 ${esAdmin() ? "Ventas del día" : "Mis ventas"}</h2>
        <div class="filtros">
          <div><label>Día</label><input type="date" id="fv-dia" value="${filtroVentas.dia}"></div>
          ${esAdmin() ? `<div><label>Empleado</label><select id="fv-emp"><option value="">Todos</option>${db.usuarios.map((u) => `<option value="${u.id}" ${u.id === filtroVentas.emp ? "selected" : ""}>${esc(u.nombre)}</option>`).join("")}</select></div>` : ""}
        </div></div>
      <div class="tarjetas-kpi" style="margin-bottom:18px">
        <div class="kpi"><div class="t">Total vendido</div><div class="v">${plata(ok.reduce((s, v) => s + v.total, 0))}</div></div>
        <div class="kpi"><div class="t">Número de ventas</div><div class="v">${ok.length}</div></div>
        <div class="kpi"><div class="t">Ticket promedio</div><div class="v">${plata(ok.length ? ok.reduce((s, v) => s + v.total, 0) / ok.length : 0)}</div></div>
      </div>
      <div class="panel scroll-x"><table>
        <tr><th>#</th><th>Hora</th>${esAdmin() ? "<th>Empleado</th>" : ""}<th>Cliente</th><th>Productos</th><th>Pago</th><th class="num">Total</th><th></th></tr>
        ${lista.map((v) => `<tr class="${v.estado === "anulada" ? "anulada" : ""}"><td>${v.numero}</td><td>${hora(v.fecha)}</td>${esAdmin() ? `<td>${esc(v.usuarioNombre)}</td>` : ""}
          <td>${esc(v.cliente || "—")}</td><td>${v.items.map((i) => `${i.cant}× ${esc(i.nombre)}${i.opcion ? " (" + esc(i.opcion) + ")" : ""}`).join("<br>")}${v.nota ? `<br><i>${esc(v.nota)}</i>` : ""}${v.estado === "anulada" ? `<br><span class="etiqueta">Anulada: ${esc(v.motivo || "")}</span>` : ""}</td>
          <td>${esc(v.metodo)}</td><td class="num"><b>${plata(v.total)}</b></td>
          <td style="white-space:nowrap"><button class="btn suave peq" data-imp="${v.id}">🖨️</button>${esAdmin() && v.estado === "ok" ? ` <button class="btn linea peq" data-anular="${v.id}">Anular</button>` : ""}</td></tr>`).join("")
          || `<tr><td colspan="8" class="vacio">No hay ventas este día.</td></tr>`}
      </table></div>`;
    $("#fv-dia").onchange = (e) => { filtroVentas.dia = e.target.value || diaLocal(new Date()); pintarVentas(); };
    const fe = $("#fv-emp"); if (fe) fe.onchange = (e) => { filtroVentas.emp = e.target.value; pintarVentas(); };
    $$("[data-imp]").forEach((b) => b.onclick = () => imprimirRecibo(db.ventas.find((v) => v.id === b.dataset.imp)));
    $$("[data-anular]").forEach((b) => b.onclick = () => {
      const v = db.ventas.find((x) => x.id === b.dataset.anular);
      modal(`<h2>Anular venta #${v.numero}</h2><p>Total ${plata(v.total)} · ${esc(v.usuarioNombre)}</p>
        <form id="f-an"><label>Motivo</label><input id="an-mot" required placeholder="ej: el cliente devolvió el producto">
        <div class="pie"><button type="button" class="btn linea" data-no>Cancelar</button><button class="btn">Anular venta</button></div></form>`, (m) => {
        m.querySelector("[data-no]").onclick = cerrarModal;
        $("#f-an", m).onsubmit = (e) => { e.preventDefault(); v.estado = "anulada"; v.motivo = $("#an-mot", m).value.trim(); v.anuladaPor = yo.nombre; guardar(); cerrarModal(); pintarVentas(); toast("Venta anulada"); };
      });
    });
  }

  // ================================================================ REPORTES (admin)
  let filtroRep = { desde: diaLocal(new Date(Date.now() - 6 * 864e5)), hasta: diaLocal(new Date()), emp: "" };
  function ventasFiltradas() {
    return db.ventas.filter((v) => v.estado === "ok" && diaLocal(v.fecha) >= filtroRep.desde && diaLocal(v.fecha) <= filtroRep.hasta && (!filtroRep.emp || v.usuarioId === filtroRep.emp));
  }
  function barras(filas, tit1, tit2) {
    const max = Math.max(1, ...filas.map((f) => f[1]));
    return `<table><tr><th>${tit1}</th><th></th><th class="num">${tit2}</th></tr>${filas.map(([n, v, extra]) =>
      `<tr><td>${esc(n)}${extra ? ` <span class="etiqueta gris">${extra}</span>` : ""}</td><td style="width:40%"><div class="barra-h"><span style="width:${(v / max) * 100}%"></span></div></td><td class="num">${plata(v)}</td></tr>`).join("")
      || `<tr><td colspan="3" class="vacio">Sin datos en este período.</td></tr>`}</table>`;
  }
  function pintarReportes() {
    const vs = ventasFiltradas();
    const total = vs.reduce((s, v) => s + v.total, 0);
    const unidades = vs.reduce((s, v) => s + v.items.reduce((a, i) => a + i.cant, 0), 0);
    const agrupar = (fnClave, fnValor) => { const m = {}; vs.forEach((v) => fnClave(v).forEach(([k, val, n]) => { m[k] = m[k] || [0, 0]; m[k][0] += val; m[k][1] += n || 1; })); return m; };
    const porEmp = agrupar((v) => [[v.usuarioNombre, v.total]]);
    const porMet = agrupar((v) => [[v.metodo, v.total]]);
    const porProd = agrupar((v) => v.items.map((i) => [i.nombre + (i.opcion ? " · " + i.opcion : ""), i.precio * i.cant, i.cant]));
    const porDia = agrupar((v) => [[diaLocal(v.fecha), v.total]]);
    const porHora = agrupar((v) => [[pad(new Date(v.fecha).getHours()) + ":00", v.total]]);
    const ord = (m, fmt) => Object.entries(m).sort((a, b) => b[1][0] - a[1][0]).map(([k, [v, n]]) => [k, v, fmt ? fmt(n) : null]);

    $("#vista-reportes").innerHTML = `
      <div class="titulo-vista"><h2>📊 Reportes</h2>
        <div class="filtros">
          <div><label>Desde</label><input type="date" id="fr-desde" value="${filtroRep.desde}"></div>
          <div><label>Hasta</label><input type="date" id="fr-hasta" value="${filtroRep.hasta}"></div>
          <div><label>Empleado</label><select id="fr-emp"><option value="">Todos</option>${db.usuarios.map((u) => `<option value="${u.id}" ${u.id === filtroRep.emp ? "selected" : ""}>${esc(u.nombre)}</option>`).join("")}</select></div>
          <button class="btn suave" id="fr-csv">⬇ Exportar a Excel (CSV)</button>
        </div></div>
      <div class="tarjetas-kpi">
        <div class="kpi"><div class="t">Total vendido</div><div class="v">${plata(total)}</div></div>
        <div class="kpi"><div class="t">Ventas</div><div class="v">${vs.length}</div></div>
        <div class="kpi"><div class="t">Ticket promedio</div><div class="v">${plata(vs.length ? total / vs.length : 0)}</div></div>
        <div class="kpi"><div class="t">Productos vendidos</div><div class="v">${unidades}</div></div>
      </div>
      <div class="dos-col" style="margin-top:18px">
        <div class="panel"><h3>👥 Ventas por empleado</h3>${barras(ord(porEmp, (n) => n + " ventas"), "Empleado", "Total")}</div>
        <div class="panel"><h3>💳 Por método de pago</h3>${barras(ord(porMet, (n) => n + " ventas"), "Método", "Total")}</div>
        <div class="panel"><h3>☕ Productos más vendidos</h3>${barras(ord(porProd, (n) => n + " und").slice(0, 15), "Producto", "Total")}</div>
        <div class="panel"><h3>📅 Por día</h3>${barras(Object.entries(porDia).sort().map(([k, [v, n]]) => [new Date(k + "T12:00").toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short" }), v, n + " ventas"]), "Día", "Total")}
          <h3 style="margin-top:16px">🕒 Por hora</h3>${barras(Object.entries(porHora).sort().map(([k, [v, n]]) => [k, v, n + " ventas"]), "Hora", "Total")}</div>
      </div>`;
    $("#fr-desde").onchange = (e) => { filtroRep.desde = e.target.value; pintarReportes(); };
    $("#fr-hasta").onchange = (e) => { filtroRep.hasta = e.target.value; pintarReportes(); };
    $("#fr-emp").onchange = (e) => { filtroRep.emp = e.target.value; pintarReportes(); };
    $("#fr-csv").onclick = () => exportarCSV(vs);
  }
  function descargar(nombre, contenido, tipo) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
    a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function exportarCSV(vs) {
    const q = (x) => '"' + String(x ?? "").replace(/"/g, '""') + '"';
    const filas = [["Factura", "Fecha", "Hora", "Empleado", "Cliente", "Producto", "Opción", "Cantidad", "Precio unitario", "Subtotal", "Método de pago", "Total factura"]];
    vs.forEach((v) => v.items.forEach((i) => filas.push([v.numero, diaLocal(v.fecha), hora(v.fecha), v.usuarioNombre, v.cliente, i.nombre, i.opcion, i.cant, i.precio, i.precio * i.cant, v.metodo, v.total])));
    descargar(`ventas_${filtroRep.desde}_a_${filtroRep.hasta}.csv`, "﻿" + filas.map((f) => f.map(q).join(";")).join("\r\n"), "text/csv;charset=utf-8");
  }

  // ================================================================ MENÚ (admin)
  let filtroMenu = "todas";
  function opcionesATexto(p) { return p.opciones.map((o) => o.etq + (o.precio != null ? "=" + o.precio : "")).join("; "); }
  function textoAOpciones(t) {
    return t.split(";").map((s) => s.trim()).filter(Boolean).map((s) => { const [e, pr] = s.split("="); return { etq: e.trim(), precio: pr != null && pr.trim() !== "" ? numero(pr) : null }; });
  }
  function pintarMenu() {
    const lista = db.productos.filter((p) => filtroMenu === "todas" || p.cat === filtroMenu);
    $("#vista-menu").innerHTML = `
      <div class="titulo-vista"><h2>☕ Menú y precios</h2>
        <div class="filtros"><div><label>Categoría</label><select id="fm-cat"><option value="todas">Todas</option>${db.categorias.map((c) => `<option value="${c.id}" ${c.id === filtroMenu ? "selected" : ""}>${c.icono} ${esc(c.nombre)}</option>`).join("")}</select></div>
        <button class="btn verde" id="fm-nuevo">+ Nuevo producto</button></div></div>
      <div class="aviso">Los cambios se guardan solos. En <b>Opciones</b> escribe cada opción separada por punto y coma; si la opción tiene su propio precio usa <b>=</b>. Ejemplo: <code>Caliente=12000; Frío=13000</code>. Si el precio es 0, la caja lo pedirá al vender.</div>
      <div class="panel scroll-x"><table>
        <tr><th>Producto</th><th>Categoría</th><th>Precio</th><th>Opciones</th><th>Activo</th><th></th></tr>
        ${lista.map((p) => `<tr data-p="${p.id}">
          <td><input data-k="nombre" value="${esc(p.nombre)}"></td>
          <td><select data-k="cat">${db.categorias.map((c) => `<option value="${c.id}" ${c.id === p.cat ? "selected" : ""}>${esc(c.nombre)}</option>`).join("")}</select></td>
          <td style="width:130px"><input data-k="precio" inputmode="numeric" value="${p.precio ? plata(p.precio) : ""}" placeholder="$0"></td>
          <td style="min-width:240px"><input data-k="opciones" value="${esc(opcionesATexto(p))}" placeholder="(sin opciones)"></td>
          <td><input type="checkbox" data-k="activo" ${p.activo ? "checked" : ""} style="width:22px;height:22px"></td>
          <td><button class="btn linea peq" data-borrar="${p.id}">🗑️</button></td></tr>`).join("")}
      </table></div>`;
    $("#fm-cat").onchange = (e) => { filtroMenu = e.target.value; pintarMenu(); };
    $$("#vista-menu [data-k=precio]").forEach(formatoPlata);
    $$("#vista-menu tr[data-p]").forEach((tr) => {
      const p = db.productos.find((x) => x.id === tr.dataset.p);
      $$("[data-k]", tr).forEach((inp) => inp.addEventListener("change", () => {
        const k = inp.dataset.k;
        if (k === "precio") p.precio = numero(inp.value);
        else if (k === "activo") p.activo = inp.checked;
        else if (k === "opciones") p.opciones = textoAOpciones(inp.value);
        else p[k] = inp.value.trim();
        guardar(); toast("✔ Guardado: " + p.nombre);
      }));
    });
    $$("[data-borrar]").forEach((b) => b.onclick = () => {
      const p = db.productos.find((x) => x.id === b.dataset.borrar);
      confirmar("Eliminar producto", `¿Eliminar <b>${esc(p.nombre)}</b> del menú? Las ventas pasadas no se afectan. (También puedes solo desmarcar "Activo".)`, "Eliminar", () => {
        db.productos = db.productos.filter((x) => x !== p); guardar(); pintarMenu();
      });
    });
    $("#fm-nuevo").onclick = () => {
      modal(`<h2>Nuevo producto</h2><form id="f-np">
        <label>Nombre</label><input id="np-nom" required>
        <label>Categoría</label><select id="np-cat">${db.categorias.map((c) => `<option value="${c.id}" ${c.id === filtroMenu ? "selected" : ""}>${c.icono} ${esc(c.nombre)}</option>`).join("")}</select>
        <label>Precio</label><input id="np-pre" inputmode="numeric" placeholder="$0">
        <label>Opciones (opcional)</label><input id="np-op" placeholder="ej: Caliente=12000; Frío=13000">
        <div class="pie"><button type="button" class="btn linea" data-no>Cancelar</button><button class="btn verde">Agregar</button></div></form>`, (m) => {
        formatoPlata($("#np-pre", m));
        m.querySelector("[data-no]").onclick = cerrarModal;
        $("#f-np", m).onsubmit = (e) => {
          e.preventDefault();
          db.productos.push({ id: "p" + uid(), cat: $("#np-cat", m).value, nombre: $("#np-nom", m).value.trim(), precio: numero($("#np-pre", m).value), activo: true, titulo: "Opción", opciones: textoAOpciones($("#np-op", m).value) });
          guardar(); cerrarModal(); pintarMenu(); toast("Producto agregado");
        };
      });
    };
  }

  // ================================================================ EMPLEADOS (admin)
  function pintarEmpleados() {
    const hoy = diaLocal(new Date());
    const vendidoHoy = (id) => db.ventas.filter((v) => v.usuarioId === id && v.estado === "ok" && diaLocal(v.fecha) === hoy).reduce((s, v) => s + v.total, 0);
    const etq = { activo: '<span class="etiqueta verde">Activo</span>', pendiente: '<span class="etiqueta">Pendiente</span>', inactivo: '<span class="etiqueta gris">Inactivo</span>' };
    $("#vista-empleados").innerHTML = `
      <div class="titulo-vista"><h2>👥 Empleados</h2><button class="btn verde" id="emp-nuevo">+ Crear empleado</button></div>
      <div class="panel scroll-x"><table>
        <tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Estado</th><th>Turno</th><th class="num">Vendido hoy</th><th>Acciones</th></tr>
        ${db.usuarios.map((u) => `<tr>
          <td><b>${esc(u.nombre)}</b></td><td>${esc(u.usuario)}</td><td>${u.rol === "admin" ? "Administrador" : "Empleado"}</td><td>${etq[u.estado]}</td>
          <td>${turnoAbierto(u.id) ? '<span class="etiqueta verde">Abierto</span>' : "—"}</td>
          <td class="num">${plata(vendidoHoy(u.id))}</td>
          <td style="white-space:nowrap">${u.id === yo.id ? "<i>(tú)</i> " : ""}
            ${u.estado === "pendiente" ? `<button class="btn verde peq" data-acc="aprobar" data-u="${u.id}">Aprobar</button>` : ""}
            ${u.id !== yo.id && u.estado === "activo" ? `<button class="btn linea peq" data-acc="desactivar" data-u="${u.id}">Desactivar</button>` : ""}
            ${u.id !== yo.id && u.estado === "inactivo" ? `<button class="btn suave peq" data-acc="aprobar" data-u="${u.id}">Reactivar</button>` : ""}
            ${u.id !== yo.id ? `<button class="btn suave peq" data-acc="rol" data-u="${u.id}">${u.rol === "admin" ? "Quitar admin" : "Hacer admin"}</button>` : ""}
            <button class="btn suave peq" data-acc="clave" data-u="${u.id}">Cambiar clave</button>
          </td></tr>`).join("")}
      </table></div>`;
    $$("[data-acc]").forEach((b) => b.onclick = () => {
      const u = db.usuarios.find((x) => x.id === b.dataset.u);
      const acc = b.dataset.acc;
      if (acc === "aprobar") { u.estado = "activo"; guardar(); pintarEmpleados(); toast(u.nombre + " ya puede entrar"); }
      if (acc === "desactivar") confirmar("Desactivar", `${esc(u.nombre)} no podrá entrar a la caja. Sus ventas se conservan.`, "Desactivar", () => { u.estado = "inactivo"; guardar(); pintarEmpleados(); });
      if (acc === "rol") { u.rol = u.rol === "admin" ? "empleado" : "admin"; guardar(); pintarEmpleados(); }
      if (acc === "clave") modal(`<h2>Nueva contraseña</h2><p>Para <b>${esc(u.nombre)}</b></p><form id="f-cl"><input id="cl-n" type="password" minlength="4" required placeholder="mínimo 4 caracteres">
        <div class="pie"><button type="button" class="btn linea" data-no>Cancelar</button><button class="btn">Guardar</button></div></form>`, (m) => {
        m.querySelector("[data-no]").onclick = cerrarModal;
        $("#f-cl", m).onsubmit = (e) => { e.preventDefault(); u.sal = uid(); u.hash = hashClave($("#cl-n", m).value, u.sal); guardar(); cerrarModal(); toast("Contraseña actualizada"); };
      });
    });
    $("#emp-nuevo").onclick = () => modal(`<h2>Crear empleado</h2><form id="f-ne">
      <label>Nombre completo</label><input id="ne-nom" required>
      <label>Usuario</label><input id="ne-us" required pattern="[A-Za-z0-9._\\-]{3,}" placeholder="sin espacios">
      <label>Contraseña</label><input id="ne-cl" type="password" minlength="4" required>
      <label>Rol</label><select id="ne-rol"><option value="empleado">Empleado</option><option value="admin">Administrador</option></select>
      <div id="ne-err" class="error oculto"></div>
      <div class="pie"><button type="button" class="btn linea" data-no>Cancelar</button><button class="btn verde">Crear</button></div></form>`, (m) => {
      m.querySelector("[data-no]").onclick = cerrarModal;
      $("#f-ne", m).onsubmit = (e) => {
        e.preventDefault();
        const us = $("#ne-us", m).value.trim().toLowerCase();
        if (db.usuarios.some((u) => u.usuario === us)) { const er = $("#ne-err", m); er.textContent = "Ese usuario ya existe."; er.classList.remove("oculto"); return; }
        crearUsuario($("#ne-nom", m).value.trim(), us, $("#ne-cl", m).value, $("#ne-rol", m).value, "activo");
        cerrarModal(); pintarEmpleados(); toast("Empleado creado");
      };
    });
  }

  // ================================================================ AJUSTES (admin)
  function pintarAjustes() {
    const n = db.negocio;
    $("#vista-ajustes").innerHTML = `
      <div class="titulo-vista"><h2>⚙️ Ajustes</h2></div>
      <div class="dos-col">
        <div class="panel"><h3>Datos del recibo</h3>
          <label>Nombre del negocio</label><input data-n="nombre" value="${esc(n.nombre)}">
          <label>NIT</label><input data-n="nit" value="${esc(n.nit)}">
          <label>Dirección</label><input data-n="direccion" value="${esc(n.direccion)}">
          <label>Teléfono</label><input data-n="telefono" value="${esc(n.telefono)}">
          <label>Mensaje al final del recibo</label><input data-n="mensaje" value="${esc(n.mensaje)}">
          <label>Papel de la impresora</label>
          <select data-n="papel"><option value="80" ${n.papel !== "58" ? "selected" : ""}>Rollo térmico 80 mm</option><option value="58" ${n.papel === "58" ? "selected" : ""}>Rollo térmico 58 mm</option></select>
        </div>
        <div class="panel"><h3>Copias de seguridad</h3>
          <p>Todos los datos (ventas, empleados, menú) se guardan <b>en este computador, dentro del navegador</b>. Descarga un respaldo cada día y guárdalo en tu carpeta de OneDrive para no perder nada.</p>
          <p><button class="btn verde" id="aj-exp">⬇ Descargar respaldo</button></p>
          <p><button class="btn suave" id="aj-imp">⬆ Restaurar desde respaldo</button></p>
          <hr style="border:none;border-top:1px dashed var(--durazno);margin:16px 0">
          <h3>☁️ Base de datos compartida (PostgreSQL)</h3>
          <div id="aj-nube"></div>
          <hr style="border:none;border-top:1px dashed var(--durazno);margin:16px 0">
          <h3>Base de datos automática (.db)</h3>
          <div id="aj-auto"></div>
          <p><button class="btn suave" id="aj-db">🗄️ Descargar base de datos (.db)</button></p>
          <p style="font-size:.85rem;color:var(--cafe-suave)">La base de datos SQLite sirve para hacer consultas e informes (por ejemplo con <b>DB Browser for SQLite</b>). Para restaurar la caja usa el respaldo .json.</p>
          <p style="font-size:.9rem;color:var(--cafe-suave)">Ventas registradas: ${db.ventas.length} · Empleados: ${db.usuarios.length} · Productos: ${db.productos.length}</p>
          <hr style="border:none;border-top:1px dashed var(--durazno);margin:16px 0">
          <h3>Zona de cuidado</h3>
          <button class="btn linea peq" id="aj-menu">Restaurar menú original</button>
        </div>
      </div>`;
    $$("[data-n]").forEach((i) => i.addEventListener("change", () => { n[i.dataset.n] = i.value.trim(); guardar(); toast("✔ Guardado"); }));
    $("#aj-exp").onclick = exportarJSON;
    $("#aj-imp").onclick = () => $("#archivo-importar").click();
    $("#aj-db").onclick = exportarBaseDatos;
    pintarAutoDB(); pintarNubeAjustes();
    $("#aj-menu").onclick = () => confirmar("Restaurar menú", "Se reemplazarán todos los productos y precios por los del menú original. Las ventas no se tocan.", "Restaurar", () => {
      const nueva = dbNueva(); db.productos = nueva.productos; db.categorias = nueva.categorias; guardar(); toast("Menú restaurado");
    });
  }
  // ---- base de datos compartida PostgreSQL / Supabase (todos los equipos)
  const NUBE = window.CajaNube;
  const TXT_NUBE = { conectando: "Conectando…", sincronizando: "Guardando…", ok: "Base de datos al día", error: "Error con la base de datos", sin_internet: "Sin internet (se guarda al volver)", desconectado: "Sin conectar" };
  function modalConectarNube() {
    const conLink = NUBE.configurada();
    modal(`<h2>☁️ Conectar con la base de datos</h2>
      <p>${conLink ? "Este equipo ya tiene los datos del proyecto. Solo escribe la contraseña de la cuenta de la caja." : "Pega el <b>link para conectar</b> (sale en Ajustes de un equipo ya conectado). La primera vez deja la dirección y la llave que ya vienen puestas y escribe el correo y la contraseña de la cuenta de la caja."}</p>
      <form id="f-nube">
      ${conLink ? "" : `<label>Link de conexión o Project URL</label><input id="nube-url" required value="https://tgacolcrzuacjlsqjrhr.supabase.co">
      <label>Llave pública (anon / publishable) · solo si pegaste la Project URL</label><input id="nube-llave" autocomplete="off" value="sb_publishable_lQiMElB_SeBtvZ31aD0Hjg_J7o_XaZH">`}
      <label>Correo de la cuenta de la caja</label><input id="nube-correo" type="email" value="${esc(NUBE.correo())}" required>
      <label>Contraseña</label><input id="nube-clave" type="password" required>
      <div class="error oculto" id="nube-error"></div>
      <div class="pie"><button type="button" class="btn linea" data-no>Cancelar</button><button class="btn verde" id="nube-ok">Conectar</button></div></form>`, (m) => {
      m.querySelector("[data-no]").onclick = cerrarModal;
      $("#f-nube", m).onsubmit = async (e) => {
        e.preventDefault();
        const b = $("#nube-ok", m); b.disabled = true; b.textContent = "Conectando…";
        try {
          await NUBE.conectar({ texto: conLink ? NUBE.link() : $("#nube-url", m).value, llave: conLink ? "" : $("#nube-llave", m).value, correo: $("#nube-correo", m).value, clave: $("#nube-clave", m).value });
          cerrarModal(); toast("☁️ Conectado con la base de datos");
        } catch (er) { errorEn("#nube-error", er.message || String(er)); b.disabled = false; b.textContent = "Conectar"; }
      };
    });
  }
  function pintarNubeAjustes() {
    const caja = $("#aj-nube"); if (!caja || !NUBE) return;
    if (!NUBE.configurada() || !NUBE.conSesion()) {
      caja.innerHTML = `<p style="font-size:.9rem">Conecta la caja a tu base de datos PostgreSQL (Supabase) para que el PC y los celulares compartan las mismas ventas, turnos, empleados y menú.</p>
        ${NUBE.error ? `<p style="color:#b00;font-size:.9rem">${esc(NUBE.error)}</p>` : ""}
        <p><button class="btn verde" id="aj-nube-con">☁️ Conectar con la base de datos</button></p>`;
      $("#aj-nube-con").onclick = modalConectarNube;
      return;
    }
    caja.innerHTML = `<p style="font-size:.9rem">Todos los equipos conectados comparten los mismos datos. Estado: <b>${TXT_NUBE[NUBE.estado] || NUBE.estado}</b>${NUBE._wsVivo ? " · los cambios de otros equipos llegan al instante" : ""}${NUBE.ultimo ? " · " + fechaHora(NUBE.ultimo) : ""}${NUBE.error ? `<br><span style="color:#b00">${esc(NUBE.error)}</span>` : ""}</p>
      <label>Link para conectar otro equipo (ábrelo en el celular o en otro PC; pedirá la contraseña de la cuenta de la caja)</label>
      <div style="display:flex;gap:6px"><input id="aj-nube-link" readonly value="${esc(NUBE.link())}"><button class="btn suave peq" id="aj-nube-copiar">Copiar</button></div>
      <p><button class="btn suave peq" id="aj-nube-ya">Sincronizar ahora</button> <button class="btn linea peq" id="aj-nube-off">Cerrar sesión en este equipo</button></p>`;
    $("#aj-nube-copiar").onclick = () => { const i = $("#aj-nube-link"); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(() => toast("Link copiado"), () => { document.execCommand("copy"); toast("Link copiado"); }); };
    $("#aj-nube-ya").onclick = () => NUBE.sincronizar();
    $("#aj-nube-off").onclick = () => confirmar("Cerrar sesión", "Este equipo dejará de compartir datos hasta que vuelvas a escribir la contraseña. Los datos de la base no se borran.", "Cerrar sesión", () => NUBE.desconectar());
  }
  // indicador flotante (también en la pantalla de ingreso, para conectar un equipo nuevo)
  function pintarChipNube() {
    let ch = $("#chip-nube");
    if (!NUBE) return;
    if (!ch) {
      ch = document.createElement("button"); ch.id = "chip-nube"; ch.className = "btn peq";
      ch.style.cssText = "position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:60;box-shadow:0 3px 12px rgba(0,0,0,.18);font-size:.8rem";
      ch.onclick = () => { if (!NUBE.configurada() || !NUBE.conSesion()) modalConectarNube(); else NUBE.sincronizar(); };
      document.body.appendChild(ch);
    }
    const des = !NUBE.conSesion();
    ch.classList.toggle("oculto", des);
    ch.classList.toggle("verde", des); ch.classList.toggle("suave", !des);
    ch.textContent = des ? "☁️ Conectar con la base de datos" : "☁️ " + (TXT_NUBE[NUBE.estado] || NUBE.estado);
    ch.title = NUBE.error || "";
  }
  if (NUBE) {
    NUBE.alCambiar = () => {
      pintarChipNube(); if (vista === "ajustes" && yo) pintarNubeAjustes();
      if (!NUBE.conSesion() && !$("#form-nube").offsetParent) { yo = null; mostrarAcceso("nube"); if (NUBE.error) errorEn("#nube-error", NUBE.error); }
    };
  }
  function reemplazarDesdeNube(nuevo) {
    db = nuevo;
    try { localStorage.setItem(CLAVE_DB, JSON.stringify(db)); } catch (e) { }
    if (window.BaseDatosCaja) BaseDatosCaja.auto.programar();
    if (yo) {
      const u = db.usuarios.find((x) => x.id === yo.id && x.estado === "activo");
      if (!u) { yo = null; mostrarAcceso("login"); return; }
      yo = u;
      if (!$("#modal-raiz").innerHTML && !document.activeElement.matches("input, textarea, select")) irA(vista);
    } else if (!$("#pantalla-acceso").classList.contains("oculto") && $("#nube-cargando").classList.contains("oculto") && $("#form-nube").classList.contains("oculto")) mostrarAcceso("login");
  }

  // ---- base de datos que se actualiza sola (Chrome/Edge en el computador)
  const AUTO = window.BaseDatosCaja && BaseDatosCaja.auto;
  function pintarAutoDB() {
    const caja = $("#aj-auto"); if (!caja || !AUTO) return;
    if (!AUTO.soportado()) {
      caja.innerHTML = `<p style="font-size:.9rem">Para que la base de datos se guarde sola en tu carpeta de OneDrive abre la caja en el <b>computador</b> con <b>Chrome</b> o <b>Edge</b>. En este navegador o en el celular usa el botón de descarga.</p>`;
      return;
    }
    if (!AUTO.handle) {
      caja.innerHTML = `<p style="font-size:.9rem">Elige una vez dónde guardar el archivo (por ejemplo tu carpeta <b>OneDrive › Buen_cafe</b>) y la caja lo actualizará sola después de cada venta, turno o cambio de precios. OneDrive lo sincroniza a la nube automáticamente.</p>
        <p><button class="btn verde" id="aj-auto-elegir">📁 Elegir dónde guardar buen_cafe.db</button></p>`;
      $("#aj-auto-elegir").onclick = () => AUTO.elegir().then(() => toast("✔ Base de datos conectada")).catch((e) => { if (e.name !== "AbortError") alerta("No se pudo conectar", esc(e.message)); });
      return;
    }
    const est = { activo: '<span class="etiqueta verde">Activo</span>', guardando: '<span class="etiqueta">Guardando…</span>', sin_permiso: '<span class="etiqueta">Falta permiso</span>' }[AUTO.estado] || "";
    caja.innerHTML = `<p style="font-size:.9rem">Archivo: <b>${esc(AUTO.handle.name)}</b> ${est}<br>
      ${AUTO.ultimo ? "Última actualización: " + fechaHora(AUTO.ultimo) : ""}${AUTO.error ? `<br><span style="color:#b00">Error: ${esc(AUTO.error)}</span>` : ""}</p>
      <p>${AUTO.estado === "sin_permiso" ? '<button class="btn verde peq" id="aj-auto-react">Permitir que la caja guarde el archivo</button> ' : '<button class="btn suave peq" id="aj-auto-ya">Actualizar ahora</button> '}
      <button class="btn linea peq" id="aj-auto-off">Desconectar</button></p>`;
    const r = $("#aj-auto-react"); if (r) r.onclick = () => AUTO.reactivar();
    const y = $("#aj-auto-ya"); if (y) y.onclick = () => AUTO.guardarAhora();
    $("#aj-auto-off").onclick = () => confirmar("Desconectar", "La caja dejará de actualizar el archivo. El archivo no se borra.", "Desconectar", () => AUTO.desconectar());
  }
  if (AUTO) {
    AUTO.alCambiar = () => { pintarAutoDB(); pintarAvisoAuto(); };
    AUTO.iniciar(() => db);
  }
  // Chrome pide confirmar el permiso al volver a abrir la caja: el primer toque lo reactiva
  function pintarAvisoAuto() {
    let b = $("#aviso-auto-db");
    if (AUTO && AUTO.estado === "sin_permiso" && yo && esAdmin()) {
      if (!b) {
        b = document.createElement("button"); b.id = "aviso-auto-db"; b.className = "btn verde peq";
        b.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:50;box-shadow:0 4px 14px rgba(0,0,0,.2)";
        b.textContent = "🗄️ Reactivar guardado automático del .db"; b.onclick = () => AUTO.reactivar();
        document.body.appendChild(b);
      }
    } else if (b) b.remove();
  }
  async function exportarBaseDatos() {
    const btn = $("#aj-db"); if (btn) { btn.disabled = true; btn.textContent = "⏳ Preparando base de datos…"; }
    try {
      const bytes = await window.BaseDatosCaja.exportarSQLite(db);
      const f = new Date();
      descargar(`buen_cafe_${diaLocal(f)}_${pad(f.getHours())}${pad(f.getMinutes())}.db`, bytes, "application/vnd.sqlite3");
      toast("Base de datos descargada");
    } catch (e) {
      alerta("No se pudo crear la base de datos", esc(e.message || e));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🗄️ Descargar base de datos (.db)"; }
    }
  }
  function exportarJSON() {
    const f = new Date();
    descargar(`respaldo_caja_buen_cafe_${diaLocal(f)}_${pad(f.getHours())}${pad(f.getMinutes())}.json`, JSON.stringify(db, null, 1), "application/json");
    toast("Respaldo descargado");
  }
  $("#archivo-importar").addEventListener("change", (e) => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      let datos;
      try { datos = JSON.parse(r.result); } catch (er) { return alerta("Archivo no válido", "Ese archivo no es un respaldo de la caja."); }
      if (!datos || !Array.isArray(datos.usuarios) || !Array.isArray(datos.ventas)) return alerta("Archivo no válido", "Ese archivo no es un respaldo de la caja.");
      confirmar("Restaurar respaldo", `Se reemplazarán los datos actuales por los del respaldo (${datos.ventas.length} ventas, ${datos.usuarios.length} usuarios).`, "Restaurar", () => {
        db = datos; guardar(); yo = null; mostrarAcceso("login"); toast("Respaldo restaurado. Inicia sesión de nuevo.");
      });
    };
    r.readAsText(f); e.target.value = "";
  });

  // ================================================================ INICIO
  cargar();
  let idSesion = null;
  try { idSesion = sessionStorage.getItem(CLAVE_SESION); } catch (e) { }
  if (NUBE) {
    // primero se traen los datos de la base; sin conexión se pide conectar
    mostrarAcceso(NUBE.conSesion() ? "cargando" : "nube");
    NUBE.iniciar({ obtener: () => db, reemplazar: reemplazarDesdeNube }).finally(() => {
      if (!NUBE.conSesion()) mostrarAcceso("nube"); else if (!yo) entrarTrasConectar();
    });
  } else {
    const u = idSesion && db.usuarios.find((x) => x.id === idSesion && x.estado === "activo");
    if (u) iniciarSesion(u); else mostrarAcceso("login");
  }
})();
