import { useState } from 'react';
import { hoy, MEDIOS_PAGO, registrarCobro } from '../data';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, Campo, Opciones, Pantalla } from '../ui';

export default function Cobro() {
  const { api, mes, maestros, usuario } = useApp();
  const [fecha, setFecha] = useState(hoy());
  const [cliente, setCliente] = useState('');
  const [nroVenta, setNroVenta] = useState('');
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState('EFECTIVO');
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });

  const guardar = () => accion(setE, async () => {
    const m = Number(monto.replace(',', '.'));
    if (!cliente) throw new Error('Elegí un cliente');
    if (!(m > 0)) throw new Error('El monto tiene que ser mayor a 0');
    await registrarCobro(api, mes, { fecha, cliente, nroVenta, monto: m, medio, usuario });
    setMonto(''); setNroVenta('');
    return 'Cobro guardado';
  });

  return (
    <Pantalla titulo="Cobro de cuenta corriente">
      <Opciones label="Cliente" valor={cliente} onChange={setCliente} opciones={maestros.clientes.map((c) => ({ valor: c.nombre }))} />
      <Campo label="Nro de venta (opcional)" value={nroVenta} onChange={setNroVenta} />
      <Campo label="Monto" value={monto} onChange={setMonto} numero />
      <Opciones label="Medio de pago" valor={medio} onChange={setMedio} opciones={MEDIOS_PAGO.filter((m) => m !== 'CUENTA CORRIENTE').map((m) => ({ valor: m }))} />
      <Campo label="Fecha (AAAA-MM-DD)" value={fecha} onChange={setFecha} />
      <Boton texto="Guardar cobro" onPress={guardar} cargando={e.cargando} deshabilitado={mes.estado === 'CERRADO'} />
      <Aviso tipo="ok" texto={e.ok} />
      <Aviso tipo="error" texto={e.error} />
    </Pantalla>
  );
}
