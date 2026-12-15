/* =====================================================================
   Una sola base de datos para todos los equipos: el archivo buen_cafe.db
   en el OneDrive del negocio.
   - Cada equipo inicia sesión una vez con la cuenta Microsoft dueña del archivo.
   - Después de cada cambio la caja baja el archivo, une sus cambios con los
     de los demás equipos y lo vuelve a subir (si dos equipos suben al mismo
     tiempo, OneDrive rechaza al segundo y este vuelve a unir: no se pierde nada).
   - Cada 15 segundos revisa si otro equipo cambió el archivo.
   - Cada equipo guarda una copia de trabajo para poder vender sin internet.
   ===================================================================== */
(function (raiz) {
  "use strict";

  // ---------------------------------------------------------------- configuración
  const CONFIG = {
    // "Application (client) ID" del registro en portal.azure.com (App registrations)
    clientId: "",
    // Link compartido del archivo buen_cafe.db en OneDrive
    archivo: "https://1drv.ms/u/c/6726efa783f2e799/IQCZeYsRZlyCTISXRBqR90_FAb3zTnXnbiTkb-jARIDXzJ4?e=TkMWlO",
    autoridad: "https://login.microsoftonline.com/consumers/oauth2/v2.0",
    permisos: "offline_access Files.ReadWrite.All",
    cadaSegundos: 15
  };
  // (se puede poner en un equipo sin publicar una versión nueva: localStorage "buencafe_nube_clientid")
  try { CONFIG.clientId = localStorage.getItem("buencafe_nube_clientid") || CONFIG.clientId; } catch (e) { }
  const GRAPH = "https://graph.microsoft.com/v1.0";
  const K_TOKEN = "buencafe_nube_token", K_PKCE = "buencafe_nube_pkce", K_ITEM = "buencafe_nube_item";
  const COLECCIONES = ["categorias", "productos", "usuarios", "ventas", "cuentas", "turnos"];

  const copia = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // ================================================================ unir cambios (3 vías)
  // base: lo último que este equipo sincronizó · local: lo que tiene ahora · remoto: lo que hay en OneDrive.
  // Lo que este equipo cambió desde la base se aplica sobre lo remoto; lo demás queda como está en OneDrive.
  function fusionar(base, local, remoto) {
    if (!remoto) return copia(local);
    const r = copia(remoto);
    if (!base) {
      // Equipo que se conecta por primera vez: manda el OneDrive (menú, precios, ajustes),
      // pero se suben las ventas, turnos, cuentas y empleados que solo existían aquí.
      ["ventas", "turnos", "cuentas", "usuarios"].forEach((c) => {
        const ids = new Set((r[c] || []).map((x) => x.id));
        (local[c] || []).forEach((x) => {
          if (ids.has(x.id)) return;
          if (c === "usuarios" && r.usuarios.some((u) => u.usuario === x.usuario)) return; // ya existe con ese usuario
          r[c].push(copia(x));
        });
      });
      return renumerar(r, new Set((local.ventas || []).map((v) => v.id)));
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

  // ================================================================ inicio de sesión Microsoft (PKCE, sin librerías)
  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const azar = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
  const redireccion = () => location.origin + location.pathname.replace(/index\.html$/, "");
  const leerJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

  async function iniciarSesion() {
    const verificador = azar(48), estado = azar(16);
    const reto = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verificador)));
    sessionStorage.setItem(K_PKCE, JSON.stringify({ verificador, estado }));
    const q = new URLSearchParams({
      client_id: CONFIG.clientId, response_type: "code", redirect_uri: redireccion(), response_mode: "query",
      scope: CONFIG.permisos, state: estado, code_challenge: reto, code_challenge_method: "S256", prompt: "select_account"
    });
    location.assign(CONFIG.autoridad + "/authorize?" + q);
  }
  async function pedirToken(cuerpo) {
    const r = await fetch(CONFIG.autoridad + "/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: CONFIG.clientId, scope: CONFIG.permisos, ...cuerpo }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error_description || j.error || "No se pudo iniciar sesión");
    const t = { acceso: j.access_token, renovar: j.refresh_token, vence: Date.now() + (j.expires_in - 120) * 1000 };
    localStorage.setItem(K_TOKEN, JSON.stringify(t));
    return t;
  }
  // Al volver de la página de Microsoft con ?code=...
  async function completarRegreso() {
    const p = new URLSearchParams(location.search);
    if (!p.has("code") && !p.has("error")) return;
    const pk = JSON.parse(sessionStorage.getItem(K_PKCE) || "null");
    history.replaceState(null, "", redireccion());
    sessionStorage.removeItem(K_PKCE);
    if (p.has("error")) throw new Error(p.get("error_description") || p.get("error"));
    if (!pk || pk.estado !== p.get("state")) throw new Error("La respuesta de Microsoft no coincide. Intenta de nuevo.");
    await pedirToken({ grant_type: "authorization_code", code: p.get("code"), redirect_uri: redireccion(), code_verifier: pk.verificador });
  }
  async function token() {
    const t = leerJSON(K_TOKEN);
    if (!t) return null;
    if (t.vence > Date.now()) return t.acceso;
    if (!t.renovar) return null;
    try { return (await pedirToken({ grant_type: "refresh_token", refresh_token: t.renovar })).acceso; }
    catch (e) { localStorage.removeItem(K_TOKEN); return null; }
  }

  // ================================================================ OneDrive (Microsoft Graph)
  class ErrorNube extends Error { constructor(msg, status) { super(msg); this.status = status; } }
  async function graph(ruta, opciones = {}) {
    const tk = await token();
    if (!tk) throw new ErrorNube("Sin sesión", 401);
    const r = await fetch(ruta.startsWith("http") ? ruta : GRAPH + ruta, { ...opciones, headers: { Authorization: "Bearer " + tk, ...(opciones.headers || {}) } });
    if (r.status === 401) localStorage.removeItem(K_TOKEN);
    if (!r.ok) {
      let m = r.status + ""; try { const j = await r.json(); m = (j.error && j.error.message) || m; } catch (e) { }
      throw new ErrorNube(m, r.status);
    }
    return r;
  }
  async function ubicarArchivo() {
    let it = leerJSON(K_ITEM);
    if (it && it.link === CONFIG.archivo) return it;
    const id = "u!" + btoa(unescape(encodeURIComponent(CONFIG.archivo))).replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");
    const j = await (await graph(`/shares/${id}/driveItem?$select=id,name,parentReference`)).json();
    it = { link: CONFIG.archivo, drive: j.parentReference.driveId, item: j.id, nombre: j.name };
    localStorage.setItem(K_ITEM, JSON.stringify(it));
    return it;
  }
  const rutaItem = (it) => `/drives/${it.drive}/items/${it.item}`;

  // ================================================================ copia base (IndexedDB, para no llenar el navegador)
  function idb(modo, fn) {
    return new Promise((ok, mal) => {
      const r = indexedDB.open("buencafe_nube", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onerror = () => mal(r.error);
      r.onsuccess = () => {
        const tx = r.result.transaction("kv", modo); const q = fn(tx.objectStore("kv"));
        tx.oncomplete = () => { r.result.close(); ok(q && q.result); }; tx.onerror = () => mal(tx.error);
      };
    });
  }
  const leerBase = () => idb("readonly", (st) => st.get("base")).catch(() => null);
  const guardarBase = (b) => idb("readwrite", (st) => st.put(b, "base"));

  // ================================================================ sincronización
  const nube = {
    CONFIG, fusionar,
    estado: "apagado", error: null, ultimo: null, alCambiar: null,
    _app: null, _base: null, _timer: null, _corriendo: false, _otraVez: false,
    configurada() { return !!(CONFIG.clientId && CONFIG.archivo); },
    disponible() { return location.protocol.startsWith("http"); },
    conectada() { return !!leerJSON(K_TOKEN); },
    _poner(e, err) { this.estado = e; this.error = err || null; if (this.alCambiar) this.alCambiar(this); },

    // app: { obtener(): datos actuales, reemplazar(nuevos): pone los datos unidos en la caja }
    async iniciar(app) {
      this._app = app;
      if (!this.configurada() || !this.disponible()) return this._poner("apagado");
      try { await completarRegreso(); } catch (e) { this._poner("error", e.message); }
      const b = await leerBase();
      this._base = b && b.link === CONFIG.archivo ? b : null;
      if (!this.conectada()) return this._poner("desconectado", this.error);
      this._poner("conectando");
      await this.sincronizar();
      setInterval(() => { if (document.visibilityState === "visible") this.sincronizar(); }, CONFIG.cadaSegundos * 1000);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") this.sincronizar(); });
      addEventListener("online", () => this.sincronizar());
    },
    conectar() { return iniciarSesion(); },
    desconectar() { localStorage.removeItem(K_TOKEN); this._poner("desconectado"); },
    programar() {
      if (this.estado === "apagado" || this.estado === "desconectado") return;
      clearTimeout(this._timer); this._timer = setTimeout(() => this.sincronizar(), 1500);
    },

    async sincronizar() {
      if (!this._app || this.estado === "apagado") return;
      if (this._corriendo) { this._otraVez = true; return; }
      this._corriendo = true;
      try {
        for (let intento = 0; intento < 4; intento++) {
          const it = await ubicarArchivo();
          const meta = await (await graph(rutaItem(it) + "?$select=eTag,size")).json();
          const local = copia(this._app.obtener());
          const base = this._base;
          let remoto;
          if (base && base.etag === meta.eTag) remoto = base.datos;
          else {
            this._poner("sincronizando");
            const bytes = new Uint8Array(await (await graph(rutaItem(it) + "/content")).arrayBuffer());
            remoto = await BaseDatosCaja.leerModeloDe(bytes);
          }
          const unido = fusionar(base && base.datos, local, remoto);
          let etag = meta.eTag;
          if (!igual(unido, remoto)) {
            this._poner("sincronizando");
            const bytes = await BaseDatosCaja.exportarSQLite(unido, { conModelo: true });
            try {
              const j = await (await graph(rutaItem(it) + "/content", { method: "PUT", headers: { "If-Match": meta.eTag, "Content-Type": "application/octet-stream" }, body: bytes })).json();
              etag = j.eTag;
            } catch (e) {
              if (e.status === 412 || e.status === 409) continue; // otro equipo subió primero: volver a unir
              throw e;
            }
          }
          this._base = { link: CONFIG.archivo, etag, datos: unido };
          await guardarBase(this._base);
          // si mientras tanto se hizo otra venta aquí, se conserva encima de lo unido
          const ahora = this._app.obtener();
          const final = igual(ahora, local) ? unido : fusionar(local, ahora, unido);
          if (!igual(final, ahora)) this._app.reemplazar(copia(final));
          if (!igual(final, unido)) this._otraVez = true;
          this.ultimo = new Date();
          return this._poner("ok");
        }
        throw new Error("Muchos equipos guardando a la vez; se reintentará.");
      } catch (e) {
        if (e.status === 401) return this._poner("desconectado", "La sesión de Microsoft venció. Vuelve a conectar.");
        this._poner(navigator.onLine === false ? "sin_internet" : "error", e.message);
      } finally {
        this._corriendo = false;
        if (this._otraVez) { this._otraVez = false; this.programar(); }
      }
    }
  };

  raiz.CajaNube = nube;
})(typeof window !== "undefined" ? window : globalThis);
