import { useState } from 'react';
import { Text } from 'react-native';
import { hoy, MEDIOS_PAGO, registrarRegalo, registrarVenta } from '../data';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, Campo, Opciones, Pantalla, fmt$, st } from '../ui';

export default function Venta() {
  const { api, mes, maestros, usuario, refrescar } = useApp();
  const [tipo, setTipo] = useState('VENTA');
  const [obs, setObs] = useState('');
  const [fecha, setFecha] = useState(hoy());
  const [comprador, setComprador] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [codigo, setCodigo] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [precio, setPrecio] = useState('');
  const [medio, setMedio] = useState('EFECTIVO');
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });

  const elegirProducto = (c: string) => {
    setCodigo(c);
    const p = maestros.productos.find((x) => x.codigo === c);
    if (p?.precio) setPrecio(String(p.precio));
  };
  const regalo = tipo === 'REGALO';
  const cambiarTipo = (t: string) => { setTipo(t); setE({ cargando: false, ok: '', error: '' }); };
  const limpiar = () => {
    setTipo('VENTA'); setObs(''); setComprador(''); setBusqueda(''); setCodigo(''); setCantidad(''); setPrecio(''); setMedio('EFECTIVO'); setFecha(hoy());
  };
  const cant = Number(cantidad.replace(',', '.')) || 0;
  const pu = Number(precio.replace(',', '.')) || 0;

  const guardar = () => accion(setE, async () => {
    if (!regalo && !comprador.trim()) throw new Error('Elegí el proveedor');
    if (!codigo) throw new Error('Elegí un producto');
    if (!cantidad.trim()) throw new Error('Completá la cantidad');
    if (!(cant > 0) || !Number.isInteger(cant)) throw new Error('La cantidad tiene que ser un número entero mayor a 0');
    if (regalo) {
      await registrarRegalo(api, mes, { fecha, codigo, cantidad: cant, destinatario: comprador, obs, usuario });
      limpiar();
      refrescar();
      return `Regalo guardado: ${cant} ${codigo} (se descontó del stock, sin sumar a las ventas)`;
    }
    if (!precio.trim()) throw new Error('Completá el precio unitario');
    if (!(pu > 0)) throw new Error('El precio unitario tiene que ser mayor a 0');
    const cobrado = true;
    const nro = await registrarVenta(api, mes, { fecha, comprador, codigo, cantidad: cant, precio: pu, medio, cobrado, usuario });
    // Formulario limpio para la próxima venta: no arrastrar datos de la anterior.
    limpiar();
    refrescar();
    return `Venta ${nro} guardada (${fmt$(cant * pu)})`;
  });

  return (
    <Pantalla titulo={regalo ? 'Bolsas regaladas' : 'Nueva venta'}>
      <Opciones label="¿Se vendió o se regaló?" valor={tipo} onChange={cambiarTipo}
        opciones={[{ valor: 'VENTA', texto: 'Venta' }, { valor: 'REGALO', texto: 'Regalo' }]} />
      {maestros.proveedores.length > 8 && <Campo label="Buscar proveedor" value={busqueda} onChange={setBusqueda} />}
      <Opciones label={regalo ? '¿A quién? (opcional)' : 'Proveedor'} valor={comprador}
        onChange={(c) => setComprador(regalo && c === comprador ? '' : c)}
        opciones={['Consumidor final', ...maestros.proveedores]
          .filter((nombre) => !busqueda.trim() || nombre === comprador || nombre.toLowerCase().includes(busqueda.trim().toLowerCase()))
          .map((nombre) => ({ valor: nombre }))} />
      <Opciones label="Producto" valor={codigo} onChange={elegirProducto}
        opciones={maestros.productos.map((p) => ({ valor: p.codigo, texto: `${p.nombre} ${p.presentacion}` }))} />
      <Campo label="Cantidad *" value={cantidad} onChange={setCantidad} numero />
      {!regalo && <Campo label="Precio unitario *" value={precio} onChange={setPrecio} numero />}
      {!regalo && <Opciones label="Medio de pago" valor={medio} onChange={setMedio} opciones={MEDIOS_PAGO.map((m) => ({ valor: m }))} />}
      {regalo && <Campo label="Observaciones" value={obs} onChange={setObs} />}
      <Campo label="Fecha (AAAA-MM-DD)" value={fecha} onChange={setFecha} />
      {!regalo && <Text style={[st.label, { fontSize: 16 }]}>Total: {fmt$(cant * pu)}</Text>}
      <Boton texto={regalo ? 'Guardar regalo' : 'Guardar venta'} onPress={guardar} cargando={e.cargando} deshabilitado={mes.estado === 'CERRADO' || !cantidad.trim() || (!regalo && !precio.trim())} />
      <Aviso tipo="ok" texto={e.ok} />
      <Aviso tipo="error" texto={e.error} />
    </Pantalla>
  );
}
