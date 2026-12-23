// explicación del archivo: pantalla Finanzas: la plata de la agencia mes a mes, como una planilla de presupuesto
// pero sin copiar nada a mano. Pestañas: Resumen (cobré / gasté / queda y a dónde se fue), Gastos del mes,
// Fijos y cuotas, y Cobros (lo que entró). Las cuentas están en services/finanzas.js.
import React, { useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import SelectorMes from '../components/SelectorMes';
import { Boton, Fila, Tarjeta, Texto, Titulo, Vacio } from '../components/ui';
import { ModalCategorias, ModalCuota, ModalFijo, ModalGasto, ModalIngreso } from '../components/FormulariosFinanzas';
import { colores, fuenteTitulo, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { dinero, fechaLarga } from '../services/calculos.js';
import { CATEGORIA_CUIDADORAS, claveMes, comprometidoEnCuotas, nombreMes, proximasCuotas, resumenMes, ultimoMesDeCuotas } from '../services/finanzas.js';

export default function FinanzasScreen({ navigation, route }) {
  const { datos, ahora, nombreCuidador } = useDatos();
  const [pestania, setPestania] = useState(route.params?.pestania || 'resumen');
  const [filtro, setFiltro] = useState({ anio: ahora.getFullYear(), mes: ahora.getMonth() + 1, dia: null });
  const [gasto, setGasto] = useState(null);
  const [ingreso, setIngreso] = useState(null);
  const [fijo, setFijo] = useState(null);
  const [compra, setCompra] = useState(null);
  const [categorias, setCategorias] = useState(false);

  const mes = claveMes(filtro.anio, filtro.mes);
  const r = useMemo(() => resumenMes({
    guardias: datos.guardias, pagos: datos.pagos, categorias: datos.categorias_gasto,
    gastos: datos.gastos, fijos: datos.gastos_fijos, cuotas: datos.cuotas, ingresos: datos.ingresos
  }, mes), [datos, mes]);
  const nombreCategoria = (id) => {
    const c = datos.categorias_gasto.find((x) => x.id === id);
    return c ? `${c.icono ? `${c.icono} ` : ''}${c.nombre}` : 'Sin categoría';
  };

  const Pestania = ({ id, texto }) => (
    <TouchableOpacity onPress={() => setPestania(id)} accessibilityRole="tab" accessibilityState={{ selected: pestania === id }}
      style={{ flexGrow: 1, flexBasis: '22%', paddingVertical: 8, borderRadius: 10, backgroundColor: pestania === id ? colores.blanco : colores.oscuro }}>
      <Text style={{ textAlign: 'center', color: pestania === id ? colores.acento : colores.sobreOscuro, fontSize: letra(14) }}>{texto}</Text>
    </TouchableOpacity>
  );

  // Renglones de arriba: Entró / Salió / Queda (uno debajo del otro, así el monto entra entero aunque la letra sea enorme)
  const Total = ({ titulo, valor, rojo = false, fuerte = false }) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 8,
      backgroundColor: rojo ? colores.rojoSuave : colores.blanco, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 6 }}>
      <Text style={{ fontSize: letra(15), color: colores.texto }}>{titulo}</Text>
      <Text style={{ fontSize: letra(fuerte ? 20 : 17), fontFamily: fuenteTitulo, color: rojo ? colores.rojo : colores.acento }}>{dinero(valor)}</Text>
    </View>
  );
  // Categorías para mostrar: las que tuvieron gastos o tienen tope (las demás, en cero, no suman nada).
  const visibles = r.porCategoria.filter((c) => c.gastado > 0 || c.tope !== null);
  const ocultas = r.porCategoria.length - visibles.length;

  return (
    <Pantalla>
      <Titulo>Finanzas</Titulo>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        <Pestania id="resumen" texto="Resumen" />
        <Pestania id="gastos" texto="Gastos" />
        <Pestania id="fijos" texto="Fijos y cuotas" />
        <Pestania id="cobros" texto="Cobros" />
      </View>
      <SelectorMes valor={filtro} alCambiar={(v) => setFiltro(v.anio ? v : filtro)} ahora={ahora} conDia={false} />
      <View style={{ height: 2, backgroundColor: colores.oscuro, marginBottom: 12, width: '85%', alignSelf: 'center' }} />

      {/* ---------- RESUMEN ---------- */}
      {pestania === 'resumen' ? (
        <View>
          <Total titulo="Entró (cobré)" valor={r.cobrado} />
          <Total titulo="Salió (gasté)" valor={r.gastado} />
          <Total titulo="Queda" valor={r.queda} rojo={r.queda < 0} fuerte />
          <Texto chico estilo={{ textAlign: 'center', marginBottom: 10 }}>
            {r.deCadaCien === null ? 'Este mes todavía no entró plata.' : `De cada $100 que entraron, se fueron $${r.deCadaCien}.`}
          </Texto>
          {r.pasadas.length ? (
            <View style={{ backgroundColor: colores.rojoSuave, borderLeftWidth: 6, borderLeftColor: colores.rojo, borderRadius: 10, padding: 10, marginBottom: 10 }}>
              <Text style={{ color: colores.texto, fontSize: letra(15) }}>Se pasaron del tope: {r.pasadas.map((c) => c.nombre).join(', ')}.</Text>
            </View>
          ) : null}

          <Tarjeta>
            <Texto negrita estilo={{ marginBottom: 6 }}>¿A dónde se fue la plata?</Texto>
            {visibles.length === 0 ? <Texto chico>Este mes todavía no hay gastos.</Texto> : null}
            {visibles.map((c) => {
              const ancho = c.tope ? Math.min(100, (c.gastado / c.tope) * 100) : 0;
              return (
                <View key={c.id} style={{ backgroundColor: c.pasado ? colores.rojoSuave : colores.blanco, borderRadius: 8, padding: 8, marginBottom: 6 }}>
                  <Fila>
                    <Text style={{ flex: 1, fontSize: letra(15), color: colores.texto }} numberOfLines={2}>{c.icono ? `${c.icono} ` : ''}{c.nombre}</Text>
                    <Text style={{ fontSize: letra(15), color: c.pasado ? colores.rojo : colores.texto, fontWeight: '700' }}>{dinero(c.gastado)}</Text>
                  </Fila>
                  {c.tope !== null ? (
                    <View>
                      <View style={{ height: 6, backgroundColor: colores.soloLectura, borderRadius: 3, marginTop: 4 }}>
                        <View style={{ height: 6, width: `${ancho}%`, backgroundColor: c.pasado ? colores.rojo : colores.oscuro, borderRadius: 3 }} />
                      </View>
                      <Text style={{ fontSize: letra(13), color: c.pasado ? colores.rojo : colores.texto, marginTop: 2 }}>
                        Tope {dinero(c.tope)}{c.pasado ? ` · se pasó ${dinero(c.gastado - c.tope)}` : ` · quedan ${dinero(c.tope - c.gastado)}`}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
            {ocultas ? <Texto chico>{ocultas} categoría(s) sin gastos este mes no se muestran.</Texto> : null}
            <Boton texto="Categorías y topes" variante="claro" alTocar={() => setCategorias(true)} estilo={{ marginTop: 6, borderWidth: 1, borderColor: colores.oscuro }} />
          </Tarjeta>

          <Tarjeta>
            <Texto negrita estilo={{ marginBottom: 4 }}>Cómo se arma</Texto>
            <Texto chico>Entró: {dinero(r.deGuardias)} de guardias ({r.guardiasContadas}) + {dinero(r.deOtros)} de otros ingresos.</Texto>
            <Texto chico>Salió: {dinero(r.totalCuidadoras)} pagado a cuidadoras + {dinero(r.totalFijos)} fijos + {dinero(r.totalCuotas)} cuotas + {dinero(r.gastado - r.totalCuidadoras - r.totalFijos - r.totalCuotas)} gastos sueltos.</Texto>
            {r.guardiasSinTarifa ? <Texto chico estilo={{ color: colores.rojo, marginTop: 4 }}>{r.guardiasSinTarifa} guardia(s) no tienen tarifa de la familia y no se suman a lo que entró.</Texto> : null}
          </Tarjeta>
        </View>
      ) : null}

      {/* ---------- GASTOS DEL MES ---------- */}
      {pestania === 'gastos' ? (
        <View>
          <Boton texto="+ Nuevo gasto" variante="claro" alTocar={() => setGasto({ fecha: mes === claveMes(ahora.getFullYear(), ahora.getMonth() + 1) ? undefined : `${mes}-01` })} estilo={{ marginBottom: 10 }} />
          {r.gastosMes.length === 0 ? <Vacio texto={`No hay gastos sueltos en ${nombreMes(mes)}.`} /> : null}
          {r.gastosMes.map((g) => (
            <TouchableOpacity key={g.id} onPress={() => setGasto(g)}>
              <Tarjeta>
                <Fila><Texto negrita estilo={{ flex: 1 }}>{g.concepto}</Texto><Texto negrita>{dinero(g.monto)}</Texto></Fila>
                <Texto chico>{fechaLarga(g.fecha)} · {nombreCategoria(g.id_categoria)}{g.medio ? ` · ${g.medio}` : ''}</Texto>
              </Tarjeta>
            </TouchableOpacity>
          ))}
          {r.pagosMes.length ? (
            <Tarjeta>
              <Texto negrita>{CATEGORIA_CUIDADORAS.icono} {CATEGORIA_CUIDADORAS.nombre}: {dinero(r.totalCuidadoras)}</Texto>
              <Texto chico estilo={{ marginBottom: 4 }}>Se suman solos desde Pagos ({r.pagosMes.length} pago(s)).</Texto>
              {r.pagosMes.map((p) => (
                <Texto chico key={p.id}>{fechaLarga(p.fecha)} · {p.id_cuidador ? nombreCuidador(p.id_cuidador) : p.titular_cuenta} · {dinero(p.monto)}</Texto>
              ))}
              <Boton texto="Ir a Pagos" chico alTocar={() => navigation.navigate('Pagos', { pestania: 'hechos' })} estilo={{ marginTop: 6, alignSelf: 'flex-start' }} />
            </Tarjeta>
          ) : null}
        </View>
      ) : null}

      {/* ---------- FIJOS Y CUOTAS ---------- */}
      {pestania === 'fijos' ? (
        <View>
          <Tarjeta>
            <Fila><Texto negrita>Gastos fijos de {nombreMes(mes)}</Texto><Texto negrita>{dinero(r.totalFijos)}</Texto></Fila>
            <Texto chico estilo={{ marginBottom: 6 }}>Se cargan una vez y aparecen solos cada mes. Si algo cambió, tocalo y escribí el monto nuevo.</Texto>
            {r.fijosMes.length === 0 ? <Texto chico>No hay gastos fijos este mes.</Texto> : null}
            {r.fijosMes.map((f) => (
              <TouchableOpacity key={f.id} onPress={() => setFijo(f)} style={{ backgroundColor: colores.blanco, borderRadius: 8, padding: 8, marginBottom: 6 }}>
                <Fila><Text style={{ flex: 1, fontSize: letra(15), color: colores.texto }}>{f.concepto}</Text><Text style={{ fontSize: letra(15), color: colores.texto, fontWeight: '700' }}>{dinero(f.monto)}</Text></Fila>
                <Text style={{ fontSize: letra(13), color: colores.texto }}>{nombreCategoria(f.id_categoria)}</Text>
              </TouchableOpacity>
            ))}
            <Boton texto="+ Nuevo gasto fijo" alTocar={() => setFijo({})} estilo={{ marginTop: 6 }} />
          </Tarjeta>

          <Tarjeta>
            <Fila><Texto negrita>Cuotas de {nombreMes(mes)}</Texto><Texto negrita>{dinero(r.totalCuotas)}</Texto></Fila>
            <Texto chico estilo={{ marginBottom: 6 }}>Ya comprometido en cuotas (de este mes en adelante): {dinero(comprometidoEnCuotas(datos.cuotas, mes))}</Texto>
            {r.cuotasMes.map(({ compra: c, numero }) => (
              <TouchableOpacity key={c.id} onPress={() => setCompra(c)} style={{ backgroundColor: colores.blanco, borderRadius: 8, padding: 8, marginBottom: 6 }}>
                <Fila><Text style={{ flex: 1, fontSize: letra(15), color: colores.texto }}>{c.concepto}</Text><Text style={{ fontSize: letra(15), color: colores.texto, fontWeight: '700' }}>{dinero(c.valor_cuota)}</Text></Fila>
                <Text style={{ fontSize: letra(13), color: colores.texto }}>Cuota {numero} de {c.cantidad_cuotas} · termina en {nombreMes(ultimoMesDeCuotas(c))}</Text>
              </TouchableOpacity>
            ))}
            {r.cuotasMes.length === 0 ? <Texto chico>Este mes no hay cuotas.</Texto> : null}
            <Boton texto="+ Compra en cuotas" alTocar={() => setCompra({})} estilo={{ marginTop: 6 }} />
          </Tarjeta>

          <Tarjeta>
            <Texto negrita estilo={{ marginBottom: 6 }}>Lo que toca pagar de cuotas los próximos 12 meses</Texto>
            <BarrasCuotas filas={proximasCuotas(datos.cuotas, mes, 12)} />
          </Tarjeta>

          {datos.cuotas.some((c) => !r.cuotasMes.find((x) => x.compra.id === c.id)) ? (
            <Tarjeta>
              <Texto negrita estilo={{ marginBottom: 6 }}>Otras compras en cuotas (no pagan cuota este mes)</Texto>
              {datos.cuotas.filter((c) => !r.cuotasMes.find((x) => x.compra.id === c.id)).map((c) => (
                <TouchableOpacity key={c.id} onPress={() => setCompra(c)} style={{ paddingVertical: 4 }}>
                  <Texto chico>{c.concepto} · {c.cantidad_cuotas} × {dinero(c.valor_cuota)} · de {nombreMes(c.primer_mes)} a {nombreMes(ultimoMesDeCuotas(c))}</Texto>
                </TouchableOpacity>
              ))}
            </Tarjeta>
          ) : null}
        </View>
      ) : null}

      {/* ---------- COBROS ---------- */}
      {pestania === 'cobros' ? (
        <View>
          <Tarjeta>
            <Fila><Texto negrita>Guardias del mes (lo que pagan las familias)</Texto><Texto negrita>{dinero(r.deGuardias)}</Texto></Fila>
            <Texto chico>Se suma solo: horas de cada guardia terminada × lo que paga la familia por hora (feriados x2). {r.guardiasContadas} guardia(s).</Texto>
            {r.guardiasSinTarifa ? <Texto chico estilo={{ color: colores.rojo, marginTop: 4 }}>{r.guardiasSinTarifa} guardia(s) sin tarifa de la familia: cargala en el paciente para que se sume.</Texto> : null}
          </Tarjeta>
          <Tarjeta>
            <Fila><Texto negrita>Otros ingresos</Texto><Texto negrita>{dinero(r.deOtros)}</Texto></Fila>
            {r.otrosIngresos.length === 0 ? <Texto chico>No hay otros ingresos este mes.</Texto> : null}
            {r.otrosIngresos.map((i) => (
              <TouchableOpacity key={i.id} onPress={() => setIngreso(i)} style={{ backgroundColor: colores.blanco, borderRadius: 8, padding: 8, marginTop: 6 }}>
                <Fila><Text style={{ flex: 1, fontSize: letra(15), color: colores.texto }}>{i.concepto}</Text><Text style={{ fontSize: letra(15), color: colores.texto, fontWeight: '700' }}>{dinero(i.monto)}</Text></Fila>
                <Text style={{ fontSize: letra(13), color: colores.texto }}>{fechaLarga(i.fecha)}</Text>
              </TouchableOpacity>
            ))}
            <Boton texto="+ Otro ingreso" alTocar={() => setIngreso({ fecha: mes === claveMes(ahora.getFullYear(), ahora.getMonth() + 1) ? undefined : `${mes}-01` })} estilo={{ marginTop: 8 }} />
          </Tarjeta>
          <Texto chico estilo={{ textAlign: 'center' }}>Total que entró en {nombreMes(mes)}: {dinero(r.cobrado)}</Texto>
        </View>
      ) : null}

      <ModalGasto gasto={gasto} alCerrar={() => setGasto(null)} />
      <ModalIngreso ingreso={ingreso} alCerrar={() => setIngreso(null)} />
      <ModalFijo fijo={fijo} mes={mes} alCerrar={() => setFijo(null)} />
      <ModalCuota compra={compra} mes={mes} alCerrar={() => setCompra(null)} />
      <ModalCategorias visible={categorias} alCerrar={() => setCategorias(false)} />
    </Pantalla>
  );
}

// Barras horizontales: una por mes, del largo de lo que toca pagar.
function BarrasCuotas({ filas }) {
  const maximo = Math.max(...filas.map((f) => f.total), 0);
  if (!maximo) return <Texto chico>No hay cuotas por pagar.</Texto>;
  return (
    <View>
      {filas.map((f) => (
        <View key={f.mes} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 6 }}>
          <Text style={{ width: '36%', fontSize: letra(13), color: colores.texto }} numberOfLines={1}>{nombreMes(f.mes)}</Text>
          <View style={{ flex: 1, height: 14, backgroundColor: colores.blanco, borderRadius: 4 }}>
            <View style={{ height: 14, width: `${(f.total / maximo) * 100}%`, backgroundColor: colores.oscuro, borderRadius: 4 }} />
          </View>
          <Text style={{ width: '30%', fontSize: letra(13), color: colores.texto, textAlign: 'right' }} numberOfLines={1} adjustsFontSizeToFit>{dinero(f.total)}</Text>
        </View>
      ))}
    </View>
  );
}
