import { expect, request, test } from "@playwright/test";

import {
  API_BASE_URL,
  authenticatedJson,
  createPortalCustomer,
  createWorkspace,
  loginCustomerInPage,
} from "./helpers.js";

const apiUrl = (path: string): string =>
  `${API_BASE_URL.replace(/\/+$/u, "")}/${path.replace(/^\/+/u, "")}`;

test("customer portal searches and deflects tickets with KB and AI, and hides internal notes", async ({
  page,
}) => {
  const api = await request.newContext();
  try {
    const workspace = await createWorkspace(api, "portal");
    const customer = await createPortalCustomer(api, workspace, "portal");
    const settingsResponse = await authenticatedJson<{
      settings: {
        supportEmail: string | null;
        defaultSlaPolicyId: string | null;
        autoAssignEnabled: boolean;
        aiAssistanceEnabled: boolean;
        timezone: string;
      };
    }>(api, workspace, "GET", "/organizations/settings");
    await authenticatedJson(api, workspace, "PATCH", "/organizations/settings", {
      supportEmail: settingsResponse.settings.supportEmail,
      defaultSlaPolicyId: settingsResponse.settings.defaultSlaPolicyId,
      autoAssignEnabled: settingsResponse.settings.autoAssignEnabled,
      aiAssistanceEnabled: true,
      timezone: settingsResponse.settings.timezone,
    });

    const answerText =
      "Open the security page, select Change password, and follow the reset link.";
    const article = await authenticatedJson<{
      article: { id: string; title: string; slug: string };
    }>(api, workspace, "POST", "/kb/articles", {
      title: "E2E password reset guide",
      slug: `e2e-password-reset-${Date.now()}`,
      excerpt: "Steps to reset a portal password.",
      current_body: `## Password reset\n\n${answerText}`,
      visibility: "public",
    });
    await authenticatedJson(api, workspace, "POST", `/kb/articles/${article.article.id}/publish`, {});

    const ticket = await authenticatedJson<{
      ticket: { id: string };
    }>(api, workspace, "POST", "/tickets", {
      customerId: customer.id,
      subject: "E2E customer portal conversation",
      description: "A ticket used to verify customer-visible replies.",
      priority: "medium",
    });
    await authenticatedJson(api, workspace, "POST", `/tickets/${ticket.ticket.id}/comments`, {
      body: "E2E internal staff note",
      isInternal: true,
    });
    await authenticatedJson(api, workspace, "POST", `/tickets/${ticket.ticket.id}/comments`, {
      body: "E2E response visible to the customer",
      isInternal: false,
    });

    const customerLogin = await api.post(apiUrl("/auth/customer/login"), {
      data: {
        organizationSlug: workspace.identity.organizationSlug,
        email: customer.email,
        password: customer.password,
      },
    });
    expect(customerLogin.ok()).toBeTruthy();
    const customerSession = (await customerLogin.json()) as {
      data: { accessToken: string };
    };
    const beforeAi = await api.get(apiUrl("/customer/tickets"), {
      headers: { Authorization: `Bearer ${customerSession.data.accessToken}` },
    });
    const beforeAiPayload = (await beforeAi.json()) as {
      data: { total: number };
    };

    await loginCustomerInPage(page, workspace, customer);
    await page.goto("/portal/kb");
    await page.getByLabel("Search help articles").fill("password reset");
    await expect(
      page.getByRole("link", { name: article.article.title }),
    ).toBeVisible();

    await page
      .getByRole("textbox", { name: "Ask SupportPilot AI" })
      .fill(answerText);
    await page.getByRole("button", { name: "Ask AI" }).click();
    await expect(page.getByText(`Based on our knowledge base: ${answerText}`)).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByRole("link", { name: article.article.title }).first(),
    ).toBeVisible();
    const afterAnswer = await api.get(apiUrl("/customer/tickets"), {
      headers: { Authorization: `Bearer ${customerSession.data.accessToken}` },
    });
    const afterAnswerPayload = (await afterAnswer.json()) as {
      data: { total: number };
    };
    expect(afterAnswerPayload.data.total).toBe(beforeAiPayload.data.total);

    await page
      .getByRole("textbox", { name: "Ask SupportPilot AI" })
      .fill("How do I build a spaceship?");
    await page.getByRole("button", { name: "Ask AI" }).click();
    await expect(page.getByRole("link", { name: "Open a support ticket" })).toBeVisible({
      timeout: 20_000,
    });

    await page.goto(`/portal/tickets/${ticket.ticket.id}`);
    await expect(page.getByText("E2E response visible to the customer")).toBeVisible();
    await expect(page.getByText("E2E internal staff note")).toHaveCount(0);
  } finally {
    await api.dispose();
  }
});
