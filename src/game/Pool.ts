export interface PoolItem {
  active: boolean;
}

export class Pool<T extends PoolItem> {
  readonly items: T[];
  exhausted = 0;

  constructor(size: number, factory: () => T, private readonly name: string) {
    this.items = Array.from({ length: size }, factory);
  }

  acquire(): T | undefined {
    const item = this.items.find(candidate => !candidate.active);
    if (!item) {
      this.exhausted++;
      console.warn('Zyrion entity pool exhausted', { pool: this.name, capacity: this.items.length, count: this.exhausted });
      return undefined;
    }
    item.active = true;
    return item;
  }
}
