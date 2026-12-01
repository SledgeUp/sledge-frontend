import { actionHeaders } from "../../lib/actions";
import { API_URL } from "../../lib/backend";

/** Shared pool links (/pool/<address>) unfurl as Blinks served by sledge-backend. */
export function GET() {
  return Response.json(
    { rules: [{ pathPattern: "/pool/*", apiPath: `${API_URL}/api/actions/pool/*` }] },
    { headers: actionHeaders() },
  );
}
export const OPTIONS = GET;
