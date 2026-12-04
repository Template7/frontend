import { unwrap } from "@t7/api";
import { queryOptions } from "@tanstack/react-query";
import { client } from "./api";

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async () => (await unwrap(client.GET("/api/v1/me"))).data,
});

export const walletsQuery = queryOptions({
  queryKey: ["wallets"],
  queryFn: async () => (await unwrap(client.GET("/api/v1/me/wallets"))).data ?? [],
});
