// Registro estadístico mensual: rendimiento de producción, ventas, pérdidas de bolsas plásticas y gastos.
import { DRIVE } from './config';
import { GoogleApi } from './google';
import type { Maestros, Mes } from './data';

const n = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const s = (v: unknown) => (v == null ? '' : String(v));
const div = (a: number, b: number) => (b ? a / b : 0);
const r2 = (v: number) => Math.round(v * 100) / 100;
/** Fecha de la planilla a AAAA-MM-DD: llega como número de serie de Sheets, o como texto si se cargó a mano. */
const aIso = (v: unknown) => {
  if (typeof v === 'number' && v > 0) return new Date((Math.floor(v) - 25569) * 86400000).toISOString().slice(0, 10);
  const t = s(v).trim();
  const dmy = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : '';
};
const pct = (a: number, b: number) => r2(div(a, b) * 100);

/** Categorías de gasto con columna propia en la hoja Estadisticas (el resto va a "Otros"). */
export const CATEGORIAS_FIJAS = ['Agua', 'Luz', 'Bolsas', 'Cuota', 'Item'];

export type EstProducto = {
  codigo: string; presentacion: string; kgUnidad: number;
  producidas: number; vendidas: number; regaladas: number;
  kgProducidos: number; kgVendidos: number;
  plasticosComprados: number; plasticosConsumidos: number; plasticosPerdidos: number; pctPerdida: number;
  ventas: number; precioPromedio: number;
};

export type Estadistica = {
  mes: string;
  bolsasProducidas: number; kgProducidos: number;
  bolsasVendidas: number; kgVendidos: number;
  bolsasRegaladas: number; kgRegalados: number;
  plasticosComprados: number; plasticosPerdidos: number;
  pctPerdida: number; pctVendido: number;
  cantVentas: number; ventas: number; ticketPromedio: number; precioPorKg: number;
  gastos: number; gastosPorCategoria: Record<string, number>;
  costoPorKgProducido: number; luzPorKg: number; aguaPorKg: number; bolsasPorBolsa: number;
  resultado: number; margenPorKg: number;
  productos: EstProducto[];
  compradores: EstComprador[];
  dias: EstDia[];
};

/** Bolsas de hielo vendidas en un día (fecha AAAA-MM-DD; vacía si la planilla no tiene una fecha válida). */
export type EstDia = { fecha: string; bolsas: number; productos: EstDiaProducto[] };
export type EstDiaProducto = { codigo: string; presentacion: string; bolsas: number; compradores: { nombre: string; bolsas: number }[] };

export type EstComprador = { nombre: string; compras: number; bolsas: number; kg: number; monto: number };
export const ENCABEZADO_COMPRADORES = ['Mes', 'Proveedor', 'Compras', 'Bolsas', 'Kg', 'Monto $'];

export const ENCABEZADO = [
  'Mes', 'Bolsas producidas', 'Kg producidos', 'Bolsas vendidas', 'Kg vendidos', 'Plasticas compradas', 'Plasticas perdidas',
  '% perdida plasticas', '% vendido / producido (kg)', 'Cant. ventas', 'Ventas $', 'Ticket promedio $', '$ por kg vendido',
  'Gastos $', ...CATEGORIAS_FIJAS.map((c) => `Gasto ${c}`), 'Gasto otros',
  'Costo por kg producido', 'Luz por kg producido', 'Agua por kg producido', 'Gasto bolsas por bolsa producida',
  'Resultado $', 'Margen por kg vendido', 'Fecha registro',
];
export const ENCABEZADO_PRODUCTOS = [
  'Mes', 'Codigo', 'Presentacion', 'Kg por unidad', 'Producidas', 'Vendidas', 'Plasticas compradas',
  'Kg producidos', 'Kg vendidos', 'Plasticas perdidas', '% perdida plasticas', 'Ventas $', 'Precio promedio $',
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
        producidas: 0, vendidas: 0, regaladas: 0, kgProducidos: 0, kgVendidos: 0,
        plasticosComprados: 0, plasticosConsumidos: 0, plasticosPerdidos: 0, pctPerdida: 0, ventas: 0, precioPromedio: 0,
      };
      prods.set(codigo, p);
    }
    return p;
  };
  m.productos.forEach((p) => prod(p.codigo));

  // Las bolsas plásticas vacías se cuentan dentro del producto de hielo que llenan.
  const plasticoDe = new Map(m.insumos.map((i) => [i.codigo, i.paraProducto]));
  for (const r of movs) {
    const codigo = s(r[1]); if (!codigo) continue;
    const tipo = s(r[2]).toUpperCase(); const cant = n(r[3]);
    const hielo = plasticoDe.get(codigo);
    if (hielo) {
      const p = prod(hielo);
      if (tipo === 'COMPRA') p.plasticosComprados += cant;
      else if (tipo === 'CONSUMO') p.plasticosConsumidos += cant;
      else if (tipo === 'PERDIDA') p.plasticosPerdidos += cant;
      continue;
    }
    const p = prod(codigo);
    if (tipo === 'PRODUCCION') p.producidas += cant;
    else if (tipo === 'VENTA') p.vendidas += cant;
    else if (tipo === 'REGALO') p.regaladas += cant;
  }
  let cantVentas = 0; let totalVentas = 0;
  const compradores = new Map<string, EstComprador>();
  // fecha → código → comprador (clave sin mayúsculas) → bolsas
  const porDia = new Map<string, Map<string, Map<string, number>>>();
  for (const r of ventas) {
    if (!s(r[3])) continue;
    cantVentas += 1; totalVentas += n(r[6]); prod(s(r[3])).ventas += n(r[6]);
    // Agrupa por comprador sin distinguir mayúsculas ni espacios de más.
    const nombre = s(r[2]).trim().replace(/\s+/g, ' ') || 'Sin nombre';
    const clave = nombre.toLowerCase();
    const c = compradores.get(clave) ?? { nombre, compras: 0, bolsas: 0, kg: 0, monto: 0 };
    c.compras += 1; c.bolsas += n(r[4]); c.kg += n(r[4]) * prod(s(r[3])).kgUnidad; c.monto += n(r[6]);
    compradores.set(clave, c);
    const fecha = aIso(r[0]);
    const dia = porDia.get(fecha) ?? new Map<string, Map<string, number>>();
    const delProducto = dia.get(s(r[3])) ?? new Map<string, number>();
    delProducto.set(clave, (delProducto.get(clave) ?? 0) + n(r[4]));
    dia.set(s(r[3]), delProducto);
    porDia.set(fecha, dia);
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
    p.pctPerdida = pct(p.plasticosPerdidos, p.plasticosConsumidos + p.plasticosPerdidos);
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
    bolsasRegaladas: sum((p) => p.regaladas), kgRegalados: sum((p) => p.regaladas * p.kgUnidad),
    plasticosComprados: sum((p) => p.plasticosComprados), plasticosPerdidos: sum((p) => p.plasticosPerdidos),
    pctPerdida: pct(sum((p) => p.plasticosPerdidos), sum((p) => p.plasticosConsumidos + p.plasticosPerdidos)),
    pctVendido: pct(kgVendidos, kgProducidos),
    cantVentas, ventas: totalVentas, ticketPromedio: r2(div(totalVentas, cantVentas)), precioPorKg: r2(div(totalVentas, kgVendidos)),
    gastos: totalGastos, gastosPorCategoria: porCat,
    costoPorKgProducido: r2(div(totalGastos, kgProducidos)),
    luzPorKg: r2(div(porCat.Luz, kgProducidos)),
    aguaPorKg: r2(div(porCat.Agua, kgProducidos)),
    bolsasPorBolsa: r2(div(porCat.Bolsas, bolsasProducidas)),
    resultado, margenPorKg: r2(div(resultado, kgVendidos)),
    productos,
    compradores: [...compradores.values()].sort((a, b) => b.monto - a.monto || b.kg - a.kg),
    // Del día más reciente al más viejo; los productos, en el orden de Maestros.
    dias: [...porDia.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([fecha, dia]) => {
      const delDia = productos.filter((p) => dia.has(p.codigo)).map((p) => {
        const quienes = [...(dia.get(p.codigo) ?? [])]
          .map(([clave, bolsas]) => ({ nombre: compradores.get(clave)?.nombre ?? clave, bolsas }))
          .sort((a, b) => b.bolsas - a.bolsas);
        return { codigo: p.codigo, presentacion: p.presentacion, bolsas: quienes.reduce((a, q) => a + q.bolsas, 0), compradores: quienes };
      });
      return { fecha, bolsas: delDia.reduce((a, p) => a + p.bolsas, 0), productos: delDia };
    }),
  };
}

export function filaEstadistica(e: Estadistica, fecha: string): (string | number)[] {
  return [
    `'${e.mes}`, e.bolsasProducidas, e.kgProducidos, e.bolsasVendidas, e.kgVendidos, e.plasticosComprados, e.plasticosPerdidos,
    e.pctPerdida, e.pctVendido, e.cantVentas, e.ventas, e.ticketPromedio, e.precioPorKg,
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
    `'${e.mes}`, p.codigo, p.presentacion, p.kgUnidad, p.producidas, p.vendidas, p.plasticosComprados,
    p.kgProducidos, p.kgVendidos, p.plasticosPerdidos, p.pctPerdida, p.ventas, p.precioPromedio,
  ]);
  const previas = det.map((r, i) => (i > 0 && s(r[0]) === e.mes ? i + 1 : 0)).filter(Boolean);
  if (previas.length) {
    await api.clear(DRIVE.maestrosId, previas.map((row) => `'Estadisticas productos'!A${row}:M${row}`));
  }
  await api.append(DRIVE.maestrosId, "'Estadisticas productos'!A:A", filasProd);

  const [comp] = await api.batchGet(DRIVE.maestrosId, ["'Estadisticas compradores'!A1:A"]);
  if (!comp.length) await api.update(DRIVE.maestrosId, "'Estadisticas compradores'!A1", [ENCABEZADO_COMPRADORES]);
  const previasComp = comp.map((r, i) => (i > 0 && s(r[0]) === e.mes ? i + 1 : 0)).filter(Boolean);
  if (previasComp.length) {
    await api.clear(DRIVE.maestrosId, previasComp.map((row) => `'Estadisticas compradores'!A${row}:F${row}`));
  }
  if (e.compradores.length) {
    await api.append(DRIVE.maestrosId, "'Estadisticas compradores'!A:A",
      e.compradores.map((c) => [`'${e.mes}`, c.nombre, c.compras, c.bolsas, c.kg, c.monto]));
  }
}

/** Historial de meses cerrados (desde Maestros > Estadisticas). */
export async function leerHistorial(api: GoogleApi) {
  const rows = await api.getValues(DRIVE.maestrosId, 'Estadisticas!A2:AC');
  return rows.filter((r) => s(r[0])).map((r) => ({
    mes: s(r[0]), kgProducidos: n(r[2]), kgVendidos: n(r[4]), pctPerdida: n(r[7]), pctVendido: n(r[8]),
    ventas: n(r[10]), gastos: n(r[13]), costoPorKg: n(r[20]), precioPorKg: n(r[12]), resultado: n(r[24]),
  }));
}
