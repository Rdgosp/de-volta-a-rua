import type { StorageAdapter } from '../contracts';

export class LocalStorageAdapter implements StorageAdapter {
  readonly name = 'localStorage';
  available(): boolean {
    try {
      const k = '__dvr_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  }
  read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  write(key: string, value: string): void {
    localStorage.setItem(key, value);
  }
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

/** Armazenamento em memória: fallback quando o navegador bloqueia storage e nos testes. */
export class MemoryStorageAdapter implements StorageAdapter {
  readonly name = 'memory';
  private map = new Map<string, string>();
  available(): boolean {
    return true;
  }
  read(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  write(key: string, value: string): void {
    this.map.set(key, value);
  }
  remove(key: string): void {
    this.map.delete(key);
  }
}
