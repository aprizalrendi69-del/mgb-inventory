// Reuse the guarded DELETE implementation from the transfer collection route.
// This route makes DELETE /api/outlet/transfer/:id resolve correctly in Next.js.
export { DELETE } from "../route";
