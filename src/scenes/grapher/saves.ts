const PREFIX = 'ascii-grapher:save:';

// One key per graph keeps a damaged save independent of the rest of the library.
export class GraphSaves {
  constructor(private readonly storage: Storage) {}

  names(): string[] {
    const names: string[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key?.startsWith(PREFIX)) names.push(key.slice(PREFIX.length));
    }
    return names.sort((a, b) => a.localeCompare(b));
  }

  read(name: string): string | null {
    return this.storage.getItem(PREFIX + name);
  }

  save(name: string, json: string): void {
    this.storage.setItem(PREFIX + name, json);
  }

  remove(name: string): void {
    this.storage.removeItem(PREFIX + name);
  }

  rename(from: string, to: string): boolean {
    const json = this.read(from);
    if (json === null || this.read(to) !== null) return false;
    // If the write fails (e.g. quota), the old key still contains the graph.
    this.save(to, json);
    this.remove(from);
    return true;
  }
}
