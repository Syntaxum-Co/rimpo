/**
 * Holds back what arrives while the connection to the homeserver is being restored, and gives it
 * back once it is: by then the receipts are in too, so what was read elsewhere can be left out.
 *
 * Before the first full sync everything is old, and is dropped.
 */
export class SyncBacklog<T> {
  private synced: boolean;

  private waiting: T[] = [];

  constructor(syncing: boolean) {
    this.synced = syncing;
  }

  /** Whether to handle the item now. If not, it is kept for later or dropped. */
  accept(item: T, syncing: boolean): boolean {
    if (!this.synced) return false;
    if (syncing) return true;
    this.waiting.push(item);
    return false;
  }

  /** The connection works: what waited for it, oldest first. */
  restored(): T[] {
    this.synced = true;
    return this.waiting.splice(0);
  }
}
