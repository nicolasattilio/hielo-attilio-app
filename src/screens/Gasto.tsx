import { useState } from 'react';
import { hoy, MEDIOS_PAGO, registrarGasto, registrarMovimiento } from '../data';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, Campo, Opciones, Pantalla } from '../ui';

export default function Gasto() {
  const { api, mes, maestros, usuario, refrescar } = useApp();
  const [fecha, setFecha] = useState(hoy());
  const [categoria, setCategoria] = useState('');
  const [detalle, setDetalle] = useState('');
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState('EFECTIVO');
  const [comprobante, setComprobante] = useState('');
  const [bolsas, setBolsas] = useState<Record<string, string>>({});
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });
  // Compra de bolsas plásticas vacías: se carga acá y suma al stock de cada tamaño.
  const esBolsas = categoria.toLowerCase() === 'bolsas';
  const cantidades = maestros.insumos
    .map((i) => ({ ...i, cant: Number((bolsas[i.codigo] ?? '').replace(',', '.')) || 0 }))
    .filter((i) => i.cant > 0);

  const requiereDetalle = maestros.categorias.find((c) => c.nombre === categoria)?.requiereDetalle ?? false;

  const guardar = () => accion(setE, async () => {
    const m = Number(monto.replace(',', '.'));
    if (!categoria) throw new Error('Elegí una categoría');
    if (requiereDetalle && !detalle.trim()) throw new Error(`Para "${categoria}" tenés que escribir una descripción`);
    if (!(m > 0)) throw new Error('El monto tiene que ser mayor a 0');
    if (esBolsas && cantidades.length === 0) throw new Error('Cargá cuántas bolsas plásticas compraste');
    if (esBolsas && cantidades.some((i) => !Number.isInteger(i.cant))) throw new Error('Las cantidades de bolsas tienen que ser enteras');
    const resumen = cantidades.map((i) => `${i.cant} ${i.nombre}`).join(', ');
    const det = esBolsas ? [resumen, detalle.trim()].filter(Boolean).join(' · ') : detalle;
    await registrarGasto(api, mes, { fecha, categoria, proveedor: '', detalle: det, monto: m, medio, comprobante, usuario });
    for (const i of cantidades) {
      await registrarMovimiento(api, mes, { fecha, codigo: i.codigo, tipo: 'COMPRA', cantidad: i.cant, referencia: 'Gasto Bolsas', usuario });
    }
    setMonto(''); setDetalle(''); setComprobante(''); setBolsas({});
    refrescar();
    return esBolsas ? `Gasto guardado y sumado al stock: ${resumen}` : 'Gasto guardado';
  });

  return (
    <Pantalla titulo="Nuevo gasto">
      <Opciones label="Categoría" valor={categoria} onChange={setCategoria} opciones={maestros.categorias.map((c) => ({ valor: c.nombre }))} />
      {esBolsas && maestros.insumos.map((i) => (
        <Campo key={i.codigo} label={`Cantidad ${i.nombre}`} value={bolsas[i.codigo] ?? ''} numero
          onChange={(v) => setBolsas({ ...bolsas, [i.codigo]: v })} />
      ))}
      <Campo label={requiereDetalle ? 'Descripción (obligatoria)' : 'Descripción (opcional)'} value={detalle} onChange={setDetalle} />
      <Campo label="Monto" value={monto} onChange={setMonto} numero />
      <Opciones label="Medio de pago" valor={medio} onChange={setMedio} opciones={MEDIOS_PAGO.map((m) => ({ valor: m }))} />
      <Campo label="Comprobante (opcional)" value={comprobante} onChange={setComprobante} />
      <Campo label="Fecha (AAAA-MM-DD)" value={fecha} onChange={setFecha} />
      <Boton texto="Guardar gasto" onPress={guardar} cargando={e.cargando} deshabilitado={mes.estado === 'CERRADO'} />
      <Aviso tipo="ok" texto={e.ok} />
      <Aviso tipo="error" texto={e.error} />
    </Pantalla>
  );
}
