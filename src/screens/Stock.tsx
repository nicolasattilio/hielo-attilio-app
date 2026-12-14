import { useState } from 'react';
import { hoy, registrarMovimiento, TIPOS_MOV } from '../data';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, Campo, Opciones, Pantalla } from '../ui';

export default function Stock() {
  const { api, mes, maestros, usuario } = useApp();
  const [fecha, setFecha] = useState(hoy());
  const [codigo, setCodigo] = useState('');
  const [tipo, setTipo] = useState<string>('PRODUCCION');
  const [cantidad, setCantidad] = useState('');
  const [obs, setObs] = useState('');
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });

  const guardar = () => accion(setE, async () => {
    const cant = Number(cantidad.replace(',', '.'));
    if (!codigo) throw new Error('Elegí un producto');
    if (!(cant > 0)) throw new Error('La cantidad tiene que ser mayor a 0');
    await registrarMovimiento(api, mes, { fecha, codigo, tipo, cantidad: cant, usuario, obs });
    setCantidad(''); setObs('');
    return `Guardado: ${tipo} de ${cant} ${codigo}`;
  });

  return (
    <Pantalla titulo="Movimiento de stock">
      <Opciones label="Tipo" valor={tipo} onChange={setTipo} opciones={TIPOS_MOV.map((t) => ({ valor: t }))} />
      <Opciones label="Producto" valor={codigo} onChange={setCodigo}
        opciones={maestros.productos.map((p) => ({ valor: p.codigo, texto: `${p.nombre} ${p.presentacion}` }))} />
      <Campo label="Cantidad" value={cantidad} onChange={setCantidad} numero />
      <Campo label="Fecha (AAAA-MM-DD)" value={fecha} onChange={setFecha} />
      <Campo label="Observaciones" value={obs} onChange={setObs} />
      <Boton texto="Guardar" onPress={guardar} cargando={e.cargando} deshabilitado={mes.estado === 'CERRADO'} />
      <Aviso tipo="ok" texto={e.ok} />
      <Aviso tipo="error" texto={e.error} />
    </Pantalla>
  );
}
