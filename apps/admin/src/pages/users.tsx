import { errorMessage, unwrap, type AdminUser } from "@t7/api";
import { Alert, Badge, Button, Card, Empty, Field, formatTime, formFields, Input, Loadable, LoadMore, PageTitle, Select, StatusBadge, Table, Td } from "@t7/ui";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { client } from "../api";

type Status = "activated" | "initialized" | "blocked";

export function UsersPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // an activation code is shown once; the user needs it to activate the account
  const [notice, setNotice] = useState<string | null>(null);
  const users = useInfiniteQuery({
    queryKey: ["users"],
    queryFn: ({ pageParam }) => unwrap(client.GET("/admin/v1/users", { params: { query: { cursor: pageParam || undefined, limit: 50 } } })),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor || undefined,
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["users"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const setStatus = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: Status }) =>
      unwrap(client.PUT("/admin/v1/users/{userId}/status", { params: { path: { userId } }, body: { status } })),
    onSettled: refresh,
  });
  const reissue = useMutation({
    mutationFn: async (u: AdminUser) => {
      const r = await unwrap(client.POST("/admin/v1/users/{userId}/activation-code", { params: { path: { userId: u.userId ?? "" } } }));
      return { username: u.username, code: r.data?.activationCode };
    },
    onSuccess: ({ username, code }) => setNotice(`New activation code for ${username}: ${code}`),
  });
  const remove = useMutation({
    mutationFn: (userId: string) => unwrap(client.DELETE("/admin/v1/users/{userId}", { params: { path: { userId } } })),
    onSettled: refresh,
  });
  const error = setStatus.error ?? reissue.error ?? remove.error;
  const rows = users.data?.pages.flatMap((p) => p.data ?? []) ?? [];

  return (
    <>
      <PageTitle>Users</PageTitle>
      <CreateUser onCreated={(msg) => { setNotice(msg); refresh(); }} />
      {notice && <Alert tone="info">{notice}</Alert>}
      {error && <Alert>{errorMessage(error)}</Alert>}
      <Card title="All users">
        <Loadable loading={users.isPending} error={users.error && errorMessage(users.error)}>
          {rows.length === 0 ? <Empty>No users.</Empty> : (
            <Table head={["Username", "Nickname", "Email", "Role", "Status", "Created", ""]}>
              {rows.map((u) => (
                <tr
                  key={u.userId}
                  className="cursor-pointer hover:bg-neutral-800/50"
                  onClick={(e) => {
                    // the row opens the user, except on its own controls
                    if ((e.target as HTMLElement).closest("a, button, select")) return;
                    void navigate({ to: "/users/$userId", params: { userId: u.userId ?? "" } });
                  }}
                >
                  <Td className="font-medium">
                    <Link to="/users/$userId" params={{ userId: u.userId ?? "" }} className="hover:underline">{u.username}</Link>
                  </Td>
                  <Td>{u.nickname}</Td>
                  <Td className="text-neutral-400">{u.email}</Td>
                  <Td>{u.role === "admin" ? <Badge tone="blue">admin</Badge> : u.role}</Td>
                  <Td>
                    {/* the admin account can't be blocked or deleted: the backend refuses it */}
                    {u.role === "admin" ? <StatusBadge status={u.status} /> : <Select
                      aria-label={`Status of ${u.username}`}
                      value={u.status}
                      disabled={setStatus.isPending}
                      dense
                      className="w-32"
                      onChange={(e) => {
                        const status = e.target.value as Status;
                        if (confirm(`Set ${u.username} to ${status}?`)) setStatus.mutate({ userId: u.userId ?? "", status });
                      }}
                    >
                      <option value="activated">activated</option>
                      <option value="initialized">initialized</option>
                      <option value="blocked">blocked</option>
                    </Select>}
                  </Td>
                  <Td className="text-neutral-400">{formatTime(u.createdAt)}</Td>
                  <Td className="space-x-2 text-right">
                    {u.status === "initialized" && (
                      <Button size="sm" variant="secondary" disabled={reissue.isPending} onClick={() => reissue.mutate(u)}>
                        New activation code
                      </Button>
                    )}
                    {u.role !== "admin" && <Button
                      size="sm"
                      variant="dangerGhost"
                      disabled={remove.isPending}
                      onClick={() => confirm(`Delete ${u.username}? Only a user with no money can be deleted.`) && remove.mutate(u.userId ?? "")}
                    >
                      Delete
                    </Button>}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
          <LoadMore hasMore={users.hasNextPage} loading={users.isFetchingNextPage} onClick={() => void users.fetchNextPage()} />
        </Loadable>
      </Card>
    </>
  );
}

function CreateUser({ onCreated }: { onCreated(message: string): void }) {
  const form = useRef<HTMLFormElement>(null);
  const create = useMutation({
    mutationFn: (body: { username: string; password: string; nickname: string; email?: string }) =>
      unwrap(client.POST("/admin/v1/users", { body })),
    onSuccess: (r, { username }) => {
      form.current?.reset();
      onCreated(`Created ${username}. Activation code: ${r.data?.activationCode} (shown once; give it to the user).`);
    },
  });

  return (
    <Card title="Create user">
      <form
        ref={form}
        className="grid items-end gap-4 md:grid-cols-5"
        onSubmit={(e) => {
          const f = formFields(e);
          create.mutate({ username: f.username ?? "", password: f.password ?? "", nickname: f.nickname ?? "", email: f.email || undefined });
        }}
      >
        <Field label="Username"><Input name="username" required minLength={3} maxLength={64} autoComplete="off" /></Field>
        <Field label="Password"><Input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" /></Field>
        <Field label="Nickname"><Input name="nickname" maxLength={64} /></Field>
        <Field label="Email"><Input name="email" type="email" maxLength={128} /></Field>
        <Button type="submit" disabled={create.isPending}>Create</Button>
      </form>
      {create.error && <div className="mt-4"><Alert>{errorMessage(create.error)}</Alert></div>}
    </Card>
  );
}
