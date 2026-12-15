import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { cerrarMes, leerResumen, mesSiguiente } from '../data';
import { calcularReparto, leerConfigReparto, leerFondo, leerReparto, type Fondo, type Reparto } from '../reparto';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, C, Opciones, Pantalla, fmt$, st } from '../ui';

function TarjetaReparto({ r, titulo, fondo }: { r: Reparto; titulo: string; fondo?: Fondo | null }) {
  const Fila = ({ a, b, fuerte, color }: { a: string; b: string; fuerte?: boolean; color?: string }) => (
    <View style={st.fila}>
      <Text style={fuerte ? { fontWeight: '700' } : undefined}>{a}</Text>
      <Text style={[fuerte ? { fontWeight: '700' } : undefined, color ? { color } : undefined]}>{b}</Text>
    </View>
  );
  return (
    <View style={st.card}>
      <Text style={{ fontWeight: '700' }}>{titulo}</Text>
      <Fila a="Total recaudado" b={fmt$(r.recaudado)} fuerte />
      <Fila a="1. Pago de gastos" b={fmt$(r.gastos)} />
      <Fila a={`2. Inversiones (${r.pctInversion}% de lo recaudado)`} b={fmt$(r.inversion)} />
      <Fila a="3. Ganancia a repartir" b={fmt$(r.ganancia)} fuerte color={r.ganancia < 0 ? C.rojo : C.verde} />
      {r.socios.map((x) => (
        <Fila key={x.nombre} a={`    ${x.nombre}${x.pct ? ` (${x.pct}%)` : ''}`} b={fmt$(x.monto)} />
      ))}
      {r.ganancia < 0 && (
        <Text style={{ color: C.rojo }}>
          Lo recaudado no alcanza para cubrir gastos e inversión: faltan {fmt$(-r.ganancia)}. No hay ganancia para repartir.
        </Text>
      )}
      {fondo && (
        <>
          <Text style={{ fontWeight: '700', marginTop: 8 }}>Fondo de inversión</Text>
          <Fila a="Saldo anterior" b={fmt$(fondo.anterior)} />
          <Fila a={`+ Inversión de ${r.mes}`} b={fmt$(fondo.delMes)} />
          <Fila a="Total acumulado" b={fmt$(fondo.total)} fuerte />
        </>
      )}
    </View>
  );
}

export default function Cierre() {
  const { api, mes, maestros, usuario, recargar } = useApp();
  const [confirmar, setConfirmar] = useState(false);
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });
  const [verMes, setVerMes] = useState(mes.clave);
  const [reparto, setReparto] = useState<Reparto | null>(null);
  const [cerrado, setCerrado] = useState<Reparto | null>(null);
  const [fondo, setFondo] = useState<Fondo | null>(null);
  const [fondoCerrado, setFondoCerrado] = useState<Fondo | null>(null);

  const cargarReparto = useCallback(async () => {
    try {
      let r: Reparto | null;
      if (mes.estado === 'CERRADO') {
        r = await leerReparto(api, mes.clave);
      } else {
        const [res, cfg] = await Promise.all([leerResumen(api, mes), leerConfigReparto(api)]);
        r = calcularReparto(res, cfg);
      }
      setReparto(r);
      if (r) setFondo(await leerFondo(api, r.mes, r.inversion));
    } catch (x) {
      setE({ cargando: false, ok: '', error: String(x) });
    }
  }, [api, mes]);
  useEffect(() => { cargarReparto(); }, [cargarReparto]);

  const cerrar = () => accion(setE, async () => {
    const anterior = mes.clave;
    const nuevo = await cerrarMes(api, maestros, mes, usuario);
    const rc = await leerReparto(api, anterior);
    setCerrado(rc);
    if (rc) setFondoCerrado(await leerFondo(api, rc.mes, rc.inversion));
    setConfirmar(false);
    await recargar(nuevo.clave);
    setVerMes(nuevo.clave);
    return `Mes ${anterior} cerrado y reparto registrado. Ya está abierto ${nuevo.clave} con el stock inicial cargado.`;
  });

  return (
    <Pantalla titulo="Cierre de mes">
      <Opciones label="Mes que estás viendo" valor={verMes}
        onChange={async (c) => { setVerMes(c); setCerrado(null); await recargar(c); }}
        opciones={maestros.meses.map((m) => ({ valor: m.clave, texto: `${m.clave} (${m.estado})` }))} />

      {cerrado && <TarjetaReparto r={cerrado} fondo={fondoCerrado} titulo={`Reparto registrado de ${cerrado.mes}`} />}

      {!cerrado && reparto && (
        <TarjetaReparto r={reparto} fondo={fondo} titulo={mes.estado === 'CERRADO' ? `Reparto registrado de ${mes.clave}` : `Reparto de ${mes.clave} (vista previa)`} />
      )}
      {!cerrado && !reparto && mes.estado === 'CERRADO' && (
        <Text style={st.ayuda}>Este mes se cerró antes de que existiera el registro de reparto.</Text>
      )}

      {mes.estado === 'CERRADO' ? (
        <Text style={st.ayuda}>Este mes ya está cerrado: se puede consultar pero no modificar.</Text>
      ) : !confirmar ? (
        <>
          <Text style={st.ayuda}>
            Al cerrar {mes.clave} se registran el reparto y las estadísticas del mes, se crea la planilla de {mesSiguiente(mes.clave)} con
            el stock final como stock inicial y {mes.clave} queda bloqueado para cargas.
          </Text>
          <Boton texto={`Cerrar ${mes.clave}`} onPress={() => setConfirmar(true)} />
        </>
      ) : (
        <>
          <Text style={[st.label, { fontSize: 15 }]}>¿Seguro? Revisá que estén cargadas todas las ventas, gastos, compras y pérdidas de bolsas.</Text>
          <Boton texto="Sí, cerrar el mes" peligro onPress={cerrar} cargando={e.cargando} />
          <Boton texto="Cancelar" onPress={() => setConfirmar(false)} />
        </>
      )}
      <Aviso tipo="ok" texto={e.ok} />
      <Aviso tipo="error" texto={e.error} />
    </Pantalla>
  );
}
