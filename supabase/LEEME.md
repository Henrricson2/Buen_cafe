# Base de datos PostgreSQL (Supabase)

La caja guarda todo en una base **PostgreSQL** en Supabase: el PC y los celulares ven las mismas ventas, turnos, empleados y menú.

## 1. Crear las tablas (una sola vez)

1. Entra a tu proyecto en https://supabase.com/dashboard.
2. Menú izquierdo **SQL Editor → New query**.
3. Pega todo el contenido de [`esquema.sql`](esquema.sql) y pulsa **Run**. Debe decir *Success*. (Se puede volver a ejecutar sin borrar datos.)

## 2. Conectar cada equipo (obligatorio)

La caja ya no guarda nada por su cuenta en el navegador: al abrirla pide conectarse a la base de datos.

1. Abre la caja (https://henrricson2.github.io/Buen_cafe/ o el .bat).
2. **La primera vez**: escribe un correo **real** y una contraseña (mínimo 6) y pulsa **Crear la cuenta de la caja**. Si Supabase envía un correo de confirmación, ábrelo y confirma. Solo se puede crear esta única cuenta.
3. En cada equipo (PC, celulares): escribe ese correo y contraseña y pulsa **Conectar**. Se hace una sola vez por equipo.
4. Después aparece el ingreso normal de la caja. El primer empleado registrado en la base queda como **Administrador**; los demás quedan pendientes hasta que él los apruebe.

## Cómo funciona

- Cada cambio se sube en menos de un segundo y la base avisa **al instante** a los demás equipos conectados (Supabase Realtime), que lo traen enseguida. Si el aviso no llega (internet inestable), cada equipo revisa igual cada 10 segundos.
- Sin internet se sigue vendiendo y todo sube al volver la conexión. Si dos cajas crean la misma factura sin internet, la segunda toma el siguiente número.
- **Reglas de la base**: claves primarias en todas las tablas; claves foráneas (producto → categoría, venta → turno y empleado, turno → empleado, línea de venta → venta y producto); restricciones que rechazan precios o totales negativos, cantidades menores a 1, nombres vacíos y estados o roles que la caja no usa. Nada se borra de verdad: lo quitado queda con `borrado = true`. Los enlaces solo se llenan si el registro existe, así una venta nunca se rechaza por un enlace roto.
- Cada tabla guarda el registro completo en `datos` (jsonb) y PostgreSQL llena solo las columnas para consultar (`fecha`, `total`, `empleado`, `metodo_pago`, …) y la tabla `venta_items`.

## Consultas

En **SQL Editor** (o **Table Editor**) usa las vistas: `v_resumen_diario`, `v_ventas_por_mes`, `v_ventas_por_empleado`, `v_ventas_por_hora`, `v_ventas_por_dia_semana`, `v_productos_mas_vendidos`, `v_ventas_por_categoria`, `v_detalle_ventas`, `v_cuadre_turnos`, `v_ventas_anuladas`, `v_menu`, `v_empleados`. Ejemplos:

```sql
select * from v_resumen_diario where fecha >= '2026-12-01';
select producto, sum(cantidad) unidades, sum(subtotal) total
from v_detalle_ventas where fecha between '2026-12-01' and '2026-12-31'
group by producto order by unidades desc limit 10;
select * from v_cuadre_turnos where resultado in ('falta', 'sobra');
```

En SQL Editor no se aplican las restricciones de la cuenta de la caja: no edites ni borres filas a mano, cámbialas desde la caja.
