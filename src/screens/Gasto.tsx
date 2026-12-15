import { useState } from 'react';
import { hoy, MEDIOS_PAGO, registrarGasto } from '../data';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, Campo, Opciones, Pantalla } from '../ui';

export default function Gasto() {
  const { api, mes, maestros, usuario } = useApp();
  const [fecha, setFecha] = useState(hoy());
  const [categoria, setCategoria] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [detalle, setDetalle] = useState('');
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState('EFECTIVO');
  const [comprobante, setComprobante] = useState('');
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });

  const requiereDetalle = maestros.categorias.find((c) => c.nombre === categoria)?.requiereDetalle ?? false;

  const guardar = () => accion(setE, async () => {
    const m = Number(monto.replace(',', '.'));
    if (!categoria) throw new Error('Elegí una categoría');
    if (requiereDetalle && !detalle.trim()) throw new Error(`Para "${categoria}" tenés que escribir una descripción`);
    if (!(m > 0)) throw new Error('El monto tiene que ser mayor a 0');
    await registrarGasto(api, mes, { fecha, categoria, proveedor, detalle, monto: m, medio, comprobante, usuario });
    setMonto(''); setDetalle(''); setComprobante('');
    return 'Gasto guardado';
  });

  return (
    <Pantalla titulo="Nuevo gasto">
      <Opciones label="Categoría" valor={categoria} onChange={setCategoria} opciones={maestros.categorias.map((c) => ({ valor: c.nombre }))} />
      {maestros.proveedores.length > 0 && (
        <Opciones label="Proveedor" valor={proveedor} onChange={setProveedor} opciones={maestros.proveedores.map((p) => ({ valor: p }))} />
      )}
      <Campo label={requiereDetalle ? 'Descripción (obligatoria)' : 'Descripción (opcional)'} value={detalle} onChange={setDetalle} />
      <Campo label="Monto" value={monto} onChange={setMonto} numero />
      <Opciones label="Medio de pago" valor={medio} onChange={setMedio} opciones={MEDIOS_PAGO.filter((m) => m !== 'CUENTA CORRIENTE').map((m) => ({ valor: m }))} />
      <Campo label="Comprobante (opcional)" value={comprobante} onChange={setComprobante} />
      <Campo label="Fecha (AAAA-MM-DD)" value={fecha} onChange={setFecha} />
      <Boton texto="Guardar gasto" onPress={guardar} cargando={e.cargando} deshabilitado={mes.estado === 'CERRADO'} />
      <Aviso tipo="ok" texto={e.ok} />
      <Aviso tipo="error" texto={e.error} />
    </Pantalla>
  );
}
