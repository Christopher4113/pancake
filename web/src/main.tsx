import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { Shell } from "./components/shell.tsx";
import { PageTitle } from "./components/ui.tsx";
import { AgentResultPage } from "./routes/agent-result.tsx";
import { AgentsPage } from "./routes/agents.tsx";
import { ApprovePage } from "./routes/approve.tsx";
import { HomePage } from "./routes/home.tsx";
import { TestPage, testSearch } from "./routes/test.tsx";
import { YourResultsPage } from "./routes/your-results.tsx";
import "./styles.css";

const root = createRootRoute({
  component: Outlet,
  notFoundComponent: () => <main className="p-8"><PageTitle title="Page not found"><Link to="/" className="underline">Go to the start</Link>. Unofficial prototype.</PageTitle></main>,
});
const shell = createRoute({ getParentRoute: () => root, id: "app", component: Shell });
const home = createRoute({ getParentRoute: () => root, path: "/", component: HomePage });
const approve = createRoute({ getParentRoute: () => root, path: "/connect/approve", component: ApprovePage, validateSearch: (s: Record<string, unknown>) => ({ request: String(s.request ?? "missing") }) });
const test = createRoute({ getParentRoute: () => shell, path: "/test", component: TestPage, validateSearch: testSearch });
const yourResults = createRoute({ getParentRoute: () => shell, path: "/your-results", component: YourResultsPage });
const agents = createRoute({ getParentRoute: () => shell, path: "/agents", component: AgentsPage });
const agentResult = createRoute({ getParentRoute: () => shell, path: "/agents/results/$id", component: AgentResultPage });
const routeTree = root.addChildren([home, approve, shell.addChildren([test, yourResults, agents, agentResult])]);
const router = createRouter({ routeTree, scrollRestoration: true });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const client = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster theme="dark" position="bottom-right" />
    </QueryClientProvider>
  </StrictMode>,
);
