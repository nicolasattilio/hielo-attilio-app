// Reparto del mes al cierre: gastos, inversión (% de lo recaudado) y ganancia dividida entre socios.
import { DRIVE } from './config';
import { GoogleApi } from './google';
import type { Resumen } from './data';

const n = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const s = (v: unknown) => (v == null ? '' : String(v));
const r2 = (v: number) => Math.round(v * 100) / 100;

export type ConfigReparto = { pctInversion: number; socios: { nombre: string; pct: number }[] };
export type Reparto = {
  mes: string;
  recaudado: number;
  gastos: number;
  pctInversion: number;
  inversion: number;
  ganancia: number; // lo que queda para repartir (puede ser negativo)
  socios: { nombre: string; pct: number; monto: number }[];
};

export async function leerConfigReparto(api: GoogleApi): Promise<ConfigReparto> {
  const rows = await api.getValues(DRIVE.maestrosId, 'Reparto!A2:B');
  const val = (k: string) => rows.find((r) => s(r[0]).trim().toLowerCase() === k)?.[1];
  const pct1 = val('% socio 1') === undefined ? 50 : n(val('% socio 1'));
  return {
    pctInversion: val('% inversion') === undefined ? 15 : n(val('% inversion')),
    socios: [
      { nombre: s(val('socio 1')) || 'Socio 1', pct: pct1 },
      { nombre: s(val('socio 2')) || 'Socio 2', pct: 100 - pct1 },
    ],
  };
}

export function calcularReparto(resumen: Pick<Resumen, 'clave' | 'ventas' | 'gastos'>, cfg: ConfigReparto): Reparto {
  const recaudado = resumen.ventas;
  const inversion = r2((recaudado * cfg.pctInversion) / 100);
  const ganancia = r2(recaudado - resumen.gastos - inversion);
  return {
    mes: resumen.clave,
    recaudado,
    gastos: resumen.gastos,
    pctInversion: cfg.pctInversion,
    inversion,
    ganancia,
    socios: cfg.socios.map((x) => ({ ...x, monto: ganancia > 0 ? r2((ganancia * x.pct) / 100) : 0 })),
  };
}

/** Registra (o reemplaza) el reparto del mes en Maestros > Repartos. */
export async function guardarReparto(api: GoogleApi, r: Reparto, fecha: string, usuario: string) {
  const fila = [
    `'${r.mes}`, r.recaudado, r.gastos, r.pctInversion, r.inversion, r.ganancia,
    r.socios[0].nombre, r.socios[0].monto, r.socios[1].nombre, r.socios[1].monto, fecha, usuario,
  ];
  const col = await api.getValues(DRIVE.maestrosId, 'Repartos!A1:A');
  const idx = col.findIndex((x, i) => i > 0 && s(x[0]) === r.mes);
  if (idx > 0) await api.update(DRIVE.maestrosId, `Repartos!A${idx + 1}`, [fila]);
  else await api.append(DRIVE.maestrosId, 'Repartos!A:A', [fila]);
}

export async function leerReparto(api: GoogleApi, mes: string): Promise<Reparto | null> {
  const rows = await api.getValues(DRIVE.maestrosId, 'Repartos!A2:L');
  const r = rows.find((x) => s(x[0]) === mes);
  if (!r) return null;
  return {
    mes, recaudado: n(r[1]), gastos: n(r[2]), pctInversion: n(r[3]), inversion: n(r[4]), ganancia: n(r[5]),
    socios: [
      { nombre: s(r[6]), pct: 0, monto: n(r[7]) },
      { nombre: s(r[8]), pct: 0, monto: n(r[9]) },
    ],
  };
}

export type Fondo = { inicial: number; anterior: number; delMes: number; total: number };

/**
 * Fondo de inversión acumulado: saldo inicial (Maestros > Reparto, fila "Inversion previa")
 * más la inversión registrada en cada mes cerrado anterior a `mes`, más la de `mes`.
 */
export async function leerFondo(api: GoogleApi, mes: string, inversionDelMes: number): Promise<Fondo> {
  const [cfg, reps] = await api.batchGet(DRIVE.maestrosId, ['Reparto!A2:B', 'Repartos!A2:E']);
  const inicial = n(cfg.find((r) => s(r[0]).trim().toLowerCase() === 'inversion previa')?.[1]);
  const anterior = r2(inicial + reps.filter((r) => s(r[0]) && s(r[0]) < mes).reduce((a, r) => a + n(r[4]), 0));
  return { inicial, anterior, delMes: inversionDelMes, total: r2(anterior + inversionDelMes) };
}
