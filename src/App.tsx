import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Layout } from "./components/layout/Layout";
import { BillsPage } from "./pages/BillsPage";
import { RulesPage } from "./pages/RulesPage";
import { queryClient } from "./lib/queryClient";

function RedirectToBills() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: "/bills", search }} replace />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<RedirectToBills />} />
            <Route path="/bills" element={<BillsPage />} />
            <Route path="/rules" element={<RulesPage />} />
            <Route path="*" element={<RedirectToBills />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
