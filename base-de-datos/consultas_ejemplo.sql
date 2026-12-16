-- =====================================================================
-- Consultas de ejemplo · La Casa del Buen Café
-- Abre el archivo .db en DB Browser for SQLite → pestaña "Ejecutar SQL",
-- copia una consulta, cambia las fechas y pulsa ▶ (o Ctrl+Enter).
-- Las fechas van como 'AAAA-MM-DD'. Los valores están en pesos.
-- =====================================================================

-- 1. ¿Cuánto vendimos hoy / un día? (cambia la fecha)
SELECT * FROM v_resumen_diario WHERE fecha = '2026-12-15';

-- 2. Ventas de cada día de un mes, con cada método de pago en su columna
SELECT * FROM v_resumen_diario WHERE fecha BETWEEN '2026-12-01' AND '2026-12-31';

-- 3. Totales por mes
SELECT * FROM v_ventas_por_mes;

-- 4. Comparar este mes con el anterior
SELECT mes, total, facturas, ticket_promedio,
       total - LAG(total) OVER (ORDER BY mes) AS diferencia_vs_mes_anterior
FROM v_ventas_por_mes;

-- 5. Los 10 productos más vendidos en un período
SELECT producto, SUM(cantidad) AS unidades, SUM(subtotal) AS total
FROM v_detalle_ventas
WHERE fecha BETWEEN '2026-12-01' AND '2026-12-31'
GROUP BY producto ORDER BY unidades DESC LIMIT 10;

-- 6. Lo que menos se vende (candidatos a salir del menú)
SELECT producto, SUM(cantidad) AS unidades, SUM(subtotal) AS total
FROM v_detalle_ventas
WHERE fecha >= date('now', '-30 days')
GROUP BY producto ORDER BY unidades ASC LIMIT 10;

-- 7. Productos activos que nunca se han vendido
SELECT * FROM v_productos_sin_ventas;

-- 8. ¿Qué sabor / opción prefieren? (ej. jugos, tortas, empanadas)
SELECT * FROM v_productos_por_opcion WHERE producto LIKE '%Jugo%' OR producto = 'Torta';

-- 9. Ventas por categoría en un período, con porcentaje del total
SELECT categoria, SUM(subtotal) AS total,
       ROUND(100.0 * SUM(subtotal) / SUM(SUM(subtotal)) OVER (), 1) AS porcentaje
FROM v_detalle_ventas
WHERE fecha BETWEEN '2026-12-01' AND '2026-12-31'
GROUP BY categoria ORDER BY total DESC;

-- 10. Horas pico (promedio vendido por día en cada hora)
SELECT * FROM v_ventas_por_hora;

-- 11. ¿Qué día de la semana se vende más?
SELECT * FROM v_ventas_por_dia_semana;

-- 12. Ventas por empleado en un período
SELECT empleado, SUM(facturas) AS facturas, SUM(total) AS total
FROM v_ventas_por_empleado
WHERE fecha BETWEEN '2026-12-01' AND '2026-12-31'
GROUP BY empleado ORDER BY total DESC;

-- 13. Cuadre de caja: turnos donde faltó o sobró plata
SELECT fecha, empleado, esperado, contado, diferencia, resultado, observaciones
FROM v_cuadre_turnos WHERE resultado IN ('falta', 'sobra');

-- 14. Diferencia acumulada de caja por empleado
SELECT empleado, COUNT(*) AS turnos, SUM(diferencia) AS diferencia_total,
       SUM(CASE WHEN diferencia < 0 THEN 1 ELSE 0 END) AS turnos_con_faltante
FROM v_cuadre_turnos WHERE cierre IS NOT NULL
GROUP BY empleado;

-- 15. Cuánto entró por Nequi / Daviplata / etc. (para cuadrar con el banco)
SELECT fecha, metodo_pago, facturas, total
FROM v_ventas_por_metodo
WHERE metodo_pago <> 'Efectivo' AND fecha BETWEEN '2026-12-01' AND '2026-12-31';

-- 16. Facturas anuladas y quién las anuló
SELECT * FROM v_ventas_anuladas;

-- 17. Buscar una factura y ver lo que llevó
SELECT factura, fecha_hora, empleado, metodo_pago, producto, opcion, cantidad, precio_unitario, subtotal
FROM v_detalle_ventas WHERE factura = 125;

-- 18. Qué se pide junto (pares de productos en la misma factura)
SELECT a.producto AS producto_1, b.producto AS producto_2, COUNT(*) AS veces
FROM venta_items a
JOIN venta_items b ON b.venta_id = a.venta_id AND a.producto < b.producto
JOIN ventas v ON v.id = a.venta_id AND v.estado = 'ok'
GROUP BY a.producto, b.producto ORDER BY veces DESC LIMIT 15;

-- 19. ¿Funcionan las promociones? Ventas de promos por día de la semana
SELECT dia_semana, producto, SUM(cantidad) AS unidades, SUM(subtotal) AS total
FROM v_detalle_ventas WHERE categoria = 'Promociones'
GROUP BY dia_semana, producto ORDER BY producto, unidades DESC;

-- 20. Menú actual con todos sus precios
SELECT * FROM v_menu WHERE activo = 1;
