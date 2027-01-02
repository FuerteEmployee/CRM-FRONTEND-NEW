// Newest staff first in assign / follower pickers, so someone just added is
// at the top instead of the bottom. A MongoDB _id starts with its creation
// time in hex, so comparing ids orders by when the staff record was created.
export function newestStaffFirst<T>(list: T[], idOf: (item: T) => unknown = (s: any) => s?._id ?? s?.value): T[] {
  return [...list].sort((a, b) => String(idOf(b) ?? "").localeCompare(String(idOf(a) ?? "")));
}
