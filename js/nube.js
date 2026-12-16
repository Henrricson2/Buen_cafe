/* =====================================================================
   Una sola base de datos para todos los equipos: una hoja de Google Sheets
   con un pequeño script (google-sheets/Codigo.gs) publicado como aplicación web.
   - Después de cada cambio la caja trae lo último de la hoja, une sus cambios
     con los de los demás equipos y lo vuelve a guardar (si dos equipos guardan
     al mismo tiempo, el script rechaza al segundo y este vuelve a unir: no se
     pierde nada).
   - Cada 15 segundos revisa si otro equipo cambió algo.
   - Cada equipo guarda una copia de trabajo para poder vender sin internet.
   ===================================================================== */
(function (raiz) {
  "use strict";

  // ---------------------------------------------------------------- configuración
  // La dirección del script de Google y la clave se guardan en cada equipo (no en el código,
  // porque el repositorio es público). Se ponen con el botón "Conectar" o abriendo el
  // "link para conectar otro equipo" que muestra Ajustes.
  const K_CONF = "buencafe_nube";
  const CADA_SEGUNDOS = 15;
  const COLECCIONES = ["categorias", "productos", "usuarios", "ventas", "cuentas", "turnos"];
  const leerJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  function conf() { return leerJSON(K_CONF); }
  // link de conexión: ...#nube=<base64 de {"url":..,"clave":..}>
  function confDeLink(texto) {
    texto = String(texto || "").trim();
    const m = texto.match(/#nube=([A-Za-z0-9_\-=]+)/);
    if (m) { try { const c = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))))); if (c.url && c.clave) return c; } catch (e) { } }
    return null;
  }
  function linkDeConf(c) {
    const b = btoa(unescape(encodeURIComponent(JSON.stringify({ url: c.url, clave: c.clave })))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const pagina = location.protocol.startsWith("http") ? location.origin + location.pathname : "https://henrricson2.github.io/Buen_cafe/";
    return pagina + "#nube=" + b;
  }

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

  // ================================================================ Google Apps Script
  class ErrorNube extends Error { constructor(msg, tipo) { super(msg); this.tipo = tipo; } }
  async function llamar(c, accion, extra) {
    let r;
    try {
      r = extra
        ? await fetch(c.url, { method: "POST", body: JSON.stringify({ accion, clave: c.clave, ...extra }) }) // text/plain: sin preflight
        : await fetch(c.url + (c.url.includes("?") ? "&" : "?") + new URLSearchParams({ accion, clave: c.clave, t: Date.now() }));
    } catch (e) { throw new ErrorNube("No hay conexión con Google", "red"); }
    let j; try { j = await r.json(); } catch (e) { throw new ErrorNube("La dirección del script no responde bien (¿está publicado como aplicación web para cualquier usuario?)", "config"); }
    if (j.error) throw new ErrorNube(j.error, j.error === "Clave incorrecta" ? "config" : "servidor");
    return j;
  }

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
  const guardarBase = (b) => idb("readwrite", (st) => (b ? st.put(b, "base") : st.delete("base")));

  // ================================================================ sincronización
  const nube = {
    fusionar, confDeLink,
    estado: "apagado", error: null, ultimo: null, alCambiar: null,
    _app: null, _base: null, _timer: null, _corriendo: false, _otraVez: false, _bucle: false,
    configurada() { return !!conf(); },
    disponible() { return true; },
    link() { const c = conf(); return c ? linkDeConf(c) : ""; },
    _poner(e, err) { this.estado = e; this.error = err || null; if (this.alCambiar) this.alCambiar(this); },
    _id() { const c = conf(); return c ? c.url + "|" + c.clave : ""; },

    // app: { obtener(): datos actuales, reemplazar(nuevos): pone los datos unidos en la caja }
    async iniciar(app) {
      this._app = app;
      const deLink = confDeLink(location.hash);
      if (deLink) { localStorage.setItem(K_CONF, JSON.stringify(deLink)); history.replaceState(null, "", location.pathname + location.search); }
      if (!this.configurada()) return this._poner("desconectado");
      const b = await leerBase();
      this._base = b && b.id === this._id() ? b : null;
      this._poner("conectando");
      this._arrancarBucle();
      await this.sincronizar();
    },
    _arrancarBucle() {
      if (this._bucle) return; this._bucle = true;
      setInterval(() => { if (document.visibilityState === "visible") this.sincronizar(); }, CADA_SEGUNDOS * 1000);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") this.sincronizar(); });
      addEventListener("online", () => this.sincronizar());
    },
    // texto: el link de conexión, o la dirección del script (y la clave aparte)
    async conectar(texto, clave) {
      let c = confDeLink(texto);
      if (!c) {
        const url = String(texto || "").trim();
        if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) throw new Error("Pega el link de conexión o la dirección del script (empieza por https://script.google.com/).");
        if (!clave) throw new Error("Escribe la clave del script.");
        c = { url, clave: String(clave).trim() };
      }
      await llamar(c, "version"); // comprueba que responde y que la clave es correcta
      localStorage.setItem(K_CONF, JSON.stringify(c));
      this._base = null; await guardarBase(null);
      this._poner("conectando");
      this._arrancarBucle();
      await this.sincronizar();
    },
    desconectar() { localStorage.removeItem(K_CONF); this._base = null; guardarBase(null); this._poner("desconectado"); },
    programar() {
      if (!this.configurada()) return;
      clearTimeout(this._timer); this._timer = setTimeout(() => this.sincronizar(), 1500);
    },

    async sincronizar() {
      const c = conf();
      if (!this._app || !c) return;
      if (this._corriendo) { this._otraVez = true; return; }
      this._corriendo = true;
      try {
        for (let intento = 0; intento < 5; intento++) {
          const { version } = await llamar(c, "version");
          const local = copia(this._app.obtener());
          const base = this._base;
          let remoto;
          if (base && base.version === version) remoto = base.datos;
          else { this._poner("sincronizando"); remoto = (await llamar(c, "leer")).datos || null; }
          const unido = fusionar(base && base.datos, local, remoto);
          let nueva = version;
          if (!igual(unido, remoto)) {
            this._poner("sincronizando");
            const j = await llamar(c, "guardar", { version, datos: unido });
            if (j.conflicto) continue; // otro equipo guardó primero: volver a unir
            nueva = j.version;
          }
          this._base = { id: this._id(), version: nueva, datos: unido };
          await guardarBase(this._base);
          // si mientras tanto se hizo otra venta aquí, se conserva encima de lo unido
          const ahora = this._app.obtener();
          const final = igual(ahora, local) ? unido : fusionar(local, ahora, unido);
          if (!igual(final, ahora)) this._app.reemplazar(copia(final));
          if (!igual(final, unido)) this._otraVez = true;
          this.ultimo = new Date();
          return this._poner("ok");
        }
        throw new ErrorNube("Muchos equipos guardando a la vez; se reintentará.", "servidor");
      } catch (e) {
        this._poner(e.tipo === "red" || navigator.onLine === false ? "sin_internet" : "error", e.message);
      } finally {
        this._corriendo = false;
        if (this._otraVez) { this._otraVez = false; this.programar(); }
      }
    }
  };

  raiz.CajaNube = nube;
})(typeof window !== "undefined" ? window : globalThis);
