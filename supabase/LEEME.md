# Base de datos PostgreSQL (Supabase)

La caja guarda todo en una base **PostgreSQL** en Supabase: el PC y los celulares ven las mismas ventas, turnos, empleados y menú.

## 1. Crear las tablas (una sola vez)

1. Entra a tu proyecto en https://supabase.com/dashboard.
2. Menú izquierdo **SQL Editor → New query**.
3. Pega todo el contenido de [`esquema.sql`](esquema.sql) y pulsa **Run**. Debe decir *Success*. (Se puede volver a ejecutar sin borrar datos.)

## 2. Cuentas: cada persona con su correo

Ya no hay una "cuenta de la caja" compartida ni pantalla para conectar el equipo. Cada persona entra con **su propio correo y contraseña** (Supabase → Authentication → Users).

1. Abre la caja (https://henrricson2.github.io/Buen_cafe/) en cualquier PC o celular.
2. **Regístrate aquí**: nombre, correo y contraseña (mínimo 6).
   - La **primera persona** que se registra queda como **Administrador**.
   - Las demás quedan **pendientes**: no ven ni guardan nada hasta que un administrador las apruebe en la pestaña **Empleados**.
3. Si Supabase tiene encendido *Confirm email*, a cada persona le llega un correo para confirmar antes de entrar. Para no depender de esos correos (Supabase gratis manda pocos por hora): **Authentication → Sign In / Providers → Email → apaga "Confirm email"**. Es seguro porque igual el administrador debe aprobar a cada persona.
4. **Salir** cierra la sesión del equipo (útil en un PC compartido). Si no sales, el equipo recuerda la sesión.
5. **¿Olvidaste tu contraseña?** (pantalla de ingreso): la persona escribe su correo, le llega un enlace y al abrirlo pone una contraseña nueva. Para que funcione hay que configurar una vez en Supabase:
   - **Authentication → URL Configuration → Site URL**: `https://henrricson2.github.io/Buen_cafe/` (viene como `http://localhost:3000`, y con ese valor los enlaces de los correos abren una página que no existe).
   - **Authentication → Emails → SMTP Settings**: recomendado, poner un servicio de correo propio. El que trae Supabase es de prueba: manda muy pocos correos por hora y, según su documentación, puede rechazar direcciones que no sean del equipo del proyecto.

La base es la que decide quién es administrador y quién puede ver datos (políticas RLS al final de `esquema.sql`): aunque alguien modifique la app en su navegador, una cuenta pendiente o desactivada no puede leer ni escribir nada, y solo un administrador puede aprobar o cambiar roles.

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

En SQL Editor no se aplican las restricciones de las cuentas: no edites ni borres filas a mano, cámbialas desde la caja.
