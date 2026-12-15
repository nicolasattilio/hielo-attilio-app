import { createContext, useContext } from 'react';
import type { Maestros, Mes, Perfil } from './data';
import type { GoogleApi } from './google';

export type AppCtx = {
  api: GoogleApi;
  usuario: string;
  perfil: Perfil;
  maestros: Maestros;
  mes: Mes;
  recargar: (clave?: string) => Promise<void>;
};
export const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('Sin contexto');
  return c;
};

/** Ejecuta una acción mostrando cargando/ok/error. */
export async function accion(
  setEstado: (e: { cargando: boolean; ok: string; error: string }) => void,
  fn: () => Promise<string>,
) {
  setEstado({ cargando: true, ok: '', error: '' });
  try {
    const ok = await fn();
    setEstado({ cargando: false, ok, error: '' });
  } catch (e) {
    setEstado({ cargando: false, ok: '', error: e instanceof Error ? e.message : String(e) });
  }
}
