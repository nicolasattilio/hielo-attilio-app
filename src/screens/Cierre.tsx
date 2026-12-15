import { useState } from 'react';
import { Text } from 'react-native';
import { cerrarMes, mesSiguiente } from '../data';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, Opciones, Pantalla, st } from '../ui';

export default function Cierre() {
  const { api, mes, maestros, usuario, recargar } = useApp();
  const [confirmar, setConfirmar] = useState(false);
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });
  const [verMes, setVerMes] = useState(mes.clave);

  const cerrar = () => accion(setE, async () => {
    const nuevo = await cerrarMes(api, maestros, mes, usuario);
    setConfirmar(false);
    await recargar(nuevo.clave);
    setVerMes(nuevo.clave);
    return `Mes ${mes.clave} cerrado. Ya está abierto ${nuevo.clave} con el stock inicial cargado.`;
  });

  return (
    <Pantalla titulo="Cierre de mes">
      <Opciones label="Mes que estás viendo" valor={verMes}
        onChange={async (c) => { setVerMes(c); await recargar(c); }}
        opciones={maestros.meses.map((m) => ({ valor: m.clave, texto: `${m.clave} (${m.estado})` }))} />
      {mes.estado === 'CERRADO' ? (
        <Text style={st.ayuda}>Este mes ya está cerrado: se puede consultar pero no modificar.</Text>
      ) : !confirmar ? (
        <>
          <Text style={st.ayuda}>
            Al cerrar {mes.clave} se crea la planilla de {mesSiguiente(mes.clave)}, se guardan las estadísticas del mes (pestaña Análisis), se pasa el stock final como stock inicial
            y {mes.clave} queda bloqueado para cargas desde la app.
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
