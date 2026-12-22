export interface SharedSheet {
  destroy(destroySource?: boolean): void;
}

export class SharedSheetOwner<T extends SharedSheet> {
  private disposed = false;

  constructor(private readonly sheets: readonly T[]) {}

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const sheet of new Set(this.sheets)) sheet.destroy(false);
  }
}

export async function retainAssetsUnlessDisposed<T extends { destroy(): void }>(
  pending: Promise<T>,
  isDisposed: () => boolean,
): Promise<T | null> {
  const assets = await pending;
  if (isDisposed()) {
    assets.destroy();
    return null;
  }
  return assets;
}
