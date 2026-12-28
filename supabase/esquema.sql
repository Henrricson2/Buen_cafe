-- =====================================================================
-- Caja · La Casa del Buen Café — base de datos PostgreSQL (Supabase)
-- Pega todo este archivo en Supabase → SQL Editor → New query → Run.
-- Se puede volver a ejecutar: no borra datos.
--
-- Cómo funciona: la caja guarda cada registro tal como lo usa la app en la
-- columna `datos` (jsonb) y PostgreSQL llena solo las columnas normales
-- (fecha, total, empleado, …) y la tabla venta_items, para consultar con SQL.
-- =====================================================================

-- ------------------------------------------------------------ utilidades
create or replace function public.caja_fecha_local(iso text)
returns timestamp language sql stable as
$$ select (iso::timestamptz at time zone 'America/Bogota') $$;

create or replace function public.caja_tocar() returns trigger language plpgsql as $$
begin
  new.actualizado := clock_timestamp();
  return new;
end $$;

-- ------------------------------------------------------------ negocio (una sola fila)
create table if not exists public.negocio (
  id          text primary key default 'negocio' check (id = 'negocio'),
  datos       jsonb not null default '{}'::jsonb,
  borrado     boolean not null default false,
  actualizado timestamptz not null default clock_timestamp(),
  nombre      text, nit text, direccion text, telefono text
);
create or replace function public.caja_negocio_llenar() returns trigger language plpgsql as $$
begin
  new.nombre := new.datos->>'nombre'; new.nit := new.datos->>'nit';
  new.direccion := new.datos->>'direccion'; new.telefono := new.datos->>'telefono';
  return new;
end $$;

-- ------------------------------------------------------------ menú
create table if not exists public.categorias (
  id          text primary key,
  datos       jsonb not null,
  borrado     boolean not null default false,
  actualizado timestamptz not null default clock_timestamp(),
  nombre      text, icono text, orden integer
);
create or replace function public.caja_categorias_llenar() returns trigger language plpgsql as $$
begin
  new.nombre := new.datos->>'nombre'; new.icono := new.datos->>'icono';
  new.orden := nullif(new.datos->>'_orden', '')::int;
  return new;
end $$;

create table if not exists public.productos (
  id           text primary key,
  datos        jsonb not null,
  borrado      boolean not null default false,
  actualizado  timestamptz not null default clock_timestamp(),
  categoria_id text, nombre text, precio integer, activo boolean, opciones jsonb
);
create index if not exists ix_productos_categoria on public.productos(categoria_id);
create or replace function public.caja_productos_llenar() returns trigger language plpgsql as $$
begin
  new.categoria_id := new.datos->>'cat'; new.nombre := new.datos->>'nombre';
  new.precio := coalesce((new.datos->>'precio')::numeric, 0)::int;
  new.activo := coalesce((new.datos->>'activo')::boolean, true);
  new.opciones := coalesce(new.datos->'opciones', '[]'::jsonb);
  return new;
end $$;

-- ------------------------------------------------------------ empleados (la clave cifrada queda solo en datos)
create table if not exists public.usuarios (
  id          text primary key,
  datos       jsonb not null,
  borrado     boolean not null default false,
  actualizado timestamptz not null default clock_timestamp(),
  nombre text, usuario text, rol text, estado text, creado timestamp
);
create or replace function public.caja_usuarios_llenar() returns trigger language plpgsql as $$
begin
  new.nombre := new.datos->>'nombre'; new.usuario := new.datos->>'usuario';
  new.rol := new.datos->>'rol'; new.estado := new.datos->>'estado';
  new.creado := public.caja_fecha_local(new.datos->>'creado');
  return new;
end $$;

-- ------------------------------------------------------------ turnos
create table if not exists public.turnos (
  id          text primary key,
  datos       jsonb not null,
  borrado     boolean not null default false,
  actualizado timestamptz not null default clock_timestamp(),
  empleado_id text, empleado text, apertura timestamp, cierre timestamp, fecha date,
  base integer, vendido integer, esperado integer, contado integer, diferencia integer, observaciones text
);
create index if not exists ix_turnos_fecha on public.turnos(fecha);
create or replace function public.caja_turnos_llenar() returns trigger language plpgsql as $$
begin
  new.empleado_id := new.datos->>'usuarioId'; new.empleado := new.datos->>'usuarioNombre';
  new.apertura := public.caja_fecha_local(new.datos->>'apertura');
  new.cierre := public.caja_fecha_local(new.datos->>'cierre');
  new.fecha := new.apertura::date;
  new.base := coalesce((new.datos->>'base')::numeric, 0)::int;
  new.vendido := (new.datos->>'vendido')::numeric::int; new.esperado := (new.datos->>'esperado')::numeric::int;
  new.contado := (new.datos->>'contado')::numeric::int; new.diferencia := (new.datos->>'diferencia')::numeric::int;
  new.observaciones := nullif(new.datos->>'obs', '');
  return new;
end $$;

-- ------------------------------------------------------------ ventas
create table if not exists public.ventas (
  id          text primary key,
  datos       jsonb not null,
  borrado     boolean not null default false,
  actualizado timestamptz not null default clock_timestamp(),
  numero integer, fecha_hora timestamp, fecha date, mes text, hora integer, dia_semana text,
  empleado_id text, empleado text, turno_id text, cliente text,
  total integer, metodo_pago text, recibido integer, cambio integer, nota text,
  estado text, motivo_anulacion text, anulada_por text
);
create unique index if not exists ux_ventas_numero on public.ventas(numero) where not borrado;
create index if not exists ix_ventas_fecha on public.ventas(fecha) where not borrado and estado = 'ok';
create index if not exists ix_ventas_empleado on public.ventas(empleado_id, fecha);
create index if not exists ix_ventas_metodo on public.ventas(metodo_pago, fecha);
create index if not exists ix_ventas_turno on public.ventas(turno_id);
create or replace function public.caja_ventas_llenar() returns trigger language plpgsql as $$
begin
  new.numero := (new.datos->>'numero')::int;
  new.fecha_hora := public.caja_fecha_local(new.datos->>'fecha');
  new.fecha := new.fecha_hora::date;
  new.mes := to_char(new.fecha_hora, 'YYYY-MM');
  new.hora := extract(hour from new.fecha_hora)::int;
  new.dia_semana := (array['domingo','lunes','martes','miércoles','jueves','viernes','sábado'])[extract(dow from new.fecha_hora)::int + 1];
  new.empleado_id := new.datos->>'usuarioId'; new.empleado := new.datos->>'usuarioNombre';
  new.turno_id := new.datos->>'turnoId'; new.cliente := nullif(new.datos->>'cliente', '');
  new.total := coalesce((new.datos->>'total')::numeric, 0)::int;
  new.metodo_pago := new.datos->>'metodo';
  new.recibido := (new.datos->>'recibido')::numeric::int; new.cambio := (new.datos->>'cambio')::numeric::int;
  new.nota := nullif(new.datos->>'nota', '');
  new.estado := coalesce(new.datos->>'estado', 'ok');
  new.motivo_anulacion := new.datos->>'motivo'; new.anulada_por := new.datos->>'anuladaPor';
  return new;
end $$;

create table if not exists public.venta_items (
  id              bigint generated always as identity primary key,
  venta_id        text not null references public.ventas(id) on delete cascade,
  linea           integer not null,
  producto_id     text,
  producto        text not null,
  opcion          text,
  cantidad        integer not null,
  precio_unitario integer not null,
  subtotal        integer generated always as (cantidad * precio_unitario) stored,
  unique (venta_id, linea)
);
create index if not exists ix_items_producto on public.venta_items(producto_id);
create or replace function public.caja_ventas_items() returns trigger language plpgsql
  security definer set search_path = public as $$
begin
  delete from public.venta_items where venta_id = new.id;
  if not new.borrado then
    insert into public.venta_items (venta_id, linea, producto_id, producto, opcion, cantidad, precio_unitario)
    select new.id, ord::int, it->>'pid', coalesce(it->>'nombre', ''), nullif(it->>'opcion', ''),
           greatest(coalesce((it->>'cant')::numeric, 1), 1)::int, coalesce((it->>'precio')::numeric, 0)::int
    from jsonb_array_elements(coalesce(new.datos->'items', '[]'::jsonb)) with ordinality as x(it, ord);
  end if;
  return null;
end $$;

-- ------------------------------------------------------------ cuentas abiertas (mesas sin cobrar)
create table if not exists public.cuentas (
  id          text primary key,
  datos       jsonb not null,
  borrado     boolean not null default false,
  actualizado timestamptz not null default clock_timestamp(),
  cliente text, empleado text, creada timestamp, total integer
);
create or replace function public.caja_cuentas_llenar() returns trigger language plpgsql as $$
begin
  new.cliente := new.datos->>'cliente'; new.empleado := new.datos->>'usuarioNombre';
  new.creada := public.caja_fecha_local(new.datos->>'creada');
  new.total := (select coalesce(sum((it->>'precio')::numeric * (it->>'cant')::numeric), 0)::int
                from jsonb_array_elements(coalesce(new.datos->'items', '[]'::jsonb)) it);
  return new;
end $$;

-- ------------------------------------------------------------ disparadores
do $$
declare t text;
begin
  foreach t in array array['negocio','categorias','productos','usuarios','turnos','ventas','cuentas'] loop
    execute format('drop trigger if exists %I on public.%I', 'a_tocar_' || t, t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.caja_tocar()', 'a_tocar_' || t, t);
    execute format('drop trigger if exists %I on public.%I', 'b_llenar_' || t, t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.%I()', 'b_llenar_' || t, t, 'caja_' || t || '_llenar');
    execute format('create index if not exists %I on public.%I(actualizado)', 'ix_' || t || '_actualizado', t);
  end loop;
end $$;
drop trigger if exists c_items on public.ventas;
create trigger c_items after insert or update of datos, borrado on public.ventas for each row execute function public.caja_ventas_items();

-- ------------------------------------------------------------ seguridad
-- Solo la cuenta de la caja (usuario de Supabase Auth) puede leer y escribir.
-- Con la llave pública (anon) sola no se ve nada.
do $$
declare t text;
begin
  foreach t in array array['negocio','categorias','productos','usuarios','turnos','ventas','cuentas','venta_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists caja_todo on public.%I', t);
    execute format('create policy caja_todo on public.%I for all to authenticated using (true) with check (true)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end $$;
revoke insert, update on public.venta_items from authenticated; -- la llena la base de datos

-- ============================================================ VISTAS (consultas listas)
-- Todas ignoran ventas anuladas y registros borrados, salvo v_ventas_anuladas.
create or replace view public.v_ventas with (security_invoker = true) as
select * from public.ventas where not borrado and estado = 'ok';

create or replace view public.v_detalle_ventas with (security_invoker = true) as
select v.numero as factura, v.fecha, v.fecha_hora, v.mes, v.hora, v.dia_semana, v.empleado, v.metodo_pago, v.cliente,
       coalesce(c.nombre, 'Sin categoría') as categoria, i.producto, i.opcion, i.cantidad, i.precio_unitario, i.subtotal,
       v.id as venta_id, i.producto_id
from public.venta_items i
join public.v_ventas v on v.id = i.venta_id
left join public.productos p on p.id = i.producto_id
left join public.categorias c on c.id = p.categoria_id;

create or replace view public.v_resumen_diario with (security_invoker = true) as
select fecha, count(*) as facturas, sum(total) as total,
       sum(total) filter (where metodo_pago = 'Efectivo') as efectivo,
       sum(total) filter (where metodo_pago = 'Nequi') as nequi,
       sum(total) filter (where metodo_pago = 'Daviplata') as daviplata,
       sum(total) filter (where metodo_pago = 'Tarjeta') as tarjeta,
       sum(total) filter (where metodo_pago = 'Transferencia') as transferencia,
       sum(total) filter (where metodo_pago = 'Bancolombia QR') as bancolombia_qr,
       round(avg(total))::int as ticket_promedio
from public.v_ventas group by fecha order by fecha;

create or replace view public.v_ventas_por_mes with (security_invoker = true) as
select mes, count(*) as facturas, sum(total) as total, round(avg(total))::int as ticket_promedio, count(distinct fecha) as dias_con_ventas
from public.v_ventas group by mes order by mes;

create or replace view public.v_ventas_por_empleado with (security_invoker = true) as
select fecha, empleado, count(*) as facturas, sum(total) as total
from public.v_ventas group by fecha, empleado order by fecha, total desc;

create or replace view public.v_ventas_por_hora with (security_invoker = true) as
select hora, count(*) as facturas, sum(total) as total, count(distinct fecha) as dias,
       round(sum(total)::numeric / count(distinct fecha))::int as promedio_por_dia
from public.v_ventas group by hora order by hora;

create or replace view public.v_ventas_por_dia_semana with (security_invoker = true) as
select dia_semana, count(*) as facturas, sum(total) as total, count(distinct fecha) as dias,
       round(sum(total)::numeric / count(distinct fecha))::int as promedio_por_dia
from public.v_ventas group by dia_semana
order by array_position(array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'], dia_semana);

create or replace view public.v_productos_mas_vendidos with (security_invoker = true) as
select producto, categoria, sum(cantidad) as unidades, sum(subtotal) as total, count(distinct venta_id) as facturas
from public.v_detalle_ventas group by producto, categoria order by unidades desc;

create or replace view public.v_ventas_por_categoria with (security_invoker = true) as
select categoria, sum(cantidad) as unidades, sum(subtotal) as total
from public.v_detalle_ventas group by categoria order by total desc;

create or replace view public.v_cuadre_turnos with (security_invoker = true) as
select fecha, empleado, apertura, cierre, base, vendido, esperado, contado, diferencia,
       case when cierre is null then 'abierto' when diferencia = 0 then 'cuadra' when diferencia > 0 then 'sobra' else 'falta' end as resultado,
       observaciones
from public.turnos where not borrado order by apertura;

create or replace view public.v_ventas_anuladas with (security_invoker = true) as
select numero as factura, fecha_hora, empleado, total, metodo_pago, motivo_anulacion, anulada_por
from public.ventas where not borrado and estado = 'anulada' order by fecha_hora;

create or replace view public.v_menu with (security_invoker = true) as
select c.nombre as categoria, p.nombre as producto, o->>'etq' as opcion,
       coalesce((o->>'precio')::int, p.precio) as precio, p.activo
from public.productos p
left join public.categorias c on c.id = p.categoria_id
left join lateral jsonb_array_elements(case when jsonb_array_length(p.opciones) > 0 then p.opciones else '[null]'::jsonb end)
  with ordinality as x(o, n) on true
where not p.borrado order by c.orden, p.nombre, x.n;

create or replace view public.v_empleados with (security_invoker = true) as
select id, nombre, usuario, rol, estado, creado from public.usuarios where not borrado;

grant select on public.v_ventas, public.v_detalle_ventas, public.v_resumen_diario, public.v_ventas_por_mes, public.v_ventas_por_empleado,
  public.v_ventas_por_hora, public.v_ventas_por_dia_semana, public.v_productos_mas_vendidos, public.v_ventas_por_categoria,
  public.v_cuadre_turnos, public.v_ventas_anuladas, public.v_menu, public.v_empleados to authenticated;
revoke all on public.v_ventas, public.v_detalle_ventas, public.v_resumen_diario, public.v_ventas_por_mes, public.v_ventas_por_empleado,
  public.v_ventas_por_hora, public.v_ventas_por_dia_semana, public.v_productos_mas_vendidos, public.v_ventas_por_categoria,
  public.v_cuadre_turnos, public.v_ventas_anuladas, public.v_menu, public.v_empleados from anon;

-- ============================================================ endurecer funciones (advisors de Supabase)
-- search_path fijo y nadie puede llamar las funciones de los disparadores por la API.
alter function public.caja_fecha_local(text) set search_path = '';
alter function public.caja_tocar() set search_path = '';
alter function public.caja_negocio_llenar() set search_path = '';
alter function public.caja_categorias_llenar() set search_path = '';
alter function public.caja_productos_llenar() set search_path = '';
alter function public.caja_usuarios_llenar() set search_path = '';
alter function public.caja_turnos_llenar() set search_path = '';
alter function public.caja_ventas_llenar() set search_path = '';
alter function public.caja_cuentas_llenar() set search_path = '';
alter function public.caja_ventas_items() set search_path = '';
revoke execute on function public.caja_tocar(), public.caja_negocio_llenar(), public.caja_categorias_llenar(),
  public.caja_productos_llenar(), public.caja_usuarios_llenar(), public.caja_turnos_llenar(),
  public.caja_ventas_llenar(), public.caja_cuentas_llenar(), public.caja_ventas_items()
  from public, anon, authenticated;
revoke execute on function public.caja_fecha_local(text) from public, anon;
grant execute on function public.caja_fecha_local(text) to authenticated;

-- ============================================================ cuentas por persona
-- Cada persona entra con su propio correo y contraseña (Supabase Auth).
-- La primera persona que se registra queda como Administrador; las demás quedan
-- pendientes hasta que un administrador las apruebe. Solo los usuarios activos
-- ven y guardan datos de la caja.
create schema if not exists caja_privado;
revoke all on schema caja_privado from public, anon;
grant usage on schema caja_privado to authenticated;

drop trigger if exists caja_solo_una_cuenta on auth.users;  -- ya no hay una sola cuenta de la caja

create or replace function caja_privado.es_activo() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios u
                 where u.id = (select auth.uid())::text and u.estado = 'activo' and not u.borrado)
$$;
create or replace function caja_privado.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios u
                 where u.id = (select auth.uid())::text and u.estado = 'activo' and u.rol = 'admin' and not u.borrado)
$$;
revoke execute on function caja_privado.es_activo(), caja_privado.es_admin() from public, anon;
grant execute on function caja_privado.es_activo(), caja_privado.es_admin() to authenticated;

-- Registra en la caja a la persona que tiene la sesión (o devuelve su registro si ya existe)
create or replace function public.caja_registrar(p_nombre text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid text := (select auth.uid())::text;
  v_correo text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
  v_datos jsonb;
  v_hay_admin boolean;
begin
  if v_uid is null then raise exception 'Sin sesión'; end if;
  select u.datos into v_datos from public.usuarios u where u.id = v_uid and not u.borrado;
  if found then return v_datos; end if;
  perform pg_advisory_xact_lock(424242);
  select exists (select 1 from public.usuarios u where not u.borrado and u.rol = 'admin' and u.estado = 'activo') into v_hay_admin;
  v_datos := jsonb_build_object(
    'id', v_uid,
    'nombre', coalesce(nullif(trim(p_nombre), ''), nullif(trim((select auth.jwt()) -> 'user_metadata' ->> 'nombre'), ''), split_part(v_correo, '@', 1)),
    'usuario', v_correo,
    'rol', case when v_hay_admin then 'empleado' else 'admin' end,
    'estado', case when v_hay_admin then 'pendiente' else 'activo' end,
    'creado', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
  insert into public.usuarios (id, datos) values (v_uid, v_datos);
  return v_datos;
end $$;
revoke execute on function public.caja_registrar(text) from public, anon;
grant execute on function public.caja_registrar(text) to authenticated;

-- ¿Ya hay administrador? (la pantalla de registro avisa a la primera persona; solo dice sí o no)
create or replace function public.caja_hay_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios u where not u.borrado and u.rol = 'admin' and u.estado = 'activo')
$$;
revoke execute on function public.caja_hay_admin() from public;
grant execute on function public.caja_hay_admin() to anon, authenticated;

-- Permisos: datos de la caja solo para usuarios activos; empleados solo los cambia un administrador
do $$
declare t text;
begin
  foreach t in array array['negocio','categorias','productos','turnos','ventas','cuentas'] loop
    execute format('drop policy if exists caja_todo on public.%I', t);
    execute format('create policy caja_todo on public.%I for all to authenticated using (caja_privado.es_activo()) with check (caja_privado.es_activo())', t);
  end loop;
end $$;
drop policy if exists caja_todo on public.venta_items;
create policy caja_todo on public.venta_items for select to authenticated using (caja_privado.es_activo());
drop policy if exists caja_todo on public.usuarios;
drop policy if exists caja_ver on public.usuarios;
drop policy if exists caja_admin_crea on public.usuarios;
drop policy if exists caja_admin_cambia on public.usuarios;
create policy caja_ver on public.usuarios for select to authenticated
  using (id = (select auth.uid())::text or caja_privado.es_activo());
create policy caja_admin_crea on public.usuarios for insert to authenticated with check (caja_privado.es_admin());
create policy caja_admin_cambia on public.usuarios for update to authenticated
  using (caja_privado.es_admin()) with check (caja_privado.es_admin());

-- ============================================================ reglas de la base de datos
-- Reglas que la base hace cumplir sola, además de las de la app:
--  · Claves foráneas: un producto apunta a una categoría que existe, una venta a su
--    turno y a su empleado, un turno a su empleado y cada línea de venta a su producto.
--    Las columnas de enlace solo se llenan si el registro existe; el dato original
--    siempre queda en `datos`. Así una venta nunca se rechaza por un enlace roto.
--  · Restricciones (check / not null): precios y totales no negativos, cantidades de
--    al menos 1, nombres no vacíos, y solo los estados y roles que usa la caja.
--  · Nada se borra de verdad: los registros quitados quedan con borrado = true,
--    para que todos los equipos se enteren y los enlaces no se rompan.
create or replace function public.caja_productos_llenar() returns trigger language plpgsql
  set search_path = '' as $$
begin
  new.categoria_id := (select c.id from public.categorias c where c.id = new.datos->>'cat');
  new.nombre := new.datos->>'nombre';
  new.precio := coalesce((new.datos->>'precio')::numeric, 0)::int;
  new.activo := coalesce((new.datos->>'activo')::boolean, true);
  new.opciones := coalesce(new.datos->'opciones', '[]'::jsonb);
  return new;
end $$;

create or replace function public.caja_turnos_llenar() returns trigger language plpgsql
  set search_path = '' as $$
begin
  new.empleado_id := (select u.id from public.usuarios u where u.id = new.datos->>'usuarioId');
  new.empleado := new.datos->>'usuarioNombre';
  new.apertura := public.caja_fecha_local(new.datos->>'apertura');
  new.cierre := public.caja_fecha_local(new.datos->>'cierre');
  new.fecha := new.apertura::date;
  new.base := coalesce((new.datos->>'base')::numeric, 0)::int;
  new.vendido := (new.datos->>'vendido')::numeric::int; new.esperado := (new.datos->>'esperado')::numeric::int;
  new.contado := (new.datos->>'contado')::numeric::int; new.diferencia := (new.datos->>'diferencia')::numeric::int;
  new.observaciones := nullif(new.datos->>'obs', '');
  return new;
end $$;

create or replace function public.caja_ventas_llenar() returns trigger language plpgsql
  set search_path = '' as $$
begin
  new.numero := (new.datos->>'numero')::int;
  new.fecha_hora := public.caja_fecha_local(new.datos->>'fecha');
  new.fecha := new.fecha_hora::date;
  new.mes := to_char(new.fecha_hora, 'YYYY-MM');
  new.hora := extract(hour from new.fecha_hora)::int;
  new.dia_semana := (array['domingo','lunes','martes','miércoles','jueves','viernes','sábado'])[extract(dow from new.fecha_hora)::int + 1];
  new.empleado_id := (select u.id from public.usuarios u where u.id = new.datos->>'usuarioId');
  new.empleado := new.datos->>'usuarioNombre';
  new.turno_id := (select t.id from public.turnos t where t.id = new.datos->>'turnoId');
  new.cliente := nullif(new.datos->>'cliente', '');
  new.total := coalesce((new.datos->>'total')::numeric, 0)::int;
  new.metodo_pago := new.datos->>'metodo';
  new.recibido := (new.datos->>'recibido')::numeric::int; new.cambio := (new.datos->>'cambio')::numeric::int;
  new.nota := nullif(new.datos->>'nota', '');
  new.estado := coalesce(new.datos->>'estado', 'ok');
  new.motivo_anulacion := new.datos->>'motivo'; new.anulada_por := new.datos->>'anuladaPor';
  return new;
end $$;

create or replace function public.caja_ventas_items() returns trigger language plpgsql
  security definer set search_path = '' as $$
begin
  delete from public.venta_items where venta_id = new.id;
  if not new.borrado then
    insert into public.venta_items (venta_id, linea, producto_id, producto, opcion, cantidad, precio_unitario)
    select new.id, ord::int, (select p.id from public.productos p where p.id = it->>'pid'),
           coalesce(it->>'nombre', ''), nullif(it->>'opcion', ''),
           greatest(coalesce((it->>'cant')::numeric, 1), 1)::int, greatest(coalesce((it->>'precio')::numeric, 0), 0)::int
    from jsonb_array_elements(coalesce(new.datos->'items', '[]'::jsonb)) with ordinality as x(it, ord);
  end if;
  return null;
end $$;
revoke execute on function public.caja_productos_llenar(), public.caja_turnos_llenar(), public.caja_ventas_llenar(),
  public.caja_ventas_items() from public, anon, authenticated;

-- vuelve a calcular las columnas de los registros que ya estaban (no cambia `datos` ni avisa a los equipos)
alter table public.productos disable trigger a_tocar_productos;
alter table public.turnos disable trigger a_tocar_turnos;
alter table public.ventas disable trigger a_tocar_ventas;
update public.productos set datos = datos;
update public.turnos set datos = datos;
update public.ventas set datos = datos;
alter table public.productos enable trigger a_tocar_productos;
alter table public.turnos enable trigger a_tocar_turnos;
alter table public.ventas enable trigger a_tocar_ventas;

do $$
declare r record;
begin
  for r in select * from (values
    -- tabla, nombre, definición
    ('productos',   'fk_productos_categoria',   'foreign key (categoria_id) references public.categorias(id) on delete set null'),
    ('turnos',      'fk_turnos_empleado',       'foreign key (empleado_id) references public.usuarios(id) on delete set null'),
    ('ventas',      'fk_ventas_empleado',       'foreign key (empleado_id) references public.usuarios(id) on delete set null'),
    ('ventas',      'fk_ventas_turno',          'foreign key (turno_id) references public.turnos(id) on delete set null'),
    ('venta_items', 'fk_items_producto',        'foreign key (producto_id) references public.productos(id) on delete set null'),
    ('negocio',     'ck_negocio_datos',         'check (jsonb_typeof(datos) = ''object'')'),
    ('categorias',  'ck_categorias_datos',      'check (jsonb_typeof(datos) = ''object'' and datos->>''id'' = id)'),
    ('categorias',  'ck_categorias_nombre',     'check (borrado or length(trim(nombre)) > 0)'),
    ('productos',   'ck_productos_datos',       'check (jsonb_typeof(datos) = ''object'' and datos->>''id'' = id)'),
    ('productos',   'ck_productos_nombre',      'check (borrado or length(trim(nombre)) > 0)'),
    ('productos',   'ck_productos_precio',      'check (precio >= 0)'),
    ('productos',   'ck_productos_opciones',    'check (jsonb_typeof(opciones) = ''array'')'),
    ('usuarios',    'ck_usuarios_datos',        'check (jsonb_typeof(datos) = ''object'' and datos->>''id'' = id)'),
    ('usuarios',    'ck_usuarios_nombre',       'check (borrado or length(trim(nombre)) > 0)'),
    ('usuarios',    'ck_usuarios_rol',          'check (rol in (''admin'', ''empleado''))'),
    ('usuarios',    'ck_usuarios_estado',       'check (estado in (''activo'', ''pendiente'', ''inactivo''))'),
    ('turnos',      'ck_turnos_datos',          'check (jsonb_typeof(datos) = ''object'' and datos->>''id'' = id)'),
    ('turnos',      'ck_turnos_apertura',       'check (apertura is not null)'),
    ('turnos',      'ck_turnos_base',           'check (base >= 0)'),
    ('ventas',      'ck_ventas_datos',          'check (jsonb_typeof(datos) = ''object'' and datos->>''id'' = id)'),
    ('ventas',      'ck_ventas_numero',         'check (numero > 0)'),
    ('ventas',      'ck_ventas_fecha',          'check (fecha_hora is not null)'),
    ('ventas',      'ck_ventas_total',          'check (total >= 0)'),
    ('ventas',      'ck_ventas_estado',         'check (estado in (''ok'', ''anulada''))'),
    ('ventas',      'ck_ventas_items',          'check (jsonb_typeof(datos->''items'') = ''array'')'),
    ('venta_items', 'ck_items_cantidad',        'check (cantidad >= 1)'),
    ('venta_items', 'ck_items_precio',          'check (precio_unitario >= 0)'),
    ('cuentas',     'ck_cuentas_datos',         'check (jsonb_typeof(datos) = ''object'' and datos->>''id'' = id)'),
    ('cuentas',     'ck_cuentas_total',         'check (total >= 0)')
  ) as v(tabla, nombre, def) loop
    execute format('alter table public.%I drop constraint if exists %I', r.tabla, r.nombre);
    execute format('alter table public.%I add constraint %I %s', r.tabla, r.nombre, r.def);
  end loop;
end $$;
create index if not exists ix_turnos_empleado on public.turnos(empleado_id);

comment on table public.negocio     is 'Datos del negocio para el recibo (una sola fila).';
comment on table public.categorias  is 'Categorías del menú.';
comment on table public.productos   is 'Productos del menú; categoria_id → categorias.';
comment on table public.usuarios    is 'Empleados de la caja.';
comment on table public.turnos      is 'Turnos de caja con su cuadre; empleado_id → usuarios.';
comment on table public.ventas      is 'Facturas; turno_id → turnos, empleado_id → usuarios.';
comment on table public.venta_items is 'Líneas de cada factura (las llena la base); venta_id → ventas, producto_id → productos.';
comment on table public.cuentas     is 'Cuentas abiertas (mesas sin cobrar).';

-- ============================================================ cambios al instante (Supabase Realtime)
-- La base avisa a cada caja conectada apenas otro equipo guarda algo.
-- Cada caja solo recibe el aviso si su cuenta puede ver la tabla (mismas reglas de seguridad).
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['negocio','categorias','productos','usuarios','turnos','ventas','cuentas'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
