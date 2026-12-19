import { StrictMode, useEffect } from "react";
import { RouterProvider } from "@tanstack/react-router";
import type { createRouter } from "./router";

export function RouterApp({
  router,
  onHydrated,
}: {
  router: ReturnType<typeof createRouter>;
  onHydrated?: () => (() => void);
}) {
  useEffect(() => onHydrated?.(), [onHydrated]);
  return (
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>
  );
}
