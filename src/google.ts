// Cliente mínimo de Google Sheets y Drive (REST) usando el token del usuario.
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';

export class GoogleApi {
  constructor(private token: string) {}

  private async req<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Google API ${res.status}: ${body.slice(0, 300)}`);
    }
    return (res.status === 204 ? undefined : await res.json()) as T;
  }

  async getValues(id: string, range: string): Promise<string[][]> {
    const r = await this.req<{ values?: string[][] }>(
      `${SHEETS}/${id}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE`,
    );
    return r.values ?? [];
  }

  async batchGet(id: string, ranges: string[]): Promise<string[][][]> {
    const q = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
    const r = await this.req<{ valueRanges: { values?: string[][] }[] }>(
      `${SHEETS}/${id}/values:batchGet?${q}&valueRenderOption=UNFORMATTED_VALUE`,
    );
    return r.valueRanges.map((v) => v.values ?? []);
  }

  async append(id: string, range: string, rows: (string | number)[][]) {
    await this.req(
      `${SHEETS}/${id}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      { method: 'POST', body: JSON.stringify({ values: rows }) },
    );
  }

  async update(id: string, range: string, rows: (string | number)[][]) {
    await this.req(
      `${SHEETS}/${id}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
      { method: 'PUT', body: JSON.stringify({ values: rows }) },
    );
  }

  async clear(id: string, ranges: string[]) {
    await this.req(`${SHEETS}/${id}/values:batchClear`, {
      method: 'POST',
      body: JSON.stringify({ ranges }),
    });
  }

  async findFile(name: string, parentId: string, folder = false) {
    const mime = folder
      ? 'application/vnd.google-apps.folder'
      : 'application/vnd.google-apps.spreadsheet';
    const q = `name = '${name.replace(/'/g, "\\'")}' and '${parentId}' in parents and mimeType = '${mime}' and trashed = false`;
    const r = await this.req<{ files: { id: string; name: string }[] }>(
      `${DRIVE}?q=${encodeURIComponent(q)}&fields=files(id,name)`,
    );
    return r.files[0] ?? null;
  }

  async createFolder(name: string, parentId: string) {
    return this.req<{ id: string }>(`${DRIVE}?fields=id`, {
      method: 'POST',
      body: JSON.stringify({
        name,
        parents: [parentId],
        mimeType: 'application/vnd.google-apps.folder',
      }),
    });
  }

  async copyFile(fileId: string, name: string, parentId: string) {
    return this.req<{ id: string }>(`${DRIVE}/${fileId}/copy?fields=id`, {
      method: 'POST',
      body: JSON.stringify({ name, parents: [parentId] }),
    });
  }
}
