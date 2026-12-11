-- Copia para Clever Cloud (generada con npm run db:archivos-clever). Importar en orden numérico.
-- Badante Admin - Triggers.
-- Calculan las HORAS de cada guardia a partir de ingreso y salida (columna HORAS de la planilla),
-- así el número es siempre el mismo venga del celular que venga.

DROP TRIGGER IF EXISTS `trg_guardias_horas_insertar`;
DROP TRIGGER IF EXISTS `trg_guardias_horas_actualizar`;

DELIMITER $$
CREATE TRIGGER `trg_guardias_horas_insertar` BEFORE INSERT ON `guardias`
FOR EACH ROW
BEGIN
  IF NEW.salida IS NOT NULL AND NEW.salida < NEW.ingreso THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La salida de la guardia no puede ser anterior al ingreso';
  END IF;
  SET NEW.horas = IF(NEW.salida IS NULL, 0, ROUND(TIMESTAMPDIFF(MINUTE, NEW.ingreso, NEW.salida) / 60, 2));
END$$

CREATE TRIGGER `trg_guardias_horas_actualizar` BEFORE UPDATE ON `guardias`
FOR EACH ROW
BEGIN
  IF NEW.salida IS NOT NULL AND NEW.salida < NEW.ingreso THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La salida de la guardia no puede ser anterior al ingreso';
  END IF;
  SET NEW.horas = IF(NEW.salida IS NULL, 0, ROUND(TIMESTAMPDIFF(MINUTE, NEW.ingreso, NEW.salida) / 60, 2));
END$$
DELIMITER ;
