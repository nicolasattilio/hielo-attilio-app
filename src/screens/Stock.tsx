import { useState } from 'react';
import { hoy, registrarMovimiento } from '../data';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, Campo, Opciones, Pantalla } from '../ui';

/** Carga de producción de bolsas de hielo. Las bolsas plásticas vacías entran por Gasto > Bolsas.
 *  Las correcciones (ajustes) se hacen directo en la planilla. */
export default function Stock() {
  const { api, mes, maestros, usuario, refrescar } = useApp();
  const [fecha, setFecha] = useState(hoy());
  const [codigo, setCodigo] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [obs, setObs] = useState('');
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });

  const guardar = () => accion(setE, async () => {
    const cant = Number(cantidad.replace(',', '.'));
    if (!codigo) throw new Error('Elegí qué bolsa');
    if (!cantidad.trim()) throw new Error('Completá la cantidad');
    if (!(cant > 0) || !Number.isInteger(cant)) throw new Error('La cantidad tiene que ser un número entero mayor a 0');
    await registrarMovimiento(api, mes, { fecha, codigo, tipo: 'PRODUCCION', cantidad: cant, usuario, obs }, maestros);
    setCodigo(''); setCantidad(''); setObs(''); setFecha(hoy());
    refrescar();
    return `Guardada la producción de ${cant} ${codigo} (se descontaron las bolsas plásticas)`;
  });

  return (
    <Pantalla titulo="Producción">
      <Opciones label="Bolsa" valor={codigo} onChange={setCodigo}
        opciones={maestros.productos.map((p) => ({ valor: p.codigo, texto: `${p.nombre} ${p.presentacion}` }))} />
      <Campo label="Cantidad *" value={cantidad} onChange={setCantidad} numero />
      <Campo label="Fecha (AAAA-MM-DD)" value={fecha} onChange={setFecha} />
      <Campo label="Observaciones" value={obs} onChange={setObs} />
      <Boton texto="Guardar" onPress={guardar} cargando={e.cargando} deshabilitado={mes.estado === 'CERRADO' || !cantidad.trim()} />
      <Aviso tipo="ok" texto={e.ok} />
      <Aviso tipo="error" texto={e.error} />
    </Pantalla>
  );
}
