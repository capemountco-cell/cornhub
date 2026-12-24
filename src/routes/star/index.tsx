import { createFileRoute, redirect } from "@tanstack/react-router";

/** /star alone is the performers' directory, which lives at /stars. */
export const Route = createFileRoute("/star/")({
  beforeLoad: () => {
    throw redirect({ to: "/stars", statusCode: 301 });
  },
});
