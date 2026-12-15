import { useState } from 'react';
import { hoy, MEDIOS_PAGO, registrarGasto, registrarMovimiento, TIPOS_HIELO, TIPOS_PLASTICO } from '../data';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, Campo, Opciones, Pantalla } from '../ui';

const ETIQUETA: Record<string, string> = {
  PRODUCCION: 'Producción', COMPRA: 'Compra', PERDIDA: 'Pérdida', 'AJUSTE+': 'Ajuste +', 'AJUSTE-': 'Ajuste −',
};

export default function Stock() {
  const { api, mes, maestros, usuario } = useApp();
  const [clase, setClase] = useState<'HIELO' | 'PLASTICO'>('HIELO');
  const [fecha, setFecha] = useState(hoy());
  const [codigo, setCodigo] = useState('');
  const [tipo, setTipo] = useState('PRODUCCION');
  const [cantidad, setCantidad] = useState('');
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState('EFECTIVO');
  const [obs, setObs] = useState('');
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });

  const cambiarClase = (c: string) => {
    setClase(c as 'HIELO' | 'PLASTICO');
    setCodigo('');
    setTipo(c === 'HIELO' ? 'PRODUCCION' : 'COMPRA');
  };
  const tipos = clase === 'HIELO' ? TIPOS_HIELO : TIPOS_PLASTICO;
  const items = clase === 'HIELO'
    ? maestros.productos.map((p) => ({ valor: p.codigo, texto: `${p.nombre} ${p.presentacion}` }))
    : maestros.insumos.map((i) => ({ valor: i.codigo, texto: i.nombre }));

  const guardar = () => accion(setE, async () => {
    const cant = Number(cantidad.replace(',', '.'));
    if (!codigo) throw new Error('Elegí qué bolsa');
    if (!(cant > 0)) throw new Error('La cantidad tiene que ser mayor a 0');
    await registrarMovimiento(api, mes, { fecha, codigo, tipo, cantidad: cant, usuario, obs }, maestros);
    const montoNum = Number(monto.replace(',', '.')) || 0;
    if (clase === 'PLASTICO' && tipo === 'COMPRA' && montoNum > 0) {
      const nombre = maestros.insumos.find((i) => i.codigo === codigo)?.nombre ?? codigo;
      await registrarGasto(api, mes, {
        fecha, categoria: 'Bolsas', proveedor: '', detalle: `${cant} ${nombre}`, monto: montoNum, medio, comprobante: '', usuario,
      });
    }
    setCantidad(''); setObs(''); setMonto('');
    const extra = clase === 'HIELO' && tipo === 'PRODUCCION' ? ' (se descontaron las bolsas plásticas)' : '';
    return `Guardado: ${ETIQUETA[tipo] ?? tipo} de ${cant} ${codigo}${extra}`;
  });

  return (
    <Pantalla titulo="Movimiento de stock">
      <Opciones label="¿De qué?" valor={clase} onChange={cambiarClase}
        opciones={[{ valor: 'HIELO', texto: 'Bolsas de hielo' }, { valor: 'PLASTICO', texto: 'Bolsas plásticas vacías' }]} />
      <Opciones label="Tipo" valor={tipo} onChange={setTipo} opciones={tipos.map((t) => ({ valor: t, texto: ETIQUETA[t] ?? t }))} />
      <Opciones label="Bolsa" valor={codigo} onChange={setCodigo} opciones={items} />
      <Campo label="Cantidad" value={cantidad} onChange={setCantidad} numero />
      {clase === 'PLASTICO' && tipo === 'COMPRA' && (
        <>
          <Campo label="Monto pagado (opcional, se carga como gasto Bolsas)" value={monto} onChange={setMonto} numero />
          {Number(monto) > 0 && (
            <Opciones label="Medio de pago" valor={medio} onChange={setMedio}
              opciones={MEDIOS_PAGO.filter((m) => m !== 'CUENTA CORRIENTE').map((m) => ({ valor: m }))} />
          )}
        </>
      )}
      <Campo label="Fecha (AAAA-MM-DD)" value={fecha} onChange={setFecha} />
      <Campo label="Observaciones" value={obs} onChange={setObs} />
      <Boton texto="Guardar" onPress={guardar} cargando={e.cargando} deshabilitado={mes.estado === 'CERRADO'} />
      <Aviso tipo="ok" texto={e.ok} />
      <Aviso tipo="error" texto={e.error} />
    </Pantalla>
  );
}
