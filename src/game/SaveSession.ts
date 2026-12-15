export async function acquireSaveSession(locks: LockManager, lifetime: AbortSignal): Promise<boolean> {
  if (lifetime.aborted) throw new Error('Save session already ended.');
  return new Promise((resolve, reject) => {
    void locks.request('zyrion.progress', { ifAvailable: true }, lock => {
      if (!lock) {
        resolve(false);
        return;
      }
      resolve(true);
      return new Promise<void>(release => {
        if (lifetime.aborted) release();
        else lifetime.addEventListener('abort', () => release(), { once: true });
      });
    }).catch(reject);
  });
}
