# Caja registradora · La Casa del Buen Café

## Cómo abrirla
1. Abre la carpeta `caja-buen-cafe`.
2. Haz doble clic en **Abrir caja.bat** (o directamente en `index.html`).
3. Se abre en el navegador (Chrome o Edge). No necesita instalar nada ni internet.

Consejo: usa siempre el **mismo navegador en el mismo computador**, porque ahí quedan guardados los datos. Puedes crear un acceso directo de `Abrir caja.bat` en el escritorio.

## Primera vez
- La primera persona que se registra queda como **Administrador** (el dueño).
- Al entrar te pide abrir el **turno** con la base de efectivo.

## Empleados
- Cada empleado se registra con su nombre, usuario y contraseña desde "Regístrate aquí".
- La cuenta queda **pendiente** hasta que el administrador la apruebe en la pestaña **Empleados** (también puede crearlas él directamente).
- Cada venta queda guardada con el nombre del empleado que la hizo.

## Vender
- Toca la categoría y el producto. Si tiene opciones (Caliente/Frío, sabor, etc.) te las pregunta.
- **Guardar cuenta**: deja una mesa abierta para cobrar después.
- **Cobrar**: eliges Efectivo, Nequi, Daviplata, Tarjeta, Transferencia o Bancolombia QR. En efectivo calcula el cambio.
- Puedes imprimir el recibo.

## Fin del día
- En **Mi turno** cuentas el efectivo y la caja te dice si sobra o falta.
- En **Reportes** (administrador) ves ventas por empleado, por método de pago, productos más vendidos, por día y por hora. Se puede exportar a Excel.

## Respaldos (importante)
Los datos se guardan dentro del navegador de este computador. En **Ajustes → Descargar respaldo** guarda una copia (archivo .json) y muévela a esta carpeta de OneDrive. Si cambias de computador o borras el historial del navegador, usa **Restaurar desde respaldo**.

## Una sola base de datos para todos los equipos (PostgreSQL)
La caja puede usar una base PostgreSQL en Supabase para que el PC y los celulares compartan las mismas ventas. Pasos en [supabase/LEEME.md](supabase/LEEME.md); luego se conecta con el botón **☁️ Conectar con la base de datos**.

## Base de datos para consultas (.db)
En **Ajustes → Elegir dónde guardar buen_cafe.db** (Chrome o Edge en el computador) la caja mantiene un archivo SQLite actualizado solo en tu carpeta de OneDrive después de cada venta. También puedes usar **Descargar base de datos (.db)**. El archivo trae todas las ventas, turnos, empleados y el menú, listo para consultas e informes (por ejemplo con DB Browser for SQLite). Ver [base-de-datos/LEEME.md](base-de-datos/LEEME.md) y las consultas de ejemplo en `base-de-datos/consultas_ejemplo.sql`.

## Cambiar precios
Pestaña **Menú** (administrador). Los cambios se guardan solos.

Las fotos están en `img/productos/` y se buscan por el nombre del producto en `js/fotos.js`. Si cambias el nombre de un producto o creas uno nuevo, muestra el ícono de su categoría hasta que se agregue ahí. Para reemplazar una foto por una propia, guarda la nueva con el mismo nombre de archivo y sube el número de versión en `sw.js`.

## En el celular
La caja se adapta sola a la pantalla del celular: las pestañas quedan abajo y el pedido se abre con el botón verde "Ver pedido".
Para abrirla en el celular entra a **https://henrricson2.github.io/Buen_cafe/** (publicada con GitHub Pages). Desde Chrome (Android) o Safari (iPhone) se puede "Agregar a pantalla de inicio" y queda como una app con el logo, que funciona sin internet.
Para que el celular y el PC vean las mismas ventas, conéctalos a la base de datos PostgreSQL (ver arriba). Sin eso, cada dispositivo guarda sus propios datos.

## Imprimir recibos (papel térmico)
En **Ajustes → Papel de la impresora** elige **Rollo térmico 80 mm** o **58 mm**. El recibo sale del ancho del rollo y del largo justo.
La primera vez, en la ventana de impresión:
1. En **Destino** elige tu impresora térmica (no "Guardar como PDF" ni la impresora de hojas).
2. En **Más opciones**: Márgenes **Ninguno**, Escala **Predeterminada (100%)** y quita la marca de **Encabezados y pies de página**.
Chrome y Edge recuerdan esa configuración para las siguientes impresiones.
