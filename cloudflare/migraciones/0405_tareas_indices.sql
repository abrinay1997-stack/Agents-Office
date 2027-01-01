-- Entrega R (rendimiento, 1 ene 2027): el reloj de cada minuto preguntaba «¿hay algo en cola / en marcha / esperando?» recorriendo TODAS las tareas (casi todas hechas).
-- Dos índices parciales sobre lo que esas consultas miran. Solo añaden: no cambian ningún dato y se quitan con otra migración (drop index).
-- Ojo: sin estadísticas, SQLite solo los elige con una IGUALDAD (estado = 'next'). Con «in (…)» o «is not null» se queda en filas_orden. Por eso las consultas del reloj
-- van como igualdades (cloudflare/tests/rendimiento-r.test.mjs lo comprueba con explain query plan).
create index if not exists filas_tareas_estado on filas(json_extract(json,'$.state')) where coleccion = 'tareas';
create index if not exists filas_tareas_aprobando on filas(json_type(json,'$.approving')) where coleccion = 'tareas' and json_type(json,'$.approving') is not null;
