// Cliente de datos: todas las lecturas/escrituras pasan por el Apps Script del administrador
// (apps-script/Code.gs), que verifica el usuario y su perfil. La app nunca toca Drive directo.
import { API_URL } from './config';

export type Usuario = { email: string; nombre: string; perfil: 'ADMIN' | 'OPERADOR' | 'CONTABLE' };

export class GoogleApi {
  /** `renovar`: en Android/iOS consigue un token nuevo cuando el actual vence (dura 1 hora). */
  constructor(private token: string, private renovar?: () => Promise<string | null>) {}

  private async call<T>(op: string, args: Record<string, unknown> = {}): Promise<T> {
    try {
      return await this.llamar<T>(op, args);
    } catch (e) {
      if (!this.renovar || !(e instanceof Error) || !/Sesión vencida/.test(e.message)) throw e;
      const nuevo = await this.renovar();
      if (!nuevo) throw e;
      this.token = nuevo;
      return this.llamar<T>(op, args);
    }
  }

  private async llamar<T>(op: string, args: Record<string, unknown>): Promise<T> {
    if (!API_URL) throw new Error('Falta configurar la URL del Apps Script (API_URL en src/config.ts)');
    const res = await fetch(API_URL, {
      method: 'POST',
      // text/plain evita el preflight de CORS, que Apps Script no responde.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: this.token, op, args }),
    });
    if (!res.ok) throw new Error(`Error del servidor (${res.status})`);
    const r = (await res.json()) as { ok: boolean; data?: T; error?: string };
    if (!r.ok) throw new Error(r.error ?? 'Error desconocido');
    return r.data as T;
  }

  yo() {
    return this.call<Usuario>('yo');
  }

  getValues(id: string, range: string) {
    return this.call<string[][]>('getValues', { id, range });
  }

  batchGet(id: string, ranges: string[]) {
    return this.call<string[][][]>('batchGet', { id, ranges });
  }

  async append(id: string, range: string, rows: (string | number)[][]) {
    await this.call('append', { id, range, rows });
  }

  async update(id: string, range: string, rows: (string | number)[][]) {
    await this.call('update', { id, range, rows });
  }

  async clear(id: string, ranges: string[]) {
    await this.call('clear', { id, ranges });
  }

  findFile(name: string, parentId: string, folder = false) {
    return this.call<{ id: string; name: string } | null>('findFile', { name, parentId, folder });
  }

  createFolder(name: string, parentId: string) {
    return this.call<{ id: string }>('createFolder', { name, parentId });
  }

  copyFile(fileId: string, name: string, parentId: string) {
    return this.call<{ id: string }>('copyFile', { fileId, name, parentId });
  }
}
