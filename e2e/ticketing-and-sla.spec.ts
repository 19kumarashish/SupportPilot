import { expect, request, test } from "@playwright/test";

import {
  authenticatedJson,
  createAgent,
  createPortalCustomer,
  createWorkspace,
  loginStaffInPage,
} from "./helpers.js";

test("staff create and assign tickets, collaborate, run bulk actions, and see SLA analytics", async ({
  page,
}) => {
  const api = await request.newContext();
  try {
    const workspace = await createWorkspace(api, "ticketing");
    const customer = await createPortalCustomer(api, workspace, "ticketing");
    const agent = await createAgent(api, workspace);
    await loginStaffInPage(page, workspace.identity);

    await page.goto("/tickets/new");
    await page.getByLabel("Customer").selectOption(customer.id);
    await page.getByLabel("Subject").fill("E2E billing question");
    await page.getByLabel("Description").fill("Please help me understand the latest invoice.");
    const createResponse = page.waitForResponse(
      (response) =>
        response.url().split("?")[0]?.endsWith("/tickets") === true &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: /Create ticket/u }).click();
    const ticketPayload = (await (await createResponse).json()) as {
      data: { ticket: { id: string; slaDeadline?: string } };
    };
    const ticketId = ticketPayload.data.ticket.id;
    expect(ticketPayload.data.ticket.slaDeadline).toBeTruthy();

    const assignment = await authenticatedJson<{
      ticket: { assignedTo: string | null };
    }>(api, workspace, "PATCH", `/tickets/${ticketId}/assignment`, {
      assignedTo: agent.id,
    });
    expect(assignment.ticket.assignedTo).toBe(agent.id);

    await page.goto(`/tickets/${ticketId}`);
    await expect(page.getByRole("heading", { name: "E2E billing question" })).toBeVisible();
    await page.getByRole("checkbox", { name: "Internal note" }).check();
    await page.locator("#reply-body").fill("E2E staff-only note");
    await page.getByRole("button", { name: "Add note" }).click();
    await expect(page.getByText("E2E staff-only note")).toBeVisible();
    await page.getByRole("checkbox", { name: "Internal note" }).uncheck();
    await page.locator("#reply-body").fill("E2E public reply");
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByText("E2E public reply")).toBeVisible();

    const secondTicket = await authenticatedJson<{
      ticket: { id: string };
    }>(api, workspace, "POST", "/tickets", {
      customerId: customer.id,
      subject: "E2E second billing question",
      description: "A second ticket used to verify bulk operations.",
      priority: "low",
    });
    await authenticatedJson(api, workspace, "POST", "/tickets/bulk-actions", {
      ticketIds: [ticketId, secondTicket.ticket.id],
      action: "priority",
      priority: "high",
    });

    const updatedTicket = await authenticatedJson<{
      ticket: { priority: string };
    }>(api, workspace, "GET", `/tickets/${ticketId}`);
    expect(updatedTicket.ticket.priority).toBe("high");

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByText(/2 total/u)).toBeVisible();
    await expect(page.getByText("SLA compliance")).toBeVisible();
  } finally {
    await api.dispose();
  }
});
