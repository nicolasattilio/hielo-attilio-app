// Lógica de negocio sobre las planillas: un archivo por mes + "Maestros".
import { DRIVE, MESES } from './config';
import { GoogleApi } from './google';
import { calcularEstadisticas, guardarEstadisticas } from './estadisticas';
import { calcularReparto, guardarReparto, leerConfigReparto } from './reparto';

export type Producto = { codigo: string; nombre: string; presentacion: string; precio: number; stockMinimo: number; kgUnidad: number };
export type Insumo = { codigo: string; nombre: string; paraProducto: string; stockMinimo: number };
export type Perfil = 'ADMIN' | 'OPERADOR' | 'CONTABLE';
export type Usuario = { email: string; nombre: string; perfil: Perfil };
export type Cliente = { codigo: string; nombre: string };
export type Mes = { clave: string; nombre: string; id: string; estado: 'ABIERTO' | 'CERRADO' };
export type Maestros = {
  productos: Producto[];
  insumos: Insumo[];
  clientes: Cliente[];
  proveedores: string[];
  categorias: { nombre: string; requiereDetalle: boolean }[];
  meses: { clave: string; archivo: string; estado: string }[];
};
export type StockFila = { codigo: string; inicial: number; entradas: number; salidas: number; perdidas: number; ajustes: number; final: number };
export type Resumen = {
  clave: string;
  estado: string;
  stock: StockFila[];
  ventas: number;
  cobrado: number;
  pendiente: number;
  gastos: number;
  resultado: number;
};

export const TIPOS_HIELO = ['PRODUCCION', 'AJUSTE+', 'AJUSTE-'];
export const TIPOS_PLASTICO = ['COMPRA', 'PERDIDA', 'AJUSTE+', 'AJUSTE-'];
export const MEDIOS_PAGO = ['EFECTIVO', 'TRANSFERENCIA', 'MERCADOPAGO'];

const n = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const s = (v: unknown) => (v == null ? '' : String(v));

/** Fecha de hoy en la hora del celular (toISOString usa UTC y después de las 21 h de Argentina daba el día siguiente). */
export const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const nombreMes = (clave: string) => `${clave} ${MESES[Number(clave.slice(5, 7)) - 1]}`;
export const mesSiguiente = (clave: string) => {
  let [y, m] = clave.split('-').map(Number);
  m += 1;
  if (m > 12) { m = 1; y += 1; }
  return `${y}-${String(m).padStart(2, '0')}`;
};

export async function cargarMaestros(api: GoogleApi): Promise<Maestros> {
  const [prod, cli, prov, cat, meses, ins] = await api.batchGet(DRIVE.maestrosId, [
    'Productos!A2:I', 'Clientes!A2:H', 'Proveedores!A2:F', "'Categorias gasto'!A2:B", 'Meses!A2:E', 'Insumos!A2:E',
  ]);
  return {
    productos: prod
      .filter((r) => s(r[0]) && s(r[7]).toUpperCase() !== 'NO')
      .map((r) => ({ codigo: s(r[0]), nombre: s(r[1]), presentacion: s(r[2]), precio: n(r[4]), stockMinimo: n(r[6]), kgUnidad: n(r[8]) })),
    insumos: ins
      .filter((r) => s(r[0]) && s(r[4]).toUpperCase() !== 'NO')
      .map((r) => ({ codigo: s(r[0]), nombre: s(r[1]), paraProducto: s(r[2]), stockMinimo: n(r[3]) })),
    clientes: cli
      .filter((r) => s(r[1]) && s(r[7]).toUpperCase() !== 'NO')
      .map((r) => ({ codigo: s(r[0]), nombre: s(r[1]) })),
    proveedores: prov.filter((r) => s(r[1]) && s(r[5]).toUpperCase() !== 'NO').map((r) => s(r[1])),
    categorias: cat
      .filter((r) => s(r[0]))
      .map((r) => ({ nombre: s(r[0]), requiereDetalle: s(r[1]).toUpperCase() === 'SI' })),
    meses: meses.filter((r) => s(r[0])).map((r) => ({ clave: s(r[0]), archivo: s(r[1]), estado: s(r[2]) })),
  };
}

async function carpetaAnio(api: GoogleApi, anio: string, crear: boolean) {
  const f = await api.findFile(anio, DRIVE.rootFolderId, true);
  if (f) return f.id;
  if (!crear) throw new Error(`No existe la carpeta ${anio}`);
  return (await api.createFolder(anio, DRIVE.rootFolderId)).id;
}

export async function abrirMes(api: GoogleApi, m: Maestros, clave?: string): Promise<Mes> {
  const reg = clave
    ? m.meses.find((x) => x.clave === clave)
    : [...m.meses].reverse().find((x) => x.estado.toUpperCase() === 'ABIERTO') ?? m.meses[m.meses.length - 1];
  if (!reg) throw new Error('No hay meses cargados en Maestros > Meses');
  const folder = await carpetaAnio(api, reg.clave.slice(0, 4), false);
  const nombre = reg.archivo || nombreMes(reg.clave);
  const f = await api.findFile(nombre, folder);
  if (!f) throw new Error(`No encontré la planilla "${nombre}"`);
  return { clave: reg.clave, nombre, id: f.id, estado: reg.estado.toUpperCase() === 'CERRADO' ? 'CERRADO' : 'ABIERTO' };
}

function asegurarAbierto(mes: Mes) {
  if (mes.estado === 'CERRADO') throw new Error(`El mes ${mes.clave} está cerrado`);
}

const RESTAN_STOCK = ['VENTA', 'REGALO', 'AJUSTE-', 'PERDIDA'];

/** Stock actual (final del mes en curso) de un código, según la hoja Cierre. */
export async function stockActual(api: GoogleApi, mes: Mes, codigo: string) {
  const r = await leerResumen(api, mes);
  return r.stock.find((f) => f.codigo === codigo)?.final ?? 0;
}

/** Impide que una salida deje el stock en negativo. */
export async function verificarStock(api: GoogleApi, mes: Mes, codigo: string, cantidad: number) {
  const hay = await stockActual(api, mes, codigo);
  if (cantidad > hay) throw new Error(`No hay stock suficiente de ${codigo}: quedan ${hay} y querés sacar ${cantidad}`);
}

export async function registrarMovimiento(
  api: GoogleApi, mes: Mes,
  mov: { fecha: string; codigo: string; tipo: string; cantidad: number; referencia?: string; usuario: string; obs?: string; sinVerificar?: boolean },
  m?: Maestros,
) {
  asegurarAbierto(mes);
  if (RESTAN_STOCK.includes(mov.tipo) && !mov.sinVerificar) await verificarStock(api, mes, mov.codigo, mov.cantidad);
  const filas: (string | number)[][] = [
    [mov.fecha, mov.codigo, mov.tipo, mov.cantidad, mov.referencia ?? '', mov.usuario, mov.obs ?? ''],
  ];
  // Producir hielo consume bolsas plásticas vacías del mismo tamaño.
  const plastico = mov.tipo === 'PRODUCCION' ? m?.insumos.find((i) => i.paraProducto === mov.codigo) : undefined;
  if (plastico) {
    filas.push([mov.fecha, plastico.codigo, 'CONSUMO', mov.cantidad, `Producción ${mov.codigo}`, mov.usuario, '']);
  }
  await api.append(mes.id, "'Movimientos stock'!A:G", filas);
}

export async function registrarVenta(
  api: GoogleApi, mes: Mes,
  v: { fecha: string; comprador: string; codigo: string; cantidad: number; precio: number; medio: string; cobrado: boolean; usuario: string },
) {
  asegurarAbierto(mes);
  if (!v.comprador.trim()) throw new Error('Falta el proveedor');
  await verificarStock(api, mes, v.codigo, v.cantidad);
  const nro = 'V' + new Date().toISOString().replace(/\D/g, '').slice(2, 14);
  await api.append(mes.id, 'Ventas!A:J', [[
    v.fecha, nro, v.comprador.trim(), v.codigo, v.cantidad, v.precio, v.cantidad * v.precio, v.medio,
    v.cobrado ? 'COBRADO' : 'PENDIENTE', v.usuario,
  ]]);
  await registrarMovimiento(api, mes, {
    fecha: v.fecha, codigo: v.codigo, tipo: 'VENTA', cantidad: v.cantidad, referencia: nro, usuario: v.usuario, sinVerificar: true,
  });
  return nro;
}

/** Bolsas de hielo regaladas: salen del stock pero no son una venta (no van a la hoja Ventas ni suman plata). */
export async function registrarRegalo(
  api: GoogleApi, mes: Mes,
  g: { fecha: string; codigo: string; cantidad: number; destinatario: string; obs: string; usuario: string },
) {
  await registrarMovimiento(api, mes, {
    fecha: g.fecha, codigo: g.codigo, tipo: 'REGALO', cantidad: g.cantidad, referencia: g.destinatario.trim(), usuario: g.usuario, obs: g.obs.trim(),
  });
}

export async function registrarGasto(
  api: GoogleApi, mes: Mes,
  g: { fecha: string; categoria: string; proveedor: string; detalle: string; monto: number; medio: string; comprobante: string; usuario: string },
) {
  asegurarAbierto(mes);
  await api.append(mes.id, 'Gastos!A:H', [[g.fecha, g.categoria, g.proveedor, g.detalle, g.monto, g.medio, g.comprobante, g.usuario]]);
}

export async function registrarCobro(
  api: GoogleApi, mes: Mes,
  c: { fecha: string; cliente: string; nroVenta: string; monto: number; medio: string; usuario: string },
) {
  asegurarAbierto(mes);
  await api.append(mes.id, 'Cobros!A:F', [[c.fecha, c.cliente, c.nroVenta, c.monto, c.medio, c.usuario]]);
}

export async function leerResumen(api: GoogleApi, mes: Mes): Promise<Resumen> {
  const rows = await api.getValues(mes.id, 'Cierre!A1:G100');
  const stock: StockFila[] = [];
  let i = rows.findIndex((r) => s(r[0]) === 'Codigo') + 1;
  for (; i > 0 && i < rows.length && s(rows[i]?.[0]); i++) {
    const r = rows[i];
    stock.push({ codigo: s(r[0]), inicial: n(r[1]), entradas: n(r[2]), salidas: n(r[3]), perdidas: n(r[4]), ajustes: n(r[5]), final: n(r[6]) });
  }
  const val = (label: string) => n(rows.find((r) => s(r[0]) === label)?.[1]);
  return {
    clave: s(rows[0]?.[1]) || mes.clave,
    estado: s(rows[0]?.[3]) || mes.estado,
    stock,
    ventas: val('Ventas totales'),
    cobrado: val('Cobrado en el mes'),
    pendiente: val('Pendiente de cobro'),
    gastos: val('Gastos totales'),
    resultado: val('Resultado del mes'),
  };
}

/** Arma la hoja "Cierre" completa (con fórmulas) para la lista de productos dada. */
export function hojaCierre(clave: string, codigos: string[]): (string | number)[][] {
  const M = "'Movimientos stock'!";
  const sumTipo = (r: number, t: string) => `SUMIFS(${M}D:D,${M}B:B,A${r},${M}C:C,"${t}")`;
  const out: (string | number)[][] = [
    ['CIERRE DEL MES', `'${clave}`, 'Estado:', 'ABIERTO', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['Codigo', 'Stock inicial', 'Entradas (produccion/compra)', 'Salidas (venta/regalo/consumo)', 'Perdidas', 'Ajustes', 'Stock final'],
  ];
  codigos.forEach((c, k) => {
    const r = 4 + k;
    out.push([
      c,
      `=SUMIFS('Stock inicial'!B:B,'Stock inicial'!A:A,A${r})`,
      `=${sumTipo(r, 'PRODUCCION')}+${sumTipo(r, 'COMPRA')}`,
      `=${sumTipo(r, 'VENTA')}+${sumTipo(r, 'REGALO')}+${sumTipo(r, 'CONSUMO')}`,
      `=${sumTipo(r, 'PERDIDA')}+${sumTipo(r, 'MERMA')}`,
      `=${sumTipo(r, 'AJUSTE+')}-${sumTipo(r, 'AJUSTE-')}`,
      `=B${r}+C${r}-D${r}-E${r}+F${r}`,
    ]);
  });
  const base = out.length + 2; // fila (1-based) de "Ventas totales"
  out.push(['', '', '', '', '', '', ''], ['RESULTADO', '', '', '', '', '', '']);
  out.push(
    ['Ventas totales', '=SUM(Ventas!G:G)', '', '', '', '', ''],
    ['Cobrado en el mes', '=SUMIFS(Ventas!G:G,Ventas!I:I,"COBRADO")+SUM(Cobros!D:D)', '', '', '', '', ''],
    ['Pendiente de cobro', '=SUMIFS(Ventas!G:G,Ventas!I:I,"PENDIENTE")-SUM(Cobros!D:D)', '', '', '', '', ''],
    ['Gastos totales', '=SUM(Gastos!E:E)', '', '', '', '', ''],
    ['Resultado del mes', `=B${base + 1}-B${base + 4}`, '', '', '', '', ''],
  );
  return out;
}

/**
 * Cierra el mes: crea la planilla del mes siguiente (copia vacía), le pasa el stock final
 * como stock inicial y marca el mes actual como CERRADO en la planilla y en Maestros.
 */
export async function cerrarMes(api: GoogleApi, m: Maestros, mes: Mes, usuario: string): Promise<Mes> {
  asegurarAbierto(mes);
  // 1) Registro estadístico del mes que se cierra.
  await guardarEstadisticas(api, await calcularEstadisticas(api, m, mes), hoy());
  const resumen = await leerResumen(api, mes);
  // 2) Reparto: gastos, inversión y ganancia entre socios.
  await guardarReparto(api, calcularReparto(resumen, await leerConfigReparto(api)), hoy(), usuario);
  const finales = new Map(resumen.stock.map((f) => [f.codigo, f.final]));
  const codigos = Array.from(new Set([...m.productos.map((p) => p.codigo), ...m.insumos.map((i) => i.codigo), ...resumen.stock.map((f) => f.codigo)]));

  const sig = mesSiguiente(mes.clave);
  const nombre = nombreMes(sig);
  const folder = await carpetaAnio(api, sig.slice(0, 4), true);
  if (await api.findFile(nombre, folder)) throw new Error(`Ya existe la planilla "${nombre}"`);

  const { id } = await api.copyFile(mes.id, nombre, folder);
  await api.clear(id, ["'Stock inicial'!A2:B", "'Movimientos stock'!A2:G", 'Ventas!A2:J', 'Gastos!A2:H', 'Cobros!A2:F', 'Cierre!A1:G200']);
  await api.update(id, "'Stock inicial'!A2", codigos.map((c) => [c, finales.get(c) ?? 0]));
  await api.update(id, 'Cierre!A1', hojaCierre(sig, codigos));

  await api.update(mes.id, 'Cierre!D1', [['CERRADO']]);
  const fila = m.meses.findIndex((x) => x.clave === mes.clave) + 2;
  if (fila >= 2) await api.update(DRIVE.maestrosId, `Meses!C${fila}:E${fila}`, [['CERRADO', hoy(), usuario]]);
  await api.append(DRIVE.maestrosId, 'Meses!A:E', [[`'${sig}`, nombre, 'ABIERTO', '', '']]);

  return { clave: sig, nombre, id, estado: 'ABIERTO' };
}

/** Bolsas plásticas por debajo del stock mínimo. */
export function plasticosBajos(m: Maestros, stock: StockFila[]) {
  return m.insumos
    .map((i) => ({ ...i, stock: stock.find((f) => f.codigo === i.codigo)?.final ?? 0 }))
    .filter((i) => i.stockMinimo > 0 && i.stock <= i.stockMinimo);
}

// ---- Proveedores (ABM) ------------------------------------------------------------
export type Proveedor = { fila: number; codigo: string; nombre: string; rubro: string; cuit: string; telefono: string; activo: boolean };

/** Todos los proveedores (activos e inactivos) con su fila en la hoja, para el ABM. */
export async function leerProveedores(api: GoogleApi): Promise<Proveedor[]> {
  const rows = await api.getValues(DRIVE.maestrosId, 'Proveedores!A2:F');
  return rows
    .map((r, i) => ({
      fila: i + 2, codigo: s(r[0]), nombre: s(r[1]).trim(), rubro: s(r[2]), cuit: s(r[3]), telefono: s(r[4]),
      activo: s(r[5]).toUpperCase() !== 'NO',
    }))
    .filter((p) => p.nombre);
}

/** Alta (sin fila) o modificación (con fila) de un proveedor. La baja es activo = false. */
export async function guardarProveedor(api: GoogleApi, p: Omit<Proveedor, 'fila' | 'codigo'> & { fila?: number; codigo?: string }, existentes: Proveedor[]) {
  const nombre = p.nombre.trim().replace(/\s+/g, ' ');
  if (!nombre) throw new Error('Falta el nombre');
  const repetido = existentes.find((x) => x.fila !== p.fila && x.nombre.toLowerCase() === nombre.toLowerCase());
  if (repetido) throw new Error(`Ya existe un proveedor "${repetido.nombre}"`);
  const fila = (codigo: string) => [[codigo, nombre, p.rubro.trim(), p.cuit.trim(), p.telefono.trim(), p.activo ? 'SI' : 'NO']];
  if (p.fila) {
    await api.update(DRIVE.maestrosId, `Proveedores!A${p.fila}:F${p.fila}`, fila(p.codigo ?? ''));
  } else {
    const max = existentes.reduce((m, x) => Math.max(m, Number(x.codigo.replace(/\D/g, '')) || 0), 0);
    await api.append(DRIVE.maestrosId, 'Proveedores!A:F', fila('PR' + String(max + 1).padStart(3, '0')));
  }
}

/** Bolsas de hielo por debajo del stock mínimo. */
export function hieloBajo(m: Maestros, stock: StockFila[]) {
  return m.productos
    .map((p) => ({ ...p, stock: stock.find((f) => f.codigo === p.codigo)?.final ?? 0 }))
    .filter((p) => p.stockMinimo > 0 && p.stock <= p.stockMinimo);
}

/** Pestañas que ve cada perfil. */
export const PERMISOS: Record<Perfil, string[]> = {
  ADMIN: ['inicio', 'stock', 'venta', 'gasto', 'analisis', 'cierre', 'proveedores'],
  OPERADOR: ['inicio', 'stock', 'venta'],
  CONTABLE: ['inicio', 'gasto', 'analisis', 'cierre', 'proveedores'],
};
