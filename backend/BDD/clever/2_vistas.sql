-- Copia para Clever Cloud (generada con npm run db:archivos-clever). Importar en orden numérico.
-- Badante Admin - Vistas.
-- Arman las consultas que antes se hacían a mano en la planilla (SUMA de horas por cuidadora, valor de horas...).

-- Cada guardia con los nombres, el estado "real" según la hora actual y lo que hay que pagarle.
CREATE OR REPLACE VIEW `vista_guardias_detalle` AS
SELECT g.id,
       g.ingreso,
       g.salida,
       c.id               AS id_cuidador,
       c.nombre_completo  AS cuidador,
       p.id               AS id_paciente,
       p.nombre_completo  AS paciente,
       COALESCE(g.localidad, p.localidad) AS localidad,
       g.tipo_guardia,
       CASE
         WHEN g.estado = 'inconclusa'                      THEN 'inconclusa'
         WHEN g.estado = 'finalizada'                      THEN 'finalizada'
         WHEN g.ingreso > NOW()                            THEN 'disponible'
         WHEN g.salida IS NULL OR g.salida > NOW()         THEN 'activa'
         ELSE 'finalizada'
       END                AS estado,
       g.horas,
       g.valor_hora,
       ROUND((g.horas + g.horas_dobles) * g.valor_hora, 2) AS importe,
       g.id_pago,
       (g.id_pago IS NOT NULL) AS pagada,
       g.notas
FROM guardias g
JOIN cuidadores c ON c.id = g.id_cuidador
LEFT JOIN pacientes p ON p.id = g.id_paciente
WHERE g.eliminado = 0;

-- Lo que se le debe a cada cuidador/a: guardias terminadas que todavía no tienen pago.
CREATE OR REPLACE VIEW `vista_pagos_pendientes` AS
SELECT c.id                                   AS id_cuidador,
       c.nombre_completo                      AS cuidador,
       c.titular_cuenta,
       c.cuenta_banco,
       c.alias_pago,
       COUNT(g.id)                            AS guardias,
       COALESCE(SUM(g.horas), 0)              AS horas,
       ROUND(COALESCE(SUM((g.horas + g.horas_dobles) * g.valor_hora), 0), 2) AS importe,
       MIN(g.ingreso)                         AS desde,
       MAX(g.salida)                          AS hasta
FROM cuidadores c
JOIN guardias g ON g.id_cuidador = c.id
WHERE c.eliminado = 0
  AND g.eliminado = 0
  AND g.id_pago IS NULL
  AND g.salida IS NOT NULL
  AND g.salida <= NOW()
GROUP BY c.id, c.nombre_completo, c.titular_cuenta, c.cuenta_banco, c.alias_pago;

-- Horas e importes por cuidador/a y por mes (para el informe mensual).
CREATE OR REPLACE VIEW `vista_resumen_mensual` AS
SELECT YEAR(g.ingreso)  AS anio,
       MONTH(g.ingreso) AS mes,
       c.id             AS id_cuidador,
       c.nombre_completo AS cuidador,
       COUNT(g.id)      AS guardias,
       SUM(g.horas)     AS horas,
       ROUND(SUM((g.horas + g.horas_dobles) * g.valor_hora), 2) AS importe,
       ROUND(SUM(CASE WHEN g.id_pago IS NOT NULL THEN (g.horas + g.horas_dobles) * g.valor_hora ELSE 0 END), 2) AS pagado
FROM guardias g
JOIN cuidadores c ON c.id = g.id_cuidador
WHERE g.eliminado = 0
GROUP BY YEAR(g.ingreso), MONTH(g.ingreso), c.id, c.nombre_completo;
