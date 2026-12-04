import { ApiError, errorMessage } from "@t7/api";
import { LoginPage } from "@t7/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { adminLogin, api, useSignedIn } from "./api";
import { router } from "./router";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // a 4xx won't change on retry
      retry: (count, e) => count < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
    },
  },
});

// drop the previous user's data when the session ends
api.store.subscribe(() => {
  if (!api.store.refreshToken()) queryClient.clear();
});

function App() {
  const signedIn = useSignedIn();
  if (!signedIn) {
    return (
      <LoginPage
        title="Template7 Admin"
        onLogin={(u, p) => adminLogin(u, p).catch((e: unknown) => Promise.reject(new Error(errorMessage(e))))}
      />
    );
  }
  return <RouterProvider router={router} />;
}

await api.restore().catch(() => false);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
