# Base de datos PostgreSQL (Supabase)

La caja guarda todo en una base **PostgreSQL** en Supabase: el PC y los celulares ven las mismas ventas, turnos, empleados y menú.

## 1. Crear las tablas (una sola vez)

1. Entra a tu proyecto en https://supabase.com/dashboard.
2. Menú izquierdo **SQL Editor → New query**.
3. Pega todo el contenido de [`esquema.sql`](esquema.sql) y pulsa **Run**. Debe decir *Success*. (Se puede volver a ejecutar sin borrar datos.)

## 2. Crear la cuenta de la caja

Las tablas solo dejan entrar a esta cuenta; con la llave pública sola no se ve nada.

1. **Authentication → Users → Add user → Create new user**.
2. Escribe un correo (por ejemplo `caja@buencafe.co`, no tiene que existir) y una contraseña fuerte. Marca **Auto Confirm User**. Crear.
3. **Authentication → Sign In / Providers** (o *Providers → Email*): apaga **Allow new users to sign up** y guarda. Así nadie más puede crear cuentas.

## 3. Conectar la caja

1. En **Project Settings → API Keys** copia la llave **anon / publishable** (es pública, no la *service_role* / *secret*).
2. Abre la caja → botón **☁️ Conectar con la base de datos** (abajo a la izquierda).
3. Project URL (ya viene puesta), la llave del paso 1, el correo y la contraseña del paso 2 → **Conectar**. Las ventas que ya tenías en ese equipo se suben.
4. En **Ajustes** copia el **link para conectar otro equipo** y ábrelo en cada celular; solo pedirá la contraseña.

## Cómo funciona

- Cada cambio se guarda en ~2 segundos; los demás equipos lo ven en máximo 10 segundos.
- Sin internet se sigue vendiendo y todo sube al volver la conexión. Si dos cajas crean la misma factura sin internet, la segunda toma el siguiente número.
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
