import type { IDataObject } from "n8n-workflow";
import type { RequestPospo } from "./transport";

export async function fetchAllPages(
  request: RequestPospo,
  path: string,
  filters: IDataObject,
  limit: number,
) {
  const items: IDataObject[] = [];
  const seen = new Set<string>();
  const cursors = new Set<string>();
  const qs: IDataObject = { ...filters, limit: Math.min(50, limit) };
  while (items.length < limit) {
    const page = await request(path, { method: "GET", qs: { ...qs } });
    for (const row of page.items) {
      const id = path === "insights/posts" ? (row.targetId ?? row.id) : row.id;
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      items.push(row);
      if (items.length === limit) return items;
    }
    if (page.nextCursor) {
      if (cursors.has(page.nextCursor)) throw new Error("Repeated page cursor");
      cursors.add(page.nextCursor);
      qs.cursor = page.nextCursor;
    } else if (page.nextOffset != null) {
      if (page.nextOffset <= Number(qs.offset ?? 0))
        throw new Error("Invalid page offset");
      qs.offset = page.nextOffset;
    } else break;
  }
  return items;
}
