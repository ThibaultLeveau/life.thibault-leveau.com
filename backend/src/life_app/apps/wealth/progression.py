from life_app.apps.wealth.activity import counters, first_reports
from life_app.apps.wealth.models import Report
from life_app.platform.progression.definition import DAYS, STREAKS, Activity, quest_ladder

MILESTONES = (1, 3, 5, 10, 20, 30, 50, 75, 100, 200)


class WealthProgression:
    base_xp = 25
    rules = (
        "25 XP par date de relevé dont la première version contient au moins une ligne, "
        "quel que soit le montant. Corrections, relevés vides, types et projections "
        "n’attribuent aucun gain. Les jours d’activité suivent la confirmation réelle ; "
        "les mois couverts suivent la date du relevé.",
        "25 XP per report date whose first revision contains at least one entry, "
        "regardless of amounts. Corrections, empty reports, types and projections "
        "award nothing. Active days follow the actual confirmation; covered months "
        "follow the report date.",
    )
    titles = (
        ("Observateur", "Observer"),
        ("Gardien des relevés", "Report keeper"),
        ("Repères posés", "Finding bearings"),
        ("Suivi régulier", "Regular reviewer"),
        ("Vision d’ensemble", "Seeing the whole picture"),
        ("Mémoire du parcours", "Journey keeper"),
        ("Archiviste attentif", "Careful archivist"),
        ("Maître du suivi", "Review master"),
        ("Perspective durable", "Lasting perspective"),
        ("Chroniqueur accompli", "Accomplished chronicler"),
    )
    quests = (
        *quest_ladder(
            "reports",
            MILESTONES,
            ("Mes points de repère", "My reference points"),
            (
                "Confirmer {target} dates de relevés non vides.",
                "Confirm {target} non-empty report dates.",
            ),
            "practice",
        ),
        *quest_ladder(
            "account_reports",
            MILESTONES,
            ("Mes comptes à jour", "My reviewed accounts"),
            (
                "Confirmer {target} relevés contenant un compte.",
                "Confirm {target} reports containing an account.",
            ),
            "mastery",
        ),
        *quest_ladder(
            "debt_reports",
            MILESTONES,
            ("Mes dettes suivies", "My reviewed debts"),
            (
                "Confirmer {target} relevés contenant une dette, même soldée.",
                "Confirm {target} reports containing a debt, including a repaid debt.",
            ),
            "exploration",
        ),
        *quest_ladder(
            "months",
            (1, 2, 3, 6, 9, 12, 18, 24, 36, 60),
            ("Une perspective durable", "A lasting perspective"),
            (
                "Couvrir {target} mois distincts avec un relevé non vide.",
                "Cover {target} distinct months with a non-empty report.",
            ),
            "consistency",
        ),
        *quest_ladder(
            "active_days",
            DAYS,
            ("Le rendez-vous du suivi", "A regular review"),
            (
                "Confirmer de nouveaux relevés sur {target} jours distincts.",
                "Confirm new reports on {target} distinct days.",
            ),
            "consistency",
        ),
        *quest_ladder(
            "streak",
            STREAKS,
            ("Garder le rythme", "Keep the rhythm"),
            (
                "Atteindre une série de {target} jours éligibles.",
                "Reach a streak of {target} eligible days.",
            ),
            "streak",
        ),
    )

    def activity(self, report):
        if not report.entries:
            return None
        return Activity(
            f"report:{report.as_of.isoformat()}",
            report.created_at,
            self.base_xp,
            counters(report),
            {"months": [report.as_of.strftime("%Y-%m")]},
        )

    def history(self, db, user):
        for report in db.scalars(
            first_reports(user)
            .order_by(Report.created_at, Report.revision)
            .execution_options(yield_per=100)
        ):
            yield self.activity(report)


provider = WealthProgression()
