/* =====================================================================
   Una sola base de datos PostgreSQL (Supabase) para todos los equipos.
   - Cada persona entra con su propio correo y contraseña (Supabase Auth).
     La primera persona registrada es Administrador; las demás esperan a que
     un administrador las apruebe. La base solo deja ver y guardar datos a
     usuarios activos (ver "cuentas por persona" en supabase/esquema.sql).
   - Después de cada cambio la caja trae lo nuevo de la base, une sus cambios
     con los de los demás equipos y sube solo los registros que cambiaron.
   - Apenas otro equipo guarda algo, la base avisa al instante (Supabase Realtime)
     y esta caja trae el cambio. Si el aviso no llega, revisa cada 10 segundos.
   - Cada equipo guarda una copia de trabajo para poder vender sin internet.
   Esquema de la base: supabase/esquema.sql
   ===================================================================== */
(function (raiz) {
  "use strict";

  // ---------------------------------------------------------------- configuración
  // La dirección del proyecto, la llave pública y el correo se guardan en cada equipo
  // (el repositorio es público). Se ponen con "Conectar" o con el link de Ajustes.
  const K_CONF = "buencafe_nube", K_TOKEN = "buencafe_nube_token";
  const CADA_SEGUNDOS = 10, CON_AVISOS_SEGUNDOS = 60;
  // orden de subida: primero a lo que otros apuntan (categoría → producto, empleado → turno → venta)
  const COLECCIONES = ["categorias", "productos", "usuarios", "turnos", "ventas", "cuentas"];
  const TABLAS = ["negocio", ...COLECCIONES]; // tabla = colección (mismos nombres)
  const CON_ORDEN = ["categorias", "productos"];
  const leerJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  // Base de datos de La Casa del Buen Café (la llave publicable es pública por diseño;
  // sin la cuenta de la caja no deja leer ni escribir nada).
  const DEFECTO = { url: "https://tgacolcrzuacjlsqjrhr.supabase.co", llave: "sb_publishable_lQiMElB_SeBtvZ31aD0Hjg_J7o_XaZH" };
  const conf = () => ({ ...DEFECTO, ...(leerJSON(K_CONF) || {}) });
  // sesión temporal del enlace "Olvidé mi contraseña": solo vive en esta pestaña hasta guardar la nueva
  const K_RECUPERAR = "buencafe_recuperar";
  const PAGINA = "https://henrricson2.github.io/Buen_cafe/";
  const estaPagina = () => (location.protocol.startsWith("http") ? location.origin + location.pathname : PAGINA);
  const K_RESPALDO = "buencafe_caja_local_antes_de_conectar";
  const b64 = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const deB64 = (t) => JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g, "+").replace(/_/g, "/")))));
  // link de conexión: ...#nube=<base64 de {"url","llave","correo"}> (no lleva la contraseña)
  function confDeLink(texto) {
    const m = String(texto || "").match(/#nube=([A-Za-z0-9_\-]+)/);
    if (m) { try { const c = deB64(m[1]); if (c.url && c.llave) return c; } catch (e) { } }
    return null;
  }
  function linkDeConf(c) {
    return estaPagina() + "#nube=" + b64({ url: c.url, llave: c.llave, correo: c.correo });
  }

  const copia = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  // compara sin importar el orden de las llaves (PostgreSQL jsonb las reordena)
  const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, kk) => { o[kk] = v[kk]; return o; }, {}) : v));
  const igual = (a, b) => canon(a) === canon(b);

  // ================================================================ unir cambios (3 vías)
  // base: lo último que este equipo sincronizó · local: lo que tiene ahora · remoto: lo que hay en OneDrive.
  // Lo que este equipo cambió desde la base se aplica sobre lo remoto; lo demás queda como está en OneDrive.
  function fusionar(base, local, remoto) {
    if (!remoto) return copia(local);
    const r = copia(remoto);
    // Equipo que se conecta por primera vez a una base que ya tiene datos: la base manda
    // (lo que había solo en este navegador queda guardado aparte, ver K_RESPALDO).
    if (!base) {
      ["categorias", "productos"].forEach((c) => { if (!(r[c] || []).length && (local[c] || []).length) r[c] = copia(local[c]); });
      if (!r.negocio || !Object.keys(r.negocio).length) r.negocio = copia(local.negocio || {});
      return r;
    }
    COLECCIONES.forEach((c) => {
      const B = new Map((base[c] || []).map((x) => [x.id, x]));
      const L = new Map((local[c] || []).map((x) => [x.id, x]));
      let lista = r[c] || [];
      const idx = new Map(lista.map((x, i) => [x.id, i]));
      L.forEach((x, id) => {
        if (B.has(id) && igual(B.get(id), x)) return;        // no lo tocó este equipo
        if (idx.has(id)) lista[idx.get(id)] = copia(x);      // lo modificó este equipo
        else { idx.set(id, lista.length); lista.push(copia(x)); } // lo creó este equipo
      });
      const borrados = new Set([...B.keys()].filter((id) => !L.has(id)));
      if (borrados.size) lista = lista.filter((x) => !borrados.has(x.id));
      r[c] = lista;
    });
    // ajustes del negocio, campo por campo
    const bn = base.negocio || {}, ln = local.negocio || {};
    r.negocio = r.negocio || {};
    Object.keys(ln).forEach((k) => { if (ln[k] !== bn[k]) r.negocio[k] = ln[k]; });
    const nuevas = new Set((local.ventas || []).filter((v) => !(base.ventas || []).some((b) => b.id === v.id)).map((v) => v.id));
    return renumerar(r, nuevas);
  }
  // Si dos equipos crearon la misma factura #N sin conexión, la de este equipo toma el siguiente número
  function renumerar(r, nuevasIds) {
    let max = Math.max(r.consecutivo || 0, ...(r.ventas || []).map((v) => v.numero || 0));
    const usados = new Map();
    (r.ventas || []).forEach((v) => { if (!nuevasIds.has(v.id)) usados.set(v.numero, v.id); });
    (r.ventas || []).forEach((v) => {
      if (!nuevasIds.has(v.id)) return;
      if (usados.has(v.numero) && usados.get(v.numero) !== v.id) v.numero = ++max;
      usados.set(v.numero, v.id);
    });
    r.consecutivo = max;
    return r;
  }


  // ================================================================ Supabase (Auth + REST)
  class ErrorNube extends Error { constructor(msg, tipo, status) { super(msg); this.tipo = tipo; this.status = status; } }
  async function pedir(url, opciones) {
    let r;
    try { r = await fetch(url, opciones); } catch (e) { throw new ErrorNube("No hay conexión con la base de datos", "red"); }
    return r;
  }
  async function entrar(c, cuerpo, tipo) {
    const r = await pedir(c.url + "/auth/v1/token?grant_type=" + tipo, { method: "POST", headers: { apikey: c.llave, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new ErrorNube(j.error_description || j.msg || j.message || "No se pudo entrar a la base de datos", r.status >= 500 ? "servidor" : "sesion", r.status);
    const t = { acceso: j.access_token, renovar: j.refresh_token, vence: Date.now() + (j.expires_in - 60) * 1000, uid: (j.user && j.user.id) || sub(j.access_token) };
    localStorage.setItem(K_TOKEN, JSON.stringify(t));
    return t.acceso;
  }
  function sub(jwt) { try { return deB64(String(jwt).split(".")[1]).sub || null; } catch (e) { return null; } }
  async function token(c, forzar) {
    const t = leerJSON(K_TOKEN);
    if (!t) throw new ErrorNube("Falta iniciar sesión en este equipo", "sesion");
    if (!forzar && t.vence > Date.now()) return t.acceso;
    try { return await entrar(c, { refresh_token: t.renovar }, "refresh_token"); }
    catch (e) { if (e.tipo === "sesion") localStorage.removeItem(K_TOKEN); throw e; }
  }
  async function rest(c, ruta, opciones = {}, otraVez) {
    const tk = await token(c);
    const r = await pedir(c.url + "/rest/v1/" + ruta, { ...opciones, headers: { apikey: c.llave, Authorization: "Bearer " + tk, ...(opciones.headers || {}) } });
    if (r.status === 401 && !otraVez) { await token(c, true); return rest(c, ruta, opciones, true); }
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new ErrorNube(j.message || "Error " + r.status, r.status === 409 ? "conflicto" : "servidor", r.status);
    }
    return r.status === 204 || (opciones.method === "POST" && !opciones.conRespuesta) ? null : r.json();
  }
  // trae los registros cambiados desde `desde` (ISO), de 1000 en 1000
  async function traer(c, tabla, desde) {
    const filas = [];
    for (let off = 0; ; off += 1000) {
      const q = `${tabla}?select=id,datos,borrado,actualizado&order=actualizado.asc,id.asc&limit=1000&offset=${off}` + (desde ? "&actualizado=gte." + encodeURIComponent(desde) : "");
      const p = await rest(c, q);
      filas.push(...p);
      if (p.length < 1000) return filas;
    }
  }
  async function subir(c, tabla, filas) {
    for (let i = 0; i < filas.length; i += 400)
      await rest(c, tabla + "?on_conflict=id", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(filas.slice(i, i + 400)) });
  }

  // aplica filas traídas de la base sobre una copia de los datos
  function vacio() { return { version: 1, negocio: {}, categorias: [], productos: [], usuarios: [], ventas: [], cuentas: [], turnos: [], consecutivo: 0 }; }
  function aplicar(modelo, orden, tabla, filas) {
    if (tabla === "negocio") { filas.forEach((f) => { if (!f.borrado) modelo.negocio = f.datos; }); return; }
    const lista = modelo[tabla]; const idx = new Map(lista.map((x, i) => [x.id, i]));
    const borrar = new Set();
    filas.forEach((f) => {
      const d = { ...f.datos };
      if (CON_ORDEN.includes(tabla)) { orden[tabla][f.id] = d._orden ?? 1e9; delete d._orden; }
      if (f.borrado) { borrar.add(f.id); return; }
      borrar.delete(f.id);
      if (idx.has(f.id)) lista[idx.get(f.id)] = d; else { idx.set(f.id, lista.length); lista.push(d); }
    });
    modelo[tabla] = lista.filter((x) => !borrar.has(x.id));
    if (CON_ORDEN.includes(tabla)) modelo[tabla].sort((a, b) => (orden[tabla][a.id] ?? 1e9) - (orden[tabla][b.id] ?? 1e9));
  }

  // ================================================================ copia base (IndexedDB, para no llenar el navegador)
  function idb(modo, fn) {
    return new Promise((ok, mal) => {
      const r = indexedDB.open("buencafe_nube_pg", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onerror = () => mal(r.error);
      r.onsuccess = () => {
        const tx = r.result.transaction("kv", modo); const q = fn(tx.objectStore("kv"));
        tx.oncomplete = () => { r.result.close(); ok(q && q.result); }; tx.onerror = () => mal(tx.error);
      };
    });
  }
  const leerBase = () => idb("readonly", (st) => st.get("base")).catch(() => null);
  const guardarBase = (b) => idb("readwrite", (st) => (b ? st.put(b, "base") : st.delete("base")));


  // ================================================================ sincronización
  const restarSegundos = (iso, s) => new Date(new Date(iso).getTime() - s * 1000).toISOString();
  const nube = {
    fusionar, confDeLink,
    estado: "apagado", error: null, ultimo: null, alCambiar: null,
    _app: null, _base: null, _listo: false, _timer: null, _corriendo: false, _otraVez: false, _bucle: false,
    _ws: null, _wsVivo: false, _wsLatido: null, _wsReintento: null, _wsEspera: 1, _wsToken: null, _wsRef: 0, _ultimaSync: 0,
    configurada() { return true; },
    conSesion() { return !!leerJSON(K_TOKEN); },
    correo() { const c = conf(); return (c && c.correo) || ""; },
    link() { const c = conf(); return c ? linkDeConf(c) : ""; },
    _poner(e, err) { this.estado = e; this.error = err || null; if (this.alCambiar) this.alCambiar(this); },
    _id() { const c = conf(); return c ? c.url : ""; },

    // app: { obtener(): datos actuales, reemplazar(nuevos): pone los datos unidos en la caja }
    async iniciar(app) {
      this._app = app;
      const deLink = confDeLink(location.hash);
      if (deLink) {
        const antes = conf();
        if (!antes || antes.url !== deLink.url) localStorage.removeItem(K_TOKEN);
        localStorage.setItem(K_CONF, JSON.stringify(deLink));
        history.replaceState(null, "", location.pathname + location.search);
      }
      const b = await leerBase();
      this._base = b && b.id === this._id() ? b : null;
      this._poner(this.conSesion() ? "conectando" : "desconectado");
    },
    _arrancarBucle() {
      if (this._bucle) return this._avisos(); this._bucle = true;
      setInterval(() => {
        if (document.visibilityState !== "visible") return;
        // con avisos al instante solo hace falta una revisión de respaldo cada minuto
        if (this._wsVivo && Date.now() - this._ultimaSync < CON_AVISOS_SEGUNDOS * 1000) return;
        this.sincronizar();
      }, CADA_SEGUNDOS * 1000);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { this.sincronizar(); this._avisos(); } });
      addEventListener("online", () => { this.sincronizar(); this._avisos(); });
      this._avisos();
    },

    // ---------------------------------------------------------------- avisos al instante (Supabase Realtime)
    // Se suscribe a los cambios de las tablas; cada aviso dispara una sincronización.
    // La base solo avisa lo que la persona puede ver (usuarios activos).
    // Usa el protocolo de Realtime (Phoenix) directamente para no cargar más librerías.
    async _avisos() {
      if (typeof WebSocket === "undefined" || !this._listo || !this.conSesion()) return;
      if (this._ws && this._ws.readyState <= 1) return; // conectando o abierto
      clearTimeout(this._wsReintento);
      const c = conf();
      let tk;
      try { tk = await token(c); } catch (e) { return this._reintentarAvisos(); }
      if (this._ws && this._ws.readyState <= 1) return;
      const ws = new WebSocket(c.url.replace(/^http/, "ws") + "/realtime/v1/websocket?apikey=" + encodeURIComponent(c.llave) + "&vsn=1.0.0");
      this._ws = ws; this._wsVivo = false;
      const tema = "realtime:caja", joinRef = String(++this._wsRef);
      const enviar = (topic, event, payload, jr) => { if (ws.readyState === 1) ws.send(JSON.stringify({ topic, event, payload, ref: String(++this._wsRef), join_ref: jr })); };
      ws.onopen = () => {
        this._wsToken = tk;
        enviar(tema, "phx_join", {
          config: { broadcast: { self: false, ack: false }, presence: { key: "" }, private: false,
                    postgres_changes: TABLAS.map((t) => ({ event: "*", schema: "public", table: t })) },
          access_token: tk
        }, joinRef);
        clearInterval(this._wsLatido);
        this._wsLatido = setInterval(async () => {
          enviar("phoenix", "heartbeat", {});
          // la sesión se renueva cada hora (o entra otra persona): avisarle a Realtime el token nuevo
          try { const nuevo = await token(c); if (nuevo !== this._wsToken) { this._wsToken = nuevo; enviar(tema, "access_token", { access_token: nuevo }, joinRef); } } catch (e) { }
        }, 25000);
      };
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.topic !== tema) return;
        if (m.event === "phx_reply" && m.ref === joinRef) {
          if (m.payload && m.payload.status === "ok") { this._wsVivo = true; this._wsEspera = 1; this.sincronizar(); }
          else ws.close();
        } else if (m.event === "postgres_changes") this._avisoRemoto();
        else if (m.event === "phx_error" || m.event === "phx_close") ws.close();
      };
      ws.onclose = () => {
        if (this._ws !== ws) return;
        clearInterval(this._wsLatido); this._ws = null; this._wsVivo = false;
        this._reintentarAvisos();
      };
    },
    _reintentarAvisos() {
      if (!this._listo || !this.conSesion()) return;
      clearTimeout(this._wsReintento);
      this._wsReintento = setTimeout(() => this._avisos(), this._wsEspera * 1000);
      this._wsEspera = Math.min(this._wsEspera * 2, 60);
    },
    _cerrarAvisos() {
      clearTimeout(this._wsReintento); clearInterval(this._wsLatido);
      const ws = this._ws; this._ws = null; this._wsVivo = false;
      if (ws) try { ws.close(); } catch (e) { }
    },
    // otro equipo guardó algo: traerlo ya (se juntan los avisos que llegan seguidos)
    _avisoRemoto() {
      clearTimeout(this._timerAviso);
      this._timerAviso = setTimeout(() => this.sincronizar(), 200);
    },
    uid() { const t = leerJSON(K_TOKEN); return (t && (t.uid || sub(t.acceso))) || null; },
    // ¿ya hay un administrador? (sirve para avisar en el registro; no exige sesión)
    async hayAdmin() {
      const c = conf();
      try {
        const r = await fetch(c.url + "/rest/v1/rpc/caja_hay_admin", { method: "POST", headers: { apikey: c.llave, "Content-Type": "application/json" }, body: "{}" });
        return r.ok ? !!(await r.json()) : true;
      } catch (e) { return true; }
    },
    // Inicia sesión con el correo y la contraseña de la persona
    async entrar({ correo, clave }) {
      const c = conf();
      correo = String(correo || "").trim().toLowerCase();
      try { await entrar(c, { email: correo, password: clave }, "password"); }
      catch (e) {
        if (e.tipo !== "sesion") throw e;
        throw new Error(/confirm/i.test(e.message) ? "Aún no confirmas tu correo: abre el mensaje que te llegó y pulsa el enlace. Luego vuelve a entrar." : "Correo o contraseña incorrectos.");
      }
      localStorage.setItem(K_CONF, JSON.stringify({ ...(leerJSON(K_CONF) || {}), correo }));
    },
    // Crea la cuenta de una persona nueva. Devuelve { confirmar: true } si Supabase pide confirmar el correo.
    async crearCuenta({ nombre, correo, clave }) {
      const c = conf();
      correo = String(correo || "").trim().toLowerCase();
      const r = await pedir(c.url + "/auth/v1/signup", { method: "POST", headers: { apikey: c.llave, "Content-Type": "application/json" }, body: JSON.stringify({ email: correo, password: clave, data: { nombre } }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const m = j.msg || j.error_description || j.message || "";
        throw new Error(/already|registered|exists/i.test(m) ? "Ya hay una cuenta con ese correo: usa Entrar." : /rate limit/i.test(m) ? "Se enviaron muchos correos de confirmación. Espera un rato e inténtalo de nuevo." : /password/i.test(m) ? "La contraseña es muy débil: usa mínimo 6 caracteres." : /signup|disabled|not allowed/i.test(m) ? "El registro de cuentas está apagado en Supabase." : m || "No se pudo crear la cuenta");
      }
      if (!j.access_token) {
        // con "Confirm email" apagado algunas versiones no devuelven sesión: se intenta entrar directo
        try { await this.entrar({ correo, clave }); } catch (e) { return { confirmar: true }; }
      } else {
        const t = { acceso: j.access_token, renovar: j.refresh_token, vence: Date.now() + (j.expires_in - 60) * 1000, uid: (j.user && j.user.id) || sub(j.access_token) };
        localStorage.setItem(K_TOKEN, JSON.stringify(t));
        localStorage.setItem(K_CONF, JSON.stringify({ ...(leerJSON(K_CONF) || {}), correo }));
      }
      return { confirmar: false };
    },
    // ---------------------------------------------------------------- olvidé mi contraseña
    // 1. Supabase le manda a la persona un correo con un enlace que vuelve a esta página
    async pedirClaveNueva(correo) {
      const c = conf();
      const r = await pedir(c.url + "/auth/v1/recover?redirect_to=" + encodeURIComponent(estaPagina()), { method: "POST", headers: { apikey: c.llave, "Content-Type": "application/json" }, body: JSON.stringify({ email: String(correo || "").trim().toLowerCase() }) });
      if (r.ok) return;
      const j = await r.json().catch(() => ({}));
      const m = j.msg || j.error_description || j.message || "", cod = j.error_code || "";
      const seg = m.match(/after (\d+) second/i);
      throw new Error(seg ? `Acabas de pedir un enlace. Espera ${seg[1]} segundos y vuelve a intentarlo.`
        : r.status === 429 ? "Se enviaron muchos correos en poco tiempo. Espera una hora e inténtalo de nuevo."
        : cod === "email_address_not_authorized" || /not authorized/i.test(m) ? "La caja todavía no puede enviar correos a esta dirección. Avísale al administrador."
        : r.status >= 500 ? "No se pudo enviar el correo. Inténtalo de nuevo en unos minutos."
        : m || "No se pudo enviar el correo");
    },
    // 2. Al volver desde un correo de Supabase, los datos vienen después del # de la dirección.
    // Devuelve "recuperar", "confirmado", "vencido" o null, y limpia la dirección.
    leerEnlaceCorreo() {
      const p = new URLSearchParams(location.hash.slice(1));
      const acceso = p.get("access_token"), error = p.get("error_code") || p.get("error");
      if (acceso || error) history.replaceState(null, "", location.pathname + location.search);
      if (error) return "vencido";
      if (acceso && p.get("type") === "recovery") {
        sessionStorage.setItem(K_RECUPERAR, JSON.stringify({ acceso, renovar: p.get("refresh_token"), vence: Date.now() + ((+p.get("expires_in") || 3600) - 60) * 1000, uid: sub(acceso) }));
        return "recuperar";
      }
      if (acceso) return "confirmado";
      return this._recuperacion() ? "recuperar" : null; // recargó la página antes de guardar la nueva
    },
    _recuperacion() {
      try { const t = JSON.parse(sessionStorage.getItem(K_RECUPERAR)); return t && t.vence > Date.now() ? t : null; } catch (e) { return null; }
    },
    correoRecuperacion() { const t = this._recuperacion(); try { return deB64(t.acceso.split(".")[1]).email || ""; } catch (e) { return ""; } },
    olvidarRecuperacion() { sessionStorage.removeItem(K_RECUPERAR); },
    // 3. Guarda la contraseña nueva. Devuelve true si la persona queda con la sesión abierta, o
    // false si en este equipo está abierta la de otra persona (no se cierra: puede tener ventas sin subir).
    async guardarClaveNueva(clave) {
      const c = conf(), t = this._recuperacion();
      const vencido = () => { this.olvidarRecuperacion(); return new ErrorNube("El enlace ya venció. Pide uno nuevo.", "vencido"); };
      if (!t) throw vencido();
      const r = await pedir(c.url + "/auth/v1/user", { method: "PUT", headers: { apikey: c.llave, Authorization: "Bearer " + t.acceso, "Content-Type": "application/json" }, body: JSON.stringify({ password: clave }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const m = j.msg || j.error_description || j.message || "", cod = j.error_code || "";
        if (r.status === 401 || r.status === 403) throw vencido();
        throw new Error(cod === "same_password" || /different from the old/i.test(m) ? "Esa es la contraseña que ya tenías. Escribe una distinta, o cancela y entra con ella."
          : cod === "weak_password" || /password/i.test(m) ? "La contraseña es muy débil: usa una más larga, con letras y números."
          : m || "No se pudo guardar la contraseña");
      }
      this.olvidarRecuperacion();
      if (this.conSesion() && this.uid() !== t.uid) return false;
      localStorage.setItem(K_TOKEN, JSON.stringify(t));
      if (j.email) localStorage.setItem(K_CONF, JSON.stringify({ ...(leerJSON(K_CONF) || {}), correo: j.email }));
      return true;
    },
    // Registro de la persona en la caja (la base decide: primera = admin, demás = pendiente)
    async registro(nombre) {
      return rest(conf(), "rpc/caja_registrar", { method: "POST", conRespuesta: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_nombre: nombre || "" }) });
    },
    // Solo usuarios activos sincronizan (los pendientes no ven nada en la base).
    async activar() {
      this._listo = true;
      if (this._base && this._base.uid !== this.uid()) this._base = null; // otra persona en este equipo: traer todo
      this._poner("conectando");
      this._arrancarBucle();
      await this.sincronizar();
    },
    desconectar() { this._listo = false; localStorage.removeItem(K_TOKEN); this._cerrarAvisos(); this._poner("desconectado"); },
    programar() {
      if (!this._listo || !this.conSesion()) return;
      clearTimeout(this._timer); this._timer = setTimeout(() => this.sincronizar(), 500);
    },

    async sincronizar() {
      const c = conf();
      if (!this._app || !c || !this._listo || !this.conSesion()) return;
      if (this._corriendo) { this._otraVez = true; return; }
      this._corriendo = true;
      try {
        for (let intento = 0; intento < 5; intento++) {
          const base = this._base;
          // 1. traer lo que cambió en la base (con 2 minutos de margen)
          const remoto = base ? copia(base.datos) : vacio();
          const orden = base ? copia(base.orden) : { categorias: {}, productos: {} };
          const desde = base && base.cursor ? restarSegundos(base.cursor, 120) : null;
          let cursor = base ? base.cursor : null, hayAlgo = !!base;
          const todas = await Promise.all(TABLAS.map((t) => traer(c, t, desde)));
          for (const [i, t] of TABLAS.entries()) {
            const filas = todas[i];
            if (filas.length) { hayAlgo = true; const u = filas[filas.length - 1].actualizado; if (!cursor || u > cursor) cursor = u; }
            aplicar(remoto, orden, t, filas);
          }
          remoto.consecutivo = Math.max(0, ...remoto.ventas.map((v) => v.numero || 0));
          const remotoReal = hayAlgo ? remoto : null;
          // 2. unir con lo de este equipo
          const local = copia(this._app.obtener());
          if (!base && remotoReal && (local.ventas || []).length) { try { localStorage.setItem(K_RESPALDO, JSON.stringify(local)); } catch (e) { } }
          const unido = fusionar(base && base.datos, local, remotoReal);
          // 3. subir solo lo que cambió
          const ref = remotoReal || vacio();
          if (!igual(unido.negocio || {}, ref.negocio || {})) { this._poner("sincronizando"); await subir(c, "negocio", [{ id: "negocio", datos: unido.negocio || {}, borrado: false }]); }
          let conflicto = false;
          for (const t of COLECCIONES) {
            const antes = new Map((ref[t] || []).map((x) => [x.id, x]));
            const ahora = new Set();
            const filas = [];
            (unido[t] || []).forEach((x, i) => {
              ahora.add(x.id);
              if (antes.has(x.id) && igual(antes.get(x.id), x) && !(CON_ORDEN.includes(t) && orden[t][x.id] == null)) return;
              filas.push({ id: x.id, datos: CON_ORDEN.includes(t) ? { ...x, _orden: i } : x, borrado: false });
              if (CON_ORDEN.includes(t)) orden[t][x.id] = i;
            });
            antes.forEach((x, id) => { if (!ahora.has(id)) filas.push({ id, datos: x, borrado: true }); });
            if (!filas.length) continue;
            this._poner("sincronizando");
            try { await subir(c, t, filas); }
            catch (e) { if (e.tipo === "conflicto") { conflicto = true; break; } throw e; }
          }
          if (conflicto) continue; // otra caja usó el mismo número de factura: traer, renumerar y reintentar
          this._base = { id: this._id(), uid: this.uid(), cursor, orden, datos: unido };
          await guardarBase(this._base);
          // si mientras tanto se hizo otra venta aquí, se conserva encima de lo unido
          const ahora = this._app.obtener();
          const final = igual(ahora, local) ? unido : fusionar(local, ahora, unido);
          if (!igual(final, ahora)) this._app.reemplazar(copia(final));
          if (!igual(final, unido)) this._otraVez = true;
          this.ultimo = new Date(); this._ultimaSync = Date.now();
          return this._poner("ok");
        }
        throw new ErrorNube("Muchos equipos guardando a la vez; se reintentará.", "servidor");
      } catch (e) {
        if (e.tipo === "sesion") return this._poner("desconectado", e.message);
        this._poner(e.tipo === "red" || navigator.onLine === false ? "sin_internet" : "error", e.message);
      } finally {
        this._corriendo = false;
        if (this._otraVez) { this._otraVez = false; this.programar(); }
      }
    }
  };

  raiz.CajaNube = nube;
})(typeof window !== "undefined" ? window : globalThis);
