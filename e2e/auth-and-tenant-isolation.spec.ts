import { expect, request, test } from "@playwright/test";

import {
  API_BASE_URL,
  authenticatedJson,
  createPortalCustomer,
  createWorkspace,
  createWorkspaceIdentity,
  loginStaff,
  loginStaffInPage,
} from "./helpers.js";

const apiUrl = (path: string): string =>
  `${API_BASE_URL.replace(/\/+$/u, "")}/${path.replace(/^\/+/u, "")}`;

test("organization signup verifies email, staff can log in, and tenants cannot read each other's tickets", async ({
  page,
}) => {
  const api = await request.newContext();
  try {
    const identity = createWorkspaceIdentity("signup");
    await page.goto("/signup");
    await page.getByLabel("Company name").fill(identity.organizationName);
    await page.getByLabel("Workspace slug").fill(identity.organizationSlug);
    await page.getByLabel("Administrator first name").fill(identity.firstName);
    await page.getByLabel("Administrator last name").fill(identity.lastName);
    await page.getByLabel("Work email").fill(identity.email);
    await page.getByLabel("Password", { exact: true }).fill(identity.password);
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

    const linkResponse = await api.post(apiUrl("/auth/development/verification-link"), {
      data: { email: identity.email },
    });
    expect(linkResponse.ok()).toBeTruthy();
    const linkPayload = (await linkResponse.json()) as {
      data: { verificationUrl: string };
    };
    await page.goto(linkPayload.data.verificationUrl);
    await expect(page.getByRole("status")).toContainText("Email verified.");

    await loginStaffInPage(page, identity);
    const firstTenant = await loginStaff(api, identity);
    const secondTenant = await createWorkspace(api, "other-tenant");
    const otherCustomer = await createPortalCustomer(api, secondTenant, "isolation");
    const otherTicket = await authenticatedJson<{
      ticket: { id: string };
    }>(api, secondTenant, "POST", "/tickets", {
      customerId: otherCustomer.id,
      subject: "Tenant-private E2E ticket",
      description: "This ticket belongs to a different organization.",
      priority: "medium",
    });

    const crossTenantResponse = await api.get(
      apiUrl(`/tickets/${otherTicket.ticket.id}`),
      { headers: { Authorization: `Bearer ${firstTenant.accessToken}` } },
    );
    expect(crossTenantResponse.status()).toBe(404);
  } finally {
    await api.dispose();
  }
});
