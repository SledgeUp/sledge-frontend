import { actionHeaders } from "../../lib/actions";
import { blinkUrl } from "../../lib/backend";

/** Shared pool links (/pool/<address>) unfurl as Blinks served by sledge-backend. */
export function GET() {
  return Response.json(
    { rules: [{ pathPattern: "/pool/*", apiPath: blinkUrl("*") }] },
    { headers: actionHeaders() },
  );
}
export const OPTIONS = GET;
