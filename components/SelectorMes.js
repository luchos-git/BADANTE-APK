// explicación del archivo: selectores "Mes" y "Dia" de las pantallas Pagos e Informes
import React from 'react';
import { Fila, Selector } from './ui';
import { MESES, capitalizar, ultimoDiaDelMes } from '../services/calculos.js';

// valor = { anio, mes, dia } (dia null = todo el mes)
export default function SelectorMes({ valor, alCambiar, ahora = new Date(), conDia = true, conTodos = false }) {
  const meses = [];
  for (let i = -18; i <= 2; i++) {
    const d = new Date(ahora.getFullYear(), ahora.getMonth() + i, 1);
    meses.push({ valor: `${d.getFullYear()}-${d.getMonth() + 1}`, texto: `${capitalizar(MESES[d.getMonth()])} ${d.getFullYear()}` });
  }
  meses.reverse();
  const opcionesMes = conTodos ? [{ valor: 'todos', texto: 'Todos' }, ...meses] : meses;
  const actual = valor.anio ? `${valor.anio}-${valor.mes}` : 'todos';
  const dias = valor.anio ? Array.from({ length: ultimoDiaDelMes(valor.anio, valor.mes) }, (_, i) => ({ valor: i + 1, texto: String(i + 1) })) : [];
  return (
    <Fila>
      <Selector placeholder="Mes" valor={actual} opciones={opcionesMes} vacio={false} estilo={{ flex: 1.4 }}
        alCambiar={(v) => {
          if (v === 'todos') { alCambiar({ anio: null, mes: null, dia: null }); return; }
          const [anio, mes] = v.split('-').map(Number);
          alCambiar({ anio, mes, dia: null });
        }} />
      {conDia ? (
        <Selector placeholder="Dia" valor={valor.dia} opciones={dias} estilo={{ flex: 1 }} editable={Boolean(valor.anio)}
          alCambiar={(dia) => alCambiar({ ...valor, dia })} />
      ) : null}
    </Fila>
  );
}
