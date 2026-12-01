import { randomUUID } from "node:crypto";

import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const API_BASE_URL =
  process.env.E2E_API_URL ?? "http://127.0.0.1:5000/api/v1";
export const STAFF_PASSWORD = "E2E!Very-Secure-Admin-2026";
export const CUSTOMER_PASSWORD = "Customer!E2E-2026-Password";

export interface WorkspaceIdentity {
  organizationName: string;
  organizationSlug: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface Workspace {
  identity: WorkspaceIdentity;
  userId: string;
  organizationId: string;
  accessToken: string;
}

export interface PortalCustomer {
  id: string;
  email: string;
  password: string;
}

const url = (path: string): string =>
  `${API_BASE_URL.replace(/\/+$/u, "")}/${path.replace(/^\/+/u, "")}`;

export const createWorkspaceIdentity = (prefix: string): WorkspaceIdentity => {
  const suffix = randomUUID().slice(0, 8);
  const organizationSlug = `${prefix}-${Date.now()}-${suffix}`;
  return {
    organizationName: `E2E ${prefix} ${suffix}`,
    organizationSlug,
    firstName: "Support",
    lastName: "Admin",
    email: `admin-${suffix}@example.test`,
    password: STAFF_PASSWORD,
  };
};

const responseData = async <T>(
  response: Awaited<ReturnType<APIRequestContext["get"]>>,
  action: string,
): Promise<T> => {
  if (!response.ok()) {
    throw new Error(`${action} failed (${response.status()}): ${await response.text()}`);
  }
  const payload = (await response.json()) as { data: T };
  return payload.data;
};

export async function createWorkspace(
  api: APIRequestContext,
  prefix: string,
): Promise<Workspace> {
  const identity = createWorkspaceIdentity(prefix);
  const signup = await api.post(url("/auth/organization-signup"), {
    data: identity,
  });
  expect(signup.status()).toBe(202);

  const linkResponse = await api.post(url("/auth/development/verification-link"), {
    data: { email: identity.email },
  });
  const linkData = await responseData<{ verificationUrl: string }>(
    linkResponse,
    "Read development verification link",
  );
  const token = new URL(linkData.verificationUrl).searchParams.get("token");
  expect(token).toBeTruthy();

  const verification = await api.post(url("/auth/verify-organization-signup"), {
    data: { token },
  });
  expect(verification.status()).toBe(201);

  const session = await loginStaff(api, identity);
  return {
    identity,
    userId: session.userId,
    organizationId: session.organizationId,
    accessToken: session.accessToken,
  };
}

export async function loginStaff(
  api: APIRequestContext,
  identity: WorkspaceIdentity,
): Promise<{
  userId: string;
  organizationId: string;
  accessToken: string;
}> {
  const response = await api.post(url("/auth/login"), {
    data: {
      organizationSlug: identity.organizationSlug,
      email: identity.email,
      password: identity.password,
    },
  });
  const data = await responseData<{
    user: { id: string; organizationId: string };
    tokens: { accessToken: string };
  }>(response, "Staff login");
  return {
    userId: data.user.id,
    organizationId: data.user.organizationId,
    accessToken: data.tokens.accessToken,
  };
}

export async function authenticatedJson<T>(
  api: APIRequestContext,
  workspace: Workspace,
  method: "GET" | "POST" | "PATCH",
  path: string,
  data?: Record<string, unknown>,
): Promise<T> {
  const options = {
    headers: { Authorization: `Bearer ${workspace.accessToken}` },
    ...(data === undefined ? {} : { data }),
  };
  const response =
    method === "GET"
      ? await api.get(url(path), options)
      : method === "POST"
        ? await api.post(url(path), options)
        : await api.patch(url(path), options);
  return responseData<T>(response, `${method} ${path}`);
}

export async function createPortalCustomer(
  api: APIRequestContext,
  workspace: Workspace,
  prefix: string,
): Promise<PortalCustomer> {
  const suffix = randomUUID().slice(0, 8);
  const email = `customer-${suffix}@example.test`;
  const created = await authenticatedJson<{
    customer: { id: string };
  }>(api, workspace, "POST", "/customers", {
    name: `E2E Customer ${prefix}`,
    email,
    company: "SupportPilot E2E",
  });
  await authenticatedJson(api, workspace, "PATCH", `/customers/${created.customer.id}`, {
    portalEnabled: true,
    portalPassword: CUSTOMER_PASSWORD,
  });
  return { id: created.customer.id, email, password: CUSTOMER_PASSWORD };
}

export async function createAgent(
  api: APIRequestContext,
  workspace: Workspace,
): Promise<{ id: string }> {
  const suffix = randomUUID().slice(0, 8);
  const email = `agent-${suffix}@example.test`;
  await authenticatedJson(api, workspace, "POST", "/users/invitations", {
    email,
    role: "agent",
  });
  const linkResponse = await api.post(url("/auth/development/invitation-link"), {
    data: { email },
  });
  const linkData = await responseData<{ invitationUrl: string }>(
    linkResponse,
    "Read development invitation link",
  );
  const invitationToken = new URL(linkData.invitationUrl).pathname
    .split("/")
    .filter(Boolean)
    .pop();
  expect(invitationToken).toBeTruthy();

  const accepted = await api.post(url("/auth/invitations/accept"), {
    data: {
      token: invitationToken,
      firstName: "E2E",
      lastName: "Agent",
      password: STAFF_PASSWORD,
    },
  });
  const acceptedData = await responseData<{ user: { id: string } }>(
    accepted,
    "Accept agent invitation",
  );
  return { id: acceptedData.user.id };
}

export async function loginStaffInPage(
  page: Page,
  identity: WorkspaceIdentity,
): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Workspace slug").fill(identity.organizationSlug);
  await page.getByLabel("Work email").fill(identity.email);
  await page.getByLabel("Password", { exact: true }).fill(identity.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/tickets$/u);
}

export async function loginCustomerInPage(
  page: Page,
  workspace: Workspace,
  customer: PortalCustomer,
): Promise<void> {
  await page.goto("/portal/login");
  await page.getByLabel("Workspace").fill(workspace.identity.organizationSlug);
  await page.getByLabel("Email").fill(customer.email);
  await page.getByLabel("Password", { exact: true }).fill(customer.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/portal$/u);
}
