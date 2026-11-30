// Real Tasks API data, with a synthetic conversation receipt (no paid model call).
// Called only by the disposable documentation-capture harness.
import { expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

export async function captureAssistantTasks({
  page,
  api,
  root,
  locale,
  today,
  endDate,
}) {
  const fr = locale === "fr";
  const conversation = await api("POST", "/assistant/conversations", {
    title: fr ? "Organiser mon quotidien" : "Organise my everyday life",
  });
  const state = await api("GET", `/assistant/conversations/${conversation.id}`);
  const tasks = await api(
    "GET",
    `/tasks?completed=false&due_start=${today}&due_end=${endDate}&today=${today}&sort=due_date`,
  );
  const structure = await api("GET", "/tasks/context");
  let snippet = {
    id: randomUUID(),
    application_id: "tasks",
    kind: "list_tasks",
    schema_version: 1,
    phase: "result",
    data: {
      title: fr ? "Mes tâches à venir" : "My upcoming tasks",
      read_only: true,
      entity: tasks,
    },
  };
  const route = new RegExp(
    `/api/v1/assistant/conversations/${conversation.id}(?:\\?.*)?$`,
  );
  await page.route(route, async (request) => {
    if (request.request().method() !== "GET") return request.fallback();
    return request.fulfill({
      json: {
        ...state,
        messages: [
          {
            id: randomUUID(),
            role: "user",
            content: fr
              ? "Montre mes tâches à venir."
              : "Show my upcoming tasks.",
            status: "complete",
            snippets: [],
            created_at: new Date().toISOString(),
            sources: [],
          },
          {
            id: randomUUID(),
            role: "assistant",
            content: fr
              ? "Voici la liste demandée."
              : "Here is the requested list.",
            answer_blocks: [
              {
                text: fr
                  ? "Voici la liste demandée."
                  : "Here is the requested list.",
                application_id: "tasks",
                snippet_ids: [snippet.id],
              },
            ],
            status: "complete",
            snippets: [snippet],
            created_at: new Date().toISOString(),
            sources: [],
          },
        ],
      },
    });
  });
  const capture = async (name, width = 1360) => {
    await page.setViewportSize({ width, height: width === 320 ? 1280 : 920 });
    await page.goto(`/ai?conversation=${conversation.id}`, {
      waitUntil: "networkidle",
    });
    const card = page.locator(".assistant-snippet");
    await expect(card).toBeVisible();
    await expect(
      card.getByRole("button", {
        name: fr ? "Actualiser les données" : "Refresh data",
      }),
    ).toBeEnabled();
    await page.evaluate(() => document.fonts.ready);
    await page.locator(".assistant-answer-block").screenshot({
      path: `${root}/${locale}/${name}.png`,
      animations: "disabled",
    });
    console.log(`${locale}/${name}.png`);
  };
  try {
    await capture("life-ai-tasks");
    await capture("life-ai-tasks-mobile", 320);
    snippet = {
      ...snippet,
      id: randomUUID(),
      kind: "get_context",
      data: {
        title: fr ? "Espaces et sections" : "Workspaces and sections",
        read_only: true,
        entity: structure,
      },
    };
    await capture("life-ai-spaces");
  } finally {
    await page.unroute(route);
    await api("DELETE", `/assistant/conversations/${conversation.id}`);
    await page.setViewportSize({ width: 1360, height: 920 });
  }
}
