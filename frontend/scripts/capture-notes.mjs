import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";

/** Synthetic content, only through the isolated documentation account's API. */
export async function captureNotes({ api, page, capture, t }) {
  await api("PUT", "/applications/notes", { enabled: true });
  const text = (value) => ({ type: "text", text: value });
  const paragraph = (value) => ({
    type: "paragraph",
    content: value ? [text(value)] : [],
  });
  const heading = (value) => ({
    type: "heading",
    attrs: { level: 2 },
    content: [text(value)],
  });
  const create = (title, extra = {}) =>
    api("POST", "/notes/pages", { id: randomUUID(), title, ...extra });
  const title = t("Un atelier pour les idées", "A workshop for ideas");
  let state = await api("GET", "/notes/state");
  let note = state.pages.find((p) => p.title === title);
  if (!note) {
    note = await create(title, {
      icon: "🌿",
      cover: "sage",
      favorite: true,
      tags: [t("Création", "Creative"), t("Personnel", "Personal")],
      content: {
        type: "doc",
        content: [
          paragraph(
            t(
              "Un endroit pour rassembler ce qui m’inspire, relier les idées et leur laisser le temps de grandir.",
              "A place to gather what inspires me, connect ideas and give them room to grow.",
            ),
          ),
          {
            type: "callout",
            content: [
              paragraph(
                t(
                  "L’essentiel : garder la curiosité, avancer une idée à la fois.",
                  "The essential thing: stay curious, one idea at a time.",
                ),
              ),
            ],
          },
          heading(
            t("Ce que j’aimerais explorer", "What I would like to explore"),
          ),
          {
            type: "taskList",
            content: [
              {
                type: "taskItem",
                attrs: { checked: true },
                content: [
                  paragraph(
                    t(
                      "Rassembler les premières inspirations",
                      "Gather the first inspirations",
                    ),
                  ),
                ],
              },
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [
                  paragraph(
                    t(
                      "Imaginer un rituel de création chaque semaine",
                      "Imagine a weekly creative ritual",
                    ),
                  ),
                ],
              },
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [
                  paragraph(
                    t("Partager une première ébauche", "Share a first draft"),
                  ),
                ],
              },
            ],
          },
          heading(t("Une idée à retenir", "An idea to keep")),
          {
            type: "blockquote",
            content: [
              paragraph(
                t(
                  "Les petits pas font aussi avancer les grandes idées.",
                  "Small steps move big ideas forward, too.",
                ),
              ),
            ],
          },
          paragraph(
            t(
              "Prochaine étape : prendre une heure, un carnet et commencer.",
              "Next step: take an hour, a notebook, and begin.",
            ),
          ),
        ],
      },
    });
    const child = await create(
      t("Carnet d’inspiration", "Inspiration notebook"),
      {
        parent_id: note.id,
        icon: "✨",
        content: {
          type: "doc",
          content: [
            paragraph(
              t(
                "Une promenade, une phrase, une rencontre. Tout peut devenir un point de départ.",
                "A walk, a sentence, a conversation. Anything can be a starting point.",
              ),
            ),
          ],
        },
      },
    );
    const full = await api("GET", `/notes/pages/${note.id}`);
    const {
      parent_id,
      created_at,
      updated_at,
      version,
      id,
      archived_at,
      archived,
      position,
      plain_text,
      backlinks,
      ...fields
    } = full;
    // Only the explicit editable contract is sent back.
    const editable = Object.fromEntries(
      [
        "title",
        "icon",
        "cover",
        "content",
        "tags",
        "favorite",
        "is_template",
        "locked",
        "font",
        "full_width",
      ].map((k) => [k, fields[k]]),
    );
    editable.content.content.push({
      type: "paragraph",
      content: [
        {
          type: "text",
          text: t(
            "Ouvrir mon carnet d’inspiration",
            "Open my inspiration notebook",
          ),
          marks: [{ type: "link", attrs: { href: `/notes?page=${child.id}` } }],
        },
      ],
    });
    await api("PUT", `/notes/pages/${note.id}`, {
      ...editable,
      expected_version: version,
    });
    await create(t("Lectures & découvertes", "Reading & discoveries"), {
      icon: "📚",
      cover: "ocean",
      tags: [t("Lectures", "Reading")],
      content: {
        type: "doc",
        content: [
          paragraph(
            t(
              "Les mots que je veux retrouver plus tard.",
              "Words I want to find again later.",
            ),
          ),
        ],
      },
    });
    await create(t("Mon journal de bord", "My everyday journal"), {
      icon: "☀️",
      cover: "clay",
      content: {
        type: "doc",
        content: [
          paragraph(
            t(
              "Une pensée pour aujourd’hui, une intention pour demain.",
              "A thought for today, an intention for tomorrow.",
            ),
          ),
        ],
      },
    });
  }
  await page.setViewportSize({ width: 1360, height: 1000 });
  await capture("notes-library", "/notes");
  await capture("notes-editor", `/notes?page=${note.id}`, async () => {
    await expect(page.locator(".notes-prose h2").first()).toBeVisible();
    await expect(page.locator(".notes-save-status")).toHaveText(
      t("Enregistré", "Saved"),
    );
  });
  await capture("notes-history", `/notes?page=${note.id}`, async () => {
    await page
      .getByRole("button", {
        name: t("Historique des versions", "Version history"),
        exact: true,
      })
      .click();
    await page.locator(".notes-revision-list > button").last().click();
    await expect(
      page.locator(".notes-revision-preview .notes-prose"),
    ).toBeVisible();
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await capture("notes-mobile", `/notes?page=${note.id}`, async () => {
    await expect(page.locator(".notes-save-status")).toHaveText(
      t("Enregistré", "Saved"),
    );
  });
  await page.setViewportSize({ width: 1360, height: 920 });
  await captureNotesKanban({ api, page, capture, t });
}

export async function captureNotesKanban({ api, page, capture, t }) {
  await api("PUT", "/applications/notes", { enabled: true });
  const note = await api("POST", "/notes/pages", {
    id: randomUUID(),
    title: t("Projet créatif", "Creative project"),
    full_width: true,
    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: t(
                "Des idées aux petits progrès du quotidien.",
                "From ideas to everyday progress.",
              ),
            },
          ],
        },
        {
          type: "kanban",
          attrs: {
            columns: [
              {
                id: "todo",
                title: t("À faire", "To do"),
                cards: [
                  {
                    id: "research",
                    text: t(
                      "Rassembler les inspirations",
                      "Gather inspiration",
                    ),
                  },
                  {
                    id: "outline",
                    text: t(
                      "Dessiner une première ébauche",
                      "Sketch a first draft",
                    ),
                  },
                  {
                    id: "weekend",
                    text: t(
                      "Prévoir une heure ce week-end pour avancer",
                      "Set aside an hour this weekend to make progress",
                    ),
                  },
                ],
              },
              {
                id: "doing",
                title: t("En cours", "In progress"),
                cards: [
                  {
                    id: "notebook",
                    text: t(
                      "Créer un carnet partagé avec mes idées",
                      "Create a notebook for my ideas",
                    ),
                  },
                  {
                    id: "test",
                    text: t(
                      "Essayer une nouvelle approche",
                      "Try a new approach",
                    ),
                  },
                ],
              },
              {
                id: "done",
                title: t("Terminé", "Done"),
                cards: [
                  {
                    id: "choose",
                    text: t(
                      "Choisir le sujet du projet",
                      "Choose the project topic",
                    ),
                  },
                  {
                    id: "start",
                    text: t("Faire le premier pas", "Take the first step"),
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  });
  await page.setViewportSize({ width: 1360, height: 920 });
  await capture("notes-kanban", `/notes?page=${note.id}`, async () => {
    await expect(page.locator(".notes-kanban-card")).toHaveCount(7);
    await expect(page.locator(".notes-save-status")).toHaveText(
      t("Enregistré", "Saved"),
    );
  });
  await page.setViewportSize({ width: 320, height: 844 });
  await capture("notes-kanban-mobile", `/notes?page=${note.id}`, async () => {
    await expect(page.locator(".notes-kanban-card")).toHaveCount(7);
    await expect(page.locator(".notes-save-status")).toHaveText(
      t("Enregistré", "Saved"),
    );
  });
  await page.setViewportSize({ width: 1360, height: 920 });
}
