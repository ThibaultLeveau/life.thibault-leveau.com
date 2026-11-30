"""The same private portfolio contracts are available to Life AI with confirmation."""

from uuid import UUID

from life_app.apps.wealth import schemas as s
from life_app.apps.wealth import service as svc
from life_app.platform.assistant.definition import ActionDefinition, ActionProvider, arguments

provider = ActionProvider(
    actions=(
        ActionDefinition(
            name="get_state",
            description=(
                "Read confirmed wealth reports, types, accounts and debts. Amounts are "
                "EUR cents; estimates are separate."
            ),
            input_model=arguments("WealthState"),
            handler=lambda c, a: svc.state(c.db, c.user),
            method="GET",
            path="/wealth/state",
            output_model=s.State,
            labels=("Consulter le patrimoine", "View wealth"),
        ),
        ActionDefinition(
            name="save_types",
            description=(
                "Replace personal account/debt types at the expected portfolio version."
                " Used types cannot be removed. Preview required."
            ),
            input_model=arguments("WealthTypes", payload=(s.TypesInput, ...)),
            handler=lambda c, a: svc.save_types(c.db, c.user, a.payload),
            method="PUT",
            path="/wealth/types",
            output_model=s.State,
            mutating=True,
            confirmation=True,
            labels=("Configurer les types", "Configure types"),
        ),
        ActionDefinition(
            name="project_debts",
            description=(
                "Estimate balances on a date without recording payments or confirming a report."
            ),
            input_model=arguments("WealthProjection", as_of=(s.Day, ...)),
            handler=lambda c, a: svc.projection(c.db, c.user, a.as_of),
            method="GET",
            path="/wealth/projection",
            output_model=s.ProjectionOutput,
            labels=("Estimer les dettes", "Estimate debts"),
        ),
        ActionDefinition(
            name="get_schedule",
            description=(
                "Read up to 600 estimated installments from a confirmed debt balance. "
                "No actual payment is executed."
            ),
            input_model=arguments("WealthSchedule", id=(UUID, ...)),
            handler=lambda c, a: svc.schedule(c.db, c.user, a.id),
            method="GET",
            path="/wealth/items/{id}/schedule",
            output_model=s.ScheduleOutput,
            labels=("Consulter un échéancier", "View a schedule"),
        ),
        ActionDefinition(
            name="save_report",
            description=(
                "Atomically confirm a complete dated wealth report, including "
                "additions, changes and explicit removals. Preserve historical "
                "revisions. Preview and user confirmation required; never invent "
                "balances."
            ),
            input_model=arguments("WealthSaveReport", payload=(s.ReportInput, ...)),
            handler=lambda c, a: svc.save_report(c.db, c.user, a.payload),
            method="POST",
            path="/wealth/reports",
            output_model=s.ReportOutput,
            mutating=True,
            confirmation=True,
            labels=("Enregistrer un relevé", "Save a report"),
        ),
        ActionDefinition(
            name="get_report",
            description="Read all frozen entries and totals of an owned historical wealth report.",
            input_model=arguments("WealthReport", id=(UUID, ...)),
            handler=lambda c, a: svc.report(c.db, c.user, a.id),
            method="GET",
            path="/wealth/reports/{id}",
            output_model=s.ReportOutput,
            labels=("Consulter un relevé", "View a report"),
        ),
        ActionDefinition(
            name="get_revisions",
            description="Read every preserved revision of a report date, newest first.",
            input_model=arguments("WealthRevisions", as_of=(s.Day, ...)),
            handler=lambda c, a: svc.revisions(c.db, c.user, a.as_of),
            method="GET",
            path="/wealth/revisions",
            output_model=list[s.ReportSummary],
            labels=("Consulter les corrections", "View corrections"),
        ),
    )
)
