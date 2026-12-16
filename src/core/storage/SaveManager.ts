import type { PlayerProfile, StorageAdapter } from '../contracts';
import { createDefaultProfile, migrate, SAVE_VERSION, type SaveFile } from './saveSchema';

/**
 * As versões experimentais (v0.2 em /v02/, v0.3 em /v03/, v0.4 em /v04/) dividem o mesmo domínio com a estável.
 * Para nunca mexer no progresso das outras, cada uma grava em chaves próprias e, na primeira
 * abertura, só LÊ o save mais recente disponível (v0.3, senão v0.2, senão a estável) para começar com o mesmo progresso.
 */
const EXPERIMENTAL = typeof __CHANNEL__ !== 'undefined' && __CHANNEL__ === 'experimental';
export const STABLE_SAVE_KEY = 'dvr.save';
export const V02_SAVE_KEY = 'dvr.x.save';
export const V03_SAVE_KEY = 'dvr.x3.save';
export const SAVE_KEY = EXPERIMENTAL ? 'dvr.x4.save' : STABLE_SAVE_KEY;
export const BACKUP_KEY = `${SAVE_KEY}.backup`;

export interface LoadReport {
  source: 'save' | 'backup' | 'imported' | 'new';
  warning?: string;
}

/**
 * Salvamento local versionado.
 * - Mantém uma cópia de segurança da última gravação válida.
 * - Migra formatos antigos.
 * - Nunca apaga o save em caso de erro de leitura: preserva o texto bruto em dvr.save.corrupt.
 */
export class SaveManager {
  profile: PlayerProfile;
  lastReport: LoadReport = { source: 'new' };
  persistent: boolean;
  private listeners = new Set<(p: PlayerProfile) => void>();
  private importKeys: string[];

  constructor(
    private storage: StorageAdapter,
    fallback?: StorageAdapter,
    /** Chave(s) de onde copiar o progresso quando ainda não há save próprio (somente leitura, em ordem). */
    importFrom: string | string[] | null = EXPERIMENTAL ? [V03_SAVE_KEY, V02_SAVE_KEY, STABLE_SAVE_KEY] : null,
  ) {
    this.importKeys = importFrom == null ? [] : Array.isArray(importFrom) ? importFrom : [importFrom];
    this.persistent = storage.available();
    if (!this.persistent && fallback) this.storage = fallback;
    this.profile = this.load();
  }

  private parse(text: string | null): PlayerProfile | null {
    if (!text) return null;
    const data = JSON.parse(text);
    return migrate(data).profile;
  }

  load(): PlayerProfile {
    const primary = this.storage.read(SAVE_KEY);
    try {
      const p = this.parse(primary);
      if (p) {
        this.lastReport = { source: 'save' };
        return p;
      }
    } catch (e) {
      if (primary) this.storage.write(`${SAVE_KEY}.corrupt`, primary);
      this.lastReport = { source: 'backup', warning: `Save principal inválido: ${(e as Error).message}` };
    }
    try {
      const b = this.parse(this.storage.read(BACKUP_KEY));
      if (b) {
        this.lastReport = { ...this.lastReport, source: 'backup' };
        return b;
      }
    } catch {
      /* segue para perfil novo */
    }
    for (const key of this.importKeys) {
      if (key === SAVE_KEY) continue;
      try {
        const imported = this.parse(this.storage.read(key));
        if (imported) {
          this.lastReport = { source: 'imported', warning: this.lastReport.warning };
          this.profile = imported;
          this.writeNow(imported); // grava só na chave própria
          return imported;
        }
      } catch {
        /* save de outra versão ilegível: tenta a próxima, sem tocar nele */
      }
    }
    this.lastReport = { source: 'new', warning: this.lastReport.warning };
    const fresh = createDefaultProfile();
    this.profile = fresh;
    this.writeNow(fresh);
    return fresh;
  }

  onChange(fn: (p: PlayerProfile) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Aplica uma mutação e grava imediatamente. */
  update(mutator: (p: PlayerProfile) => void): PlayerProfile {
    const draft: PlayerProfile = structuredClone(this.profile);
    mutator(draft);
    draft.updatedAt = Date.now();
    this.profile = draft;
    this.writeNow(draft);
    this.listeners.forEach((l) => l(draft));
    return draft;
  }

  private writeNow(p: PlayerProfile): void {
    const file: SaveFile = { saveVersion: SAVE_VERSION, profile: p };
    const text = JSON.stringify(file);
    try {
      const prev = this.storage.read(SAVE_KEY);
      if (prev) this.storage.write(BACKUP_KEY, prev);
      this.storage.write(SAVE_KEY, text);
    } catch (e) {
      // Cota cheia ou storage bloqueado: segue em memória e avisa via relatório.
      this.lastReport = { ...this.lastReport, warning: `Falha ao gravar: ${(e as Error).message}` };
    }
  }

  exportBackup(): string {
    return JSON.stringify({ saveVersion: SAVE_VERSION, exportedAt: new Date().toISOString(), profile: this.profile }, null, 2);
  }

  importBackup(text: string): void {
    const parsed = migrate(JSON.parse(text));
    this.update((p) => Object.assign(p, parsed.profile));
  }

  reset(): void {
    const fresh = createDefaultProfile();
    this.storage.remove(SAVE_KEY);
    this.storage.remove(BACKUP_KEY);
    this.profile = fresh;
    this.writeNow(fresh);
    this.listeners.forEach((l) => l(fresh));
  }
}
