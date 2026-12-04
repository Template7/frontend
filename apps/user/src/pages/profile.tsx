import { errorMessage, unwrap } from "@t7/api";
import { Alert, Button, Card, Field, formFields, Input, Loadable, PageTitle, StatusBadge } from "@t7/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, type ReactNode } from "react";
import { api, client } from "../api";
import { meQuery } from "../queries";

export function ProfilePage() {
  const me = useQuery(meQuery);
  const queryClient = useQueryClient();
  const passwordForm = useRef<HTMLFormElement>(null);

  const rename = useMutation({
    mutationFn: (nickname: string) => unwrap(client.PUT("/api/v1/me", { body: { nickname } })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["me"] }),
  });
  const password = useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) => unwrap(client.PUT("/api/v1/me/password", { body })),
    onSuccess: () => passwordForm.current?.reset(),
  });
  const logoutAll = useMutation({
    mutationFn: () => unwrap(client.POST("/api/v1/logout/all")),
    onSuccess: () => api.store.clear(),
  });

  return (
    <>
      <PageTitle>Profile</PageTitle>
      <Loadable loading={me.isPending} error={me.error && errorMessage(me.error)}>
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="Account">
            <dl className="space-y-2 text-sm">
              <Row label="User ID"><span className="font-mono text-xs">{me.data?.userId}</span></Row>
              <Row label="Email">{me.data?.email || "—"}</Row>
              <Row label="Status"><StatusBadge status={me.data?.status} /></Row>
            </dl>
            <form
              className="mt-5 flex items-end gap-2"
              onSubmit={(e) => rename.mutate(formFields(e).nickname ?? "")}
            >
              <div className="flex-1">
                <Field label="Nickname">
                  <Input name="nickname" defaultValue={me.data?.nickname} maxLength={64} />
                </Field>
              </div>
              <Button type="submit" variant="secondary" disabled={rename.isPending}>Save</Button>
            </form>
            <div className="mt-3">
              {rename.error && <Alert>{errorMessage(rename.error)}</Alert>}
              {rename.isSuccess && <Alert tone="success">Nickname saved.</Alert>}
            </div>
          </Card>

          <Card title="Change password">
            <form
              ref={passwordForm}
              className="space-y-4"
              onSubmit={(e) => {
                const f = formFields(e);
                password.mutate({ currentPassword: f.currentPassword ?? "", newPassword: f.newPassword ?? "" });
              }}
            >
              {password.error && <Alert>{errorMessage(password.error)}</Alert>}
              {password.isSuccess && <Alert tone="success">Password changed.</Alert>}
              <Field label="Current password">
                <Input name="currentPassword" type="password" autoComplete="current-password" required />
              </Field>
              <Field label="New password" hint="8 to 72 characters.">
                <Input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
              </Field>
              <Button type="submit" disabled={password.isPending}>Change password</Button>
            </form>
          </Card>

          <Card title="Sessions">
            <p className="mb-4 text-sm text-neutral-400">Sign out on every device, including this one.</p>
            {logoutAll.error && <div className="mb-4"><Alert>{errorMessage(logoutAll.error)}</Alert></div>}
            <Button variant="danger" disabled={logoutAll.isPending} onClick={() => logoutAll.mutate()}>
              Sign out everywhere
            </Button>
          </Card>
        </div>
      </Loadable>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4">
      <dt className="w-20 text-neutral-400">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
