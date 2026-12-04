import { errorMessage, unwrap } from "@t7/api";
import { Badge, Button, Card, Empty, Field, formatTime, formFields, Input, Loadable, LoadMore, PageTitle, Table, Td } from "@t7/ui";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { client } from "../api";

export function AuditPage() {
  const [filter, setFilter] = useState<{ actorId?: string; targetId?: string }>({});
  const log = useInfiniteQuery({
    queryKey: ["audit", filter],
    queryFn: ({ pageParam }) =>
      unwrap(client.GET("/admin/v1/audit-log", { params: { query: { ...filter, cursor: pageParam || undefined, limit: 50 } } })),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor || undefined,
  });
  const rows = log.data?.pages.flatMap((p) => p.data ?? []) ?? [];

  return (
    <>
      <PageTitle>Audit log</PageTitle>
      <Card>
        <form
          className="mb-5 flex items-end gap-3"
          onSubmit={(e) => {
            const f = formFields(e);
            setFilter({ actorId: f.actorId || undefined, targetId: f.targetId || undefined });
          }}
        >
          <div className="flex-1"><Field label="Admin ID"><Input name="actorId" className="font-mono" /></Field></div>
          <div className="flex-1"><Field label="Target ID"><Input name="targetId" className="font-mono" /></Field></div>
          <Button type="submit" variant="secondary">Filter</Button>
        </form>
        <Loadable loading={log.isPending} error={log.error && errorMessage(log.error)}>
          {rows.length === 0 ? <Empty>No entries.</Empty> : (
            <Table head={["Time", "Action", "Admin", "Target", "Detail"]}>
              {rows.map((a) => (
                <tr key={a.id}>
                  <Td className="text-neutral-400">{formatTime(a.createdAt)}</Td>
                  <Td><Badge tone="blue">{a.action}</Badge></Td>
                  <Td className="font-mono text-xs">{a.actorId}</Td>
                  <Td className="font-mono text-xs">{a.targetId}</Td>
                  <Td className="max-w-md truncate font-mono text-xs text-neutral-400">{a.detail ? JSON.stringify(a.detail) : ""}</Td>
                </tr>
              ))}
            </Table>
          )}
          <LoadMore hasMore={log.hasNextPage} loading={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()} />
        </Loadable>
      </Card>
    </>
  );
}
