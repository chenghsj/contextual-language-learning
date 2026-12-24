/** A saved file exists, but its content cannot be parsed or validated. I/O failures are never this. */
export class UnreadableFileError extends Error {}

export type UnreadableHandler = (id: string) => void;

export function isIoError(error: unknown): boolean {
  return typeof (error as NodeJS.ErrnoException | null)?.code === "string";
}

/**
 * Listing helper: one damaged file must not hide its readable siblings, so report it and
 * continue. Permission, descriptor and disk errors still reject the whole listing.
 */
export async function skipUnreadable<T>(
  id: string,
  read: () => Promise<T>,
  onUnreadable?: UnreadableHandler,
): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof UnreadableFileError)) throw error;
    onUnreadable?.(id);
    return null;
  }
}
