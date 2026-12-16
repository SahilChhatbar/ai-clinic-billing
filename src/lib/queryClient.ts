import { QueryClient } from "@tanstack/react-query";

export const BILLS_QUERY_KEY = ["bills"] as const;
export const RULES_QUERY_KEY = ["rules"] as const;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  },
});
