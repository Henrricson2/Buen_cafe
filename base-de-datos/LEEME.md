# Base de datos SQLite (.db) de la caja

La caja sigue guardando todo en el navegador (así funciona sin internet). Cuando quieras **hacer consultas e informes**, tienes dos opciones:

## Base compartida en OneDrive (todos los equipos)

La caja puede usar **un solo archivo `buen_cafe.db` en tu OneDrive** para el PC y los celulares:

- Ábrela desde **https://henrricson2.github.io/Buen_cafe/** (no desde el .bat, porque Microsoft solo permite iniciar sesión desde una dirección web).
- Pulsa el botón **☁️ Conectar con OneDrive** (abajo a la izquierda) e inicia sesión con la cuenta Microsoft dueña del archivo. Se hace una vez por equipo.
- Cada venta o cambio se sube en ~2 segundos y los demás equipos lo reciben en máximo 15 segundos.
- Si dos equipos guardan al mismo tiempo, la caja une los cambios de ambos; si dos facturas salen con el mismo número sin internet, la segunda toma el siguiente número.
- Sin internet se sigue vendiendo; las ventas suben solas al volver la conexión.
- El archivo de OneDrive incluye la tabla `caja_datos` con los datos completos de la caja (también las contraseñas cifradas de los empleados) para que los otros equipos puedan cargarlos. Comparte ese archivo solo con quien deba administrar la caja.

Requiere el *Application (client) ID* de Microsoft configurado en `js/nube.js`.

## Opción A · Archivo .db automático en una carpeta (un solo computador)

Funciona en el **computador** con **Chrome o Edge**.

1. Entra como administrador → **Ajustes** → **📁 Elegir dónde guardar buen_cafe.db**.
2. Elige tu carpeta de OneDrive (por ejemplo `Documentos › Buen_cafe › base-de-datos`) y pulsa Guardar. Si Chrome pregunta, elige **Permitir en cada visita**.
3. Listo: después de cada venta, turno o cambio de precios la caja reescribe el archivo en un par de segundos y OneDrive lo sube a la nube solo.

Si al abrir la caja otro día aparece el botón verde **Reactivar guardado automático**, tócalo una vez (Chrome pide confirmar el permiso). Las ventas hechas en el celular no llegan a ese archivo mientras no haya sincronización entre dispositivos.

## Opción B · Descargarla a mano

1. Entra como administrador → **Ajustes** → **🗄️ Descargar base de datos (.db)**.
2. Se descarga `buen_cafe_AAAA-MM-DD_HHMM.db` con todo: menú, empleados, turnos, ventas, productos vendidos y cuentas abiertas. (Las contraseñas no se incluyen.)
3. Ábrela con **DB Browser for SQLite** (gratis: https://sqlitebrowser.org/dl/). También sirve DBeaver, Python, Power BI o Excel (con conector ODBC de SQLite).
4. En la pestaña **Ejecutar SQL** pega una de las consultas de [`consultas_ejemplo.sql`](consultas_ejemplo.sql).

Cada descarga es una foto completa del momento: para ver datos nuevos, vuelve a descargarla. Para **restaurar** la caja se sigue usando el respaldo `.json`.

## Tablas

| Tabla | Qué guarda |
|---|---|
| `ventas` | Una fila por factura: número, fecha y hora local, mes, hora, día de la semana, empleado, turno, cliente, total, método de pago, efectivo recibido, cambio, estado (`ok` / `anulada`). |
| `venta_items` | Cada producto de cada factura: producto, opción (sabor, tamaño…), cantidad, precio unitario, subtotal y categoría. |
| `turnos` | Apertura, cierre, base, vendido, esperado, contado y diferencia de cada turno. |
| `empleados` | Nombre, usuario, rol y estado. |
| `productos`, `producto_opciones`, `categorias` | El menú con sus precios y opciones. |
| `cuentas_abiertas`, `cuenta_items` | Mesas guardadas sin cobrar al momento de exportar. |
| `negocio`, `info` | Datos del recibo y fecha de exportación. |

Las fechas están en **hora local** como texto `'AAAA-MM-DD HH:MM:SS'`, y además hay columnas `fecha`, `mes`, `hora` y `dia_semana` listas para agrupar. Los valores son pesos enteros.

## Vistas (consultas ya hechas)

Úsalas como si fueran tablas, por ejemplo `SELECT * FROM v_resumen_diario WHERE fecha >= '2026-12-01';`. Todas excluyen las ventas anuladas.

| Vista | Para qué |
|---|---|
| `v_resumen_diario` | Un renglón por día con total y cada método de pago en su columna. |
| `v_ventas_por_dia`, `v_ventas_por_mes` | Facturas, total y ticket promedio. |
| `v_ventas_por_metodo`, `v_ventas_por_empleado` | Por día. |
| `v_ventas_por_hora`, `v_ventas_por_dia_semana` | Horas pico y mejores días (con promedio por día). |
| `v_productos_mas_vendidos`, `v_productos_por_opcion`, `v_ventas_por_categoria` | Qué se vende. |
| `v_productos_sin_ventas` | Productos activos que nunca se han vendido. |
| `v_detalle_ventas` | Cada producto vendido con fecha, empleado, método y categoría: la base para cualquier consulta por período. |
| `v_cuadre_turnos` | Resultado de cada turno: cuadra, sobra o falta. |
| `v_ventas_anuladas` | Facturas anuladas, motivo y quién las anuló. |
| `v_menu` | Menú con el precio final de cada opción. |

Hay índices por fecha, mes, empleado, método de pago y turno, así que las consultas por período son rápidas aunque haya años de ventas.

El esquema completo está en [`esquema.sql`](esquema.sql) (se genera desde `js/base-datos.js`).
