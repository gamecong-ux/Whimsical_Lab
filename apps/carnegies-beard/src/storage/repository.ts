import type { Project } from '../domain/tree';

// One place the app saves through. Phase 1 keeps everything on this device;
// phase 3 adds a Google Drive (appDataFolder) sync behind the same interface.
export interface Repository {
  loadAll(): Record<string, Project>;
  save(project: Project): void;
  remove(id: string): void;
}

const KEY = 'carnegies-beard:projects:v1';

export function localRepository(): Repository {
  const read = (): Record<string, Project> => {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as Record<string, Project>) : {};
    } catch {
      return {};
    }
  };
  const write = (all: Record<string, Project>) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch (e) {
      console.warn('保存に失敗しました', e);
    }
  };
  return {
    loadAll: read,
    save(project) {
      write({ ...read(), [project.id]: project });
    },
    remove(id) {
      const all = read();
      delete all[id];
      write(all);
    },
  };
}
