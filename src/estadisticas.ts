// Registro estadístico mensual: rendimiento de producción, ventas, mermas y gastos.
import { DRIVE } from './config';
import { GoogleApi } from './google';
import type { Maestros, Mes } from './data';

const n = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const s = (v: unknown) => (v == null ? '' : String(v));
const div = (a: number, b: number) => (b ? a / b : 0);
const r2 = (v: number) => Math.round(v * 100) / 100;
const pct = (a: number, b: number) => r2(div(a, b) * 100);

/** Categorías de gasto con columna propia en la hoja Estadisticas (el resto va a "Otros"). */
export const CATEGORIAS_FIJAS = ['Agua', 'Luz', 'Bolsas', 'Cuota', 'Item'];

export type EstProducto = {
  codigo: string; presentacion: string; kgUnidad: number;
  producidas: number; vendidas: number; merma: number;
  kgProducidos: number; kgVendidos: number; kgMerma: number;
  pctMerma: number; ventas: number; precioPromedio: number;
};

export type Estadistica = {
  mes: string;
  bolsasProducidas: number; kgProducidos: number;
  bolsasVendidas: number; kgVendidos: number;
  bolsasMerma: number; kgMerma: number;
  pctMerma: number; pctVendido: number;
  cantVentas: number; ventas: number; ticketPromedio: number; precioPorKg: number;
  gastos: number; gastosPorCategoria: Record<string, number>;
  costoPorKgProducido: number; luzPorKg: number; aguaPorKg: number; bolsasPorBolsa: number;
  resultado: number; margenPorKg: number;
  productos: EstProducto[];
};

export const ENCABEZADO = [
  'Mes', 'Bolsas producidas', 'Kg producidos', 'Bolsas vendidas', 'Kg vendidos', 'Bolsas merma', 'Kg merma',
  '% merma (kg)', '% vendido / producido (kg)', 'Cant. ventas', 'Ventas $', 'Ticket promedio $', '$ por kg vendido',
  'Gastos $', ...CATEGORIAS_FIJAS.map((c) => `Gasto ${c}`), 'Gasto otros',
  'Costo por kg producido', 'Luz por kg producido', 'Agua por kg producido', 'Gasto bolsas por bolsa producida',
  'Resultado $', 'Margen por kg vendido', 'Fecha registro',
];
export const ENCABEZADO_PRODUCTOS = [
  'Mes', 'Codigo', 'Presentacion', 'Kg por unidad', 'Producidas', 'Vendidas', 'Merma',
  'Kg producidos', 'Kg vendidos', 'Kg merma', '% merma', 'Ventas $', 'Precio promedio $',
];

export async function calcularEstadisticas(api: GoogleApi, m: Maestros, mes: Mes): Promise<Estadistica> {
  const [movs, ventas, gastos] = await api.batchGet(mes.id, ["'Movimientos stock'!A2:G", 'Ventas!A2:J', 'Gastos!A2:H']);
  const prods = new Map<string, EstProducto>();
  const prod = (codigo: string) => {
    let p = prods.get(codigo);
    if (!p) {
      const mp = m.productos.find((x) => x.codigo === codigo);
      p = {
        codigo, presentacion: mp?.presentacion ?? codigo, kgUnidad: mp?.kgUnidad ?? 0,
        producidas: 0, vendidas: 0, merma: 0, kgProducidos: 0, kgVendidos: 0, kgMerma: 0, pctMerma: 0, ventas: 0, precioPromedio: 0,
      };
      prods.set(codigo, p);
    }
    return p;
  };
  m.productos.forEach((p) => prod(p.codigo));

  for (const r of movs) {
    const codigo = s(r[1]); if (!codigo) continue;
    const tipo = s(r[2]).toUpperCase(); const cant = n(r[3]); const p = prod(codigo);
    if (tipo === 'PRODUCCION') p.producidas += cant;
    else if (tipo === 'VENTA') p.vendidas += cant;
    else if (tipo === 'MERMA') p.merma += cant;
  }
  let cantVentas = 0; let totalVentas = 0;
  for (const r of ventas) {
    if (!s(r[3])) continue;
    cantVentas += 1; totalVentas += n(r[6]); prod(s(r[3])).ventas += n(r[6]);
  }
  const porCat: Record<string, number> = Object.fromEntries([...CATEGORIAS_FIJAS, 'Otros'].map((c) => [c, 0]));
  let totalGastos = 0;
  for (const r of gastos) {
    const monto = n(r[4]); if (!monto) continue;
    const cat = CATEGORIAS_FIJAS.find((c) => c.toLowerCase() === s(r[1]).trim().toLowerCase()) ?? 'Otros';
    porCat[cat] += monto; totalGastos += monto;
  }

  const productos = [...prods.values()].map((p) => {
    p.kgProducidos = p.producidas * p.kgUnidad;
    p.kgVendidos = p.vendidas * p.kgUnidad;
    p.kgMerma = p.merma * p.kgUnidad;
    p.pctMerma = pct(p.kgMerma, p.kgProducidos);
    p.precioPromedio = r2(div(p.ventas, p.vendidas));
    return p;
  });
  const sum = (f: (p: EstProducto) => number) => productos.reduce((a, p) => a + f(p), 0);
  const kgProducidos = sum((p) => p.kgProducidos);
  const kgVendidos = sum((p) => p.kgVendidos);
  const bolsasProducidas = sum((p) => p.producidas);
  const resultado = totalVentas - totalGastos;

  return {
    mes: mes.clave,
    bolsasProducidas, kgProducidos,
    bolsasVendidas: sum((p) => p.vendidas), kgVendidos,
    bolsasMerma: sum((p) => p.merma), kgMerma: sum((p) => p.kgMerma),
    pctMerma: pct(sum((p) => p.kgMerma), kgProducidos),
    pctVendido: pct(kgVendidos, kgProducidos),
    cantVentas, ventas: totalVentas, ticketPromedio: r2(div(totalVentas, cantVentas)), precioPorKg: r2(div(totalVentas, kgVendidos)),
    gastos: totalGastos, gastosPorCategoria: porCat,
    costoPorKgProducido: r2(div(totalGastos, kgProducidos)),
    luzPorKg: r2(div(porCat.Luz, kgProducidos)),
    aguaPorKg: r2(div(porCat.Agua, kgProducidos)),
    bolsasPorBolsa: r2(div(porCat.Bolsas, bolsasProducidas)),
    resultado, margenPorKg: r2(div(resultado, kgVendidos)),
    productos,
  };
}

export function filaEstadistica(e: Estadistica, fecha: string): (string | number)[] {
  return [
    `'${e.mes}`, e.bolsasProducidas, e.kgProducidos, e.bolsasVendidas, e.kgVendidos, e.bolsasMerma, e.kgMerma,
    e.pctMerma, e.pctVendido, e.cantVentas, e.ventas, e.ticketPromedio, e.precioPorKg,
    e.gastos, ...CATEGORIAS_FIJAS.map((c) => e.gastosPorCategoria[c]), e.gastosPorCategoria.Otros,
    e.costoPorKgProducido, e.luzPorKg, e.aguaPorKg, e.bolsasPorBolsa,
    e.resultado, e.margenPorKg, fecha,
  ];
}

/** Guarda (o reemplaza) las estadísticas del mes en Maestros. */
export async function guardarEstadisticas(api: GoogleApi, e: Estadistica, fecha: string) {
  const [gen, det] = await api.batchGet(DRIVE.maestrosId, ['Estadisticas!A1:A', "'Estadisticas productos'!A1:A"]);
  if (!gen.length) await api.update(DRIVE.maestrosId, 'Estadisticas!A1', [ENCABEZADO]);
  if (!det.length) await api.update(DRIVE.maestrosId, "'Estadisticas productos'!A1", [ENCABEZADO_PRODUCTOS]);

  const fila = filaEstadistica(e, fecha);
  const idx = gen.findIndex((r, i) => i > 0 && s(r[0]) === e.mes);
  if (idx > 0) await api.update(DRIVE.maestrosId, `Estadisticas!A${idx + 1}`, [fila]);
  else await api.append(DRIVE.maestrosId, 'Estadisticas!A:A', [fila]);

  const filasProd = e.productos.map((p) => [
    `'${e.mes}`, p.codigo, p.presentacion, p.kgUnidad, p.producidas, p.vendidas, p.merma,
    p.kgProducidos, p.kgVendidos, p.kgMerma, p.pctMerma, p.ventas, p.precioPromedio,
  ]);
  const previas = det.map((r, i) => (i > 0 && s(r[0]) === e.mes ? i + 1 : 0)).filter(Boolean);
  if (previas.length) {
    await api.clear(DRIVE.maestrosId, previas.map((row) => `'Estadisticas productos'!A${row}:M${row}`));
  }
  await api.append(DRIVE.maestrosId, "'Estadisticas productos'!A:A", filasProd);
}

/** Historial de meses cerrados (desde Maestros > Estadisticas). */
export async function leerHistorial(api: GoogleApi) {
  const rows = await api.getValues(DRIVE.maestrosId, 'Estadisticas!A2:AC');
  return rows.filter((r) => s(r[0])).map((r) => ({
    mes: s(r[0]), kgProducidos: n(r[2]), kgVendidos: n(r[4]), pctMerma: n(r[7]), pctVendido: n(r[8]),
    ventas: n(r[10]), gastos: n(r[13]), costoPorKg: n(r[20]), precioPorKg: n(r[12]), resultado: n(r[24]),
  }));
}
