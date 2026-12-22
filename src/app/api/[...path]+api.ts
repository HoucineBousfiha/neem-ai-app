// The only API route file: every /api/* request goes through the router table (src/lib/server/router.ts),
// so the server ships as one bundle. Add new endpoints to the table, not as new +api files.
import { dispatch } from "@/lib/server/router";

export { dispatch as GET, dispatch as POST, dispatch as PUT, dispatch as PATCH, dispatch as DELETE, dispatch as OPTIONS };
