-- Copia para Clever Cloud (generada con npm run db:archivos-clever). Importar en orden numérico.
-- Badante Admin - Procedimiento almacenado.
-- informe_periodo: devuelve, para un rango de fechas, el resumen por cuidador/a (horas, importe, pagado, saldo).
-- Es lo que muestra la pantalla Informes y lo que sale en el PDF.

DROP PROCEDURE IF EXISTS `informe_periodo`;

DELIMITER $$
CREATE PROCEDURE `informe_periodo`(IN p_desde DATE, IN p_hasta DATE)
BEGIN
  IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El período del informe no es válido';
  END IF;

  SELECT c.id                AS id_cuidador,
         c.nombre_completo   AS cuidador,
         COUNT(g.id)         AS guardias,
         COALESCE(SUM(g.horas), 0) AS horas,
         ROUND(COALESCE(SUM((g.horas + g.horas_dobles) * g.valor_hora), 0), 2) AS importe,
         ROUND(COALESCE(SUM(CASE WHEN g.id_pago IS NOT NULL THEN (g.horas + g.horas_dobles) * g.valor_hora ELSE 0 END), 0), 2) AS pagado,
         ROUND(COALESCE(SUM(CASE WHEN g.id_pago IS NULL THEN (g.horas + g.horas_dobles) * g.valor_hora ELSE 0 END), 0), 2) AS saldo
  FROM guardias g
  JOIN cuidadores c ON c.id = g.id_cuidador
  WHERE g.eliminado = 0
    AND g.ingreso >= p_desde
    AND g.ingreso < DATE_ADD(p_hasta, INTERVAL 1 DAY)
  GROUP BY c.id, c.nombre_completo
  ORDER BY c.nombre_completo;
END$$
DELIMITER ;
