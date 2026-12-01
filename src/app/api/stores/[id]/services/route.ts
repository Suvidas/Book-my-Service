import { handle, json, ApiError } from "@/lib/http";
import { getStore, storeMenu } from "@/lib/queries";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = Number((await ctx.params).id);
  const store = Number.isInteger(id) ? await getStore(id) : null;
  if (!store) throw new ApiError(404, "Salon not found.");
  return json(await storeMenu(store.id));
});
