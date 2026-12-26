import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { calcularEstadisticas, leerHistorial, type Estadistica } from '../estadisticas';
import { useApp } from '../ctx';
import { Aviso, Boton, C, Pantalla, fmt$, st } from '../ui';

type Hist = Awaited<ReturnType<typeof leerHistorial>>;
const kg = (v: number) => `${v.toLocaleString('es-AR')} kg`;
const pc = (v: number) => `${v.toLocaleString('es-AR', { maximumFractionDigits: 1 })} %`;
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** "2026-12-25" → "Viernes 25/12" */
const nombreDia = (iso: string) =>
  iso ? `${DIAS[new Date(`${iso}T00:00:00Z`).getUTCDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}` : 'Sin fecha';

function Fila({ a, b, fuerte, color }: { a: string; b: string; fuerte?: boolean; color?: string }) {
  return (
    <View style={st.fila}>
      <Text style={fuerte ? { fontWeight: '700' } : undefined}>{a}</Text>
      <Text style={[fuerte ? { fontWeight: '700' } : undefined, color ? { color } : undefined]}>{b}</Text>
    </View>
  );
}

export default function Analisis() {
  const { api, mes, maestros } = useApp();
  const [e, setE] = useState<Estadistica | null>(null);
  const [hist, setHist] = useState<Hist>([]);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true); setError('');
    try {
      const [est, h] = await Promise.all([calcularEstadisticas(api, maestros, mes), leerHistorial(api)]);
      setE(est); setHist(h);
    } catch (x) { setError(String(x)); }
    setCargando(false);
  }, [api, maestros, mes]);
  useEffect(() => { cargar(); }, [cargar]);

  return (
    <Pantalla titulo={`Análisis ${mes.clave}${mes.estado === 'ABIERTO' ? ' (en curso)' : ''}`}>
      <Aviso tipo="error" texto={error} />
      {e && (
        <>
          <View style={st.card}>
            <Text style={{ fontWeight: '700' }}>Ingreso vs egreso de hielo</Text>
            <Fila a="Producido" b={`${e.bolsasProducidas} bolsas · ${kg(e.kgProducidos)}`} />
            <Fila a="Vendido" b={`${e.bolsasVendidas} bolsas · ${kg(e.kgVendidos)}`} />
            <Fila a="Regalado" b={`${e.bolsasRegaladas} bolsas · ${kg(e.kgRegalados)}`} />
            <Fila a="Vendido / producido" b={pc(e.pctVendido)} fuerte />
          </View>
          <View style={st.card}>
            <Text style={{ fontWeight: '700' }}>Bolsas plásticas vacías</Text>
            <Fila a="Compradas" b={`${e.plasticosComprados}`} />
            <Fila a="Perdidas" b={`${e.plasticosPerdidos}`} />
            <Fila a="Pérdida / usadas" b={pc(e.pctPerdida)} fuerte color={e.pctPerdida > 5 ? C.rojo : undefined} />
          </View>
          <View style={st.card}>
            <Text style={{ fontWeight: '700' }}>Plata</Text>
            <Fila a={`Ventas (${e.cantVentas})`} b={fmt$(e.ventas)} />
            <Fila a="Ticket promedio" b={fmt$(e.ticketPromedio)} />
            <Fila a="Precio por kg vendido" b={fmt$(e.precioPorKg)} />
            <Fila a="Gastos" b={fmt$(e.gastos)} />
            {Object.entries(e.gastosPorCategoria).filter(([, v]) => v).map(([c, v]) => (
              <Fila key={c} a={`   ${c}`} b={fmt$(v)} />
            ))}
            <Fila a="Costo por kg producido" b={fmt$(e.costoPorKgProducido)} />
            <Fila a="Luz por kg producido" b={fmt$(e.luzPorKg)} />
            <Fila a="Agua por kg producido" b={fmt$(e.aguaPorKg)} />
            <Fila a="Gasto en bolsas por bolsa producida" b={fmt$(e.bolsasPorBolsa)} />
            <Fila a="Resultado" b={fmt$(e.resultado)} fuerte color={e.resultado < 0 ? C.rojo : C.verde} />
            <Fila a="Margen por kg vendido" b={fmt$(e.margenPorKg)} fuerte />
          </View>
          <View style={st.card}>
            <Text style={{ fontWeight: '700' }}>Por producto</Text>
            {e.productos.map((p) => (
              <View key={p.codigo} style={{ gap: 2, paddingVertical: 4 }}>
                <Text style={{ fontWeight: '600' }}>{p.presentacion}</Text>
                <Fila a="Producidas / vendidas / regaladas" b={`${p.producidas} / ${p.vendidas} / ${p.regaladas}`} />
                <Fila a="Plásticas compradas / perdidas" b={`${p.plasticosComprados} / ${p.plasticosPerdidos}`} />
                <Fila a="Kg vendidos" b={kg(p.kgVendidos)} />
                <Fila a="Ventas · precio promedio" b={`${fmt$(p.ventas)} · ${fmt$(p.precioPromedio)}`} />
              </View>
            ))}
          </View>
          <View style={st.card}>
            <Text style={{ fontWeight: '700' }}>Ventas por proveedor ({e.compradores.length})</Text>
            {e.compradores.length === 0 && <Text>Todavía no hay ventas este mes.</Text>}
            {e.compradores.slice(0, 15).map((c) => (
              <Fila key={c.nombre} a={`${c.nombre} · ${c.compras} compra${c.compras === 1 ? '' : 's'}`}
                b={`${c.bolsas} bolsas · ${kg(c.kg)} · ${fmt$(c.monto)}`} />
            ))}
          </View>
          <View style={st.card}>
            <Text style={{ fontWeight: '700' }}>Bolsas de hielo vendidas por día</Text>
            {e.dias.length === 0 && <Text>Todavía no hay ventas este mes.</Text>}
            {e.dias.map((d, i) => (
              <View key={d.fecha} style={[{ gap: 2, paddingVertical: 6 }, i > 0 && { borderTopWidth: 1, borderColor: C.borde }]}>
                <Fila a={nombreDia(d.fecha)} b={`${d.bolsas} bolsa${d.bolsas === 1 ? '' : 's'}`} fuerte />
                {d.productos.map((p) => (
                  <View key={p.codigo} style={{ gap: 2 }}>
                    <Fila a={p.presentacion} b={`${p.bolsas}`} />
                    {p.compradores.map((q) => (
                      <View key={q.nombre} style={[st.fila, { paddingLeft: 12 }]}>
                        <Text style={[st.ayuda, { flexShrink: 1 }]}>{q.nombre}</Text>
                        <Text style={st.ayuda}>{q.bolsas}</Text>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </>
      )}
      <View style={st.card}>
        <Text style={{ fontWeight: '700' }}>Meses cerrados</Text>
        {hist.length === 0 && <Text style={st.ayuda}>Todavía no hay meses cerrados. Se registran al cerrar cada mes.</Text>}
        {hist.map((h) => (
          <View key={h.mes} style={{ gap: 2, paddingVertical: 4 }}>
            <Text style={{ fontWeight: '600' }}>{h.mes}</Text>
            <Fila a="Kg producidos / vendidos" b={`${kg(h.kgProducidos)} / ${kg(h.kgVendidos)}`} />
            <Fila a="% vendido · % pérdida plásticas" b={`${pc(h.pctVendido)} · ${pc(h.pctPerdida)}`} />
            <Fila a="$ por kg vendido · costo por kg" b={`${fmt$(h.precioPorKg)} · ${fmt$(h.costoPorKg)}`} />
            <Fila a="Resultado" b={fmt$(h.resultado)} color={h.resultado < 0 ? C.rojo : C.verde} />
          </View>
        ))}
      </View>
      <Boton texto="Actualizar" onPress={cargar} cargando={cargando} />
    </Pantalla>
  );
}
