import { openDatabase } from "../../../server/database.mjs";
import { createHandler } from "../../../server/api.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const globalDatabase = globalThis as typeof globalThis & { kasDatabase?: ReturnType<typeof openDatabase> };
function handle(request: Request) {
  globalDatabase.kasDatabase ??= openDatabase();
  return createHandler(globalDatabase.kasDatabase)(request);
}

export const GET = handle;
export const POST = handle;
