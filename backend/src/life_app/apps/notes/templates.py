"""Starter writing templates are localized API data, never personal sample notes."""

from life_app.apps.notes import schemas as s
from life_app.core.i18n import locale


def catalogue():
    en = locale() == "en"
    definitions = [
        (
            "meeting",
            "🗒️",
            ("Notes de réunion", "Meeting notes"),
            (
                "Décisions claires, prochaines étapes concrètes.",
                "Clear decisions and concrete next steps.",
            ),
            [
                ("Contexte", "Context"),
                ("Points à aborder", "Agenda"),
                ("Notes et décisions", "Notes and decisions"),
                ("Prochaines étapes", "Next steps"),
            ],
        ),
        (
            "project",
            "🧭",
            ("Carnet de projet", "Project notebook"),
            (
                "De l'intention aux idées qui prennent forme.",
                "From an intention to ideas taking shape.",
            ),
            [
                ("L'intention", "The intention"),
                ("Ce qui compte", "What matters"),
                ("Idées et recherches", "Ideas and research"),
                ("Prochain petit pas", "The next small step"),
            ],
        ),
        (
            "journal",
            "☀️",
            ("Journal personnel", "Daily journal"),
            (
                "Un moment pour vous, sans page intimidante.",
                "A moment for yourself, without a daunting blank page.",
            ),
            [
                ("Aujourd'hui, je me sens…", "Today, I feel…"),
                ("Ce que je retiens", "What I am taking away"),
                ("Une petite gratitude", "A little gratitude"),
                ("Demain", "Tomorrow"),
            ],
        ),
        (
            "reading",
            "📚",
            ("Notes de lecture", "Reading notes"),
            ("Gardez les idées qui méritent de rester.", "Keep the ideas worth remembering."),
            [
                ("Le livre et son auteur", "The book and its author"),
                ("L'idée principale", "The central idea"),
                ("Passages à retenir", "Passages to remember"),
                ("Ce que j'en fais", "What I will do with it"),
            ],
        ),
        (
            "weekly",
            "🌿",
            ("Bilan de la semaine", "Weekly reflection"),
            ("Prendre du recul et choisir la suite.", "Step back and choose what comes next."),
            [
                ("Les beaux moments", "The good moments"),
                ("Ce que j'ai appris", "What I learned"),
                ("Ce que je laisse derrière moi", "What I am leaving behind"),
                ("Mes intentions pour la suite", "My intentions for next week"),
            ],
        ),
        (
            "knowledge",
            "💡",
            ("Fiche de connaissance", "Knowledge note"),
            (
                "Comprendre, relier et retrouver facilement.",
                "Understand, connect and find things again.",
            ),
            [
                ("En quelques mots", "In a few words"),
                ("Comprendre le sujet", "Understanding the subject"),
                ("Exemples et liens", "Examples and links"),
                ("Questions ouvertes", "Open questions"),
            ],
        ),
    ]
    result = []
    for id, icon, title, description, headings in definitions:
        content = []
        for heading in headings:
            content.extend(
                [
                    {
                        "type": "heading",
                        "attrs": {"level": 2},
                        "content": [{"type": "text", "text": heading[en]}],
                    },
                    {"type": "paragraph"},
                ]
            )
        result.append(
            s.Template(
                id=id,
                title=title[en],
                description=description[en],
                icon=icon,
                content={"type": "doc", "content": content},
            )
        )
    return result
