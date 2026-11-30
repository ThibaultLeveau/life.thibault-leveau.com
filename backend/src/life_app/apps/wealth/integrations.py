from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func, select

from life_app.apps.wealth.activity import counters, first_reports
from life_app.apps.wealth.messages import tr
from life_app.apps.wealth.models import Report
from life_app.apps.wealth.service import report_output
from life_app.core.database import utcnow
from life_app.platform.integrations.periods import utc_window
from life_app.platform.integrations.schemas import MetricDefinition, MetricValue
from life_app.platform.integrations.service import aggregate

COUNTS = ("reports", "account_reports", "debt_reports", "review_days")
BALANCES = ("assets", "debts", "net", "savings")


class WealthMetrics:
    def catalogue(self):
        return [
            MetricDefinition(
                id=id,
                label=tr("metric_" + id),
                description=tr("metric_" + id + "_description"),
                unit="EUR" if id in BALANCES else "",
                aggregations=["latest", "average", "min", "max", "change"]
                if id in BALANCES
                else ["count"],
            )
            for id in (*COUNTS, *BALANCES)
        ]

    def options(self, db, user, filter_id, q, offset, limit):
        raise HTTPException(404, tr("not_found"))

    def evaluate(self, db, user, query):
        if query.metric_id in COUNTS:
            start, end = utc_window(query.since, query.until, query.timezone)
            rows = db.scalars(
                first_reports(user)
                .where(
                    Report.created_at >= start,
                    Report.created_at < end,
                )
                .execution_options(yield_per=100)
            )
            count = value = 0
            days = set()
            for row in rows:
                count += 1
                if query.metric_id == "review_days":
                    days.add(row.created_at.astimezone(ZoneInfo(query.timezone)).date())
                else:
                    value += counters(row)[query.metric_id]
            return MetricValue(
                value=len(days) if query.metric_id == "review_days" else value,
                sample_count=count,
                observed_at=utcnow(),
            )

        # Balances use the latest immutable correction of each statement date,
        # not today's item values or estimated installments.
        revisions = (
            select(func.max(Report.revision))
            .where(Report.owner_id == user.id)
            .group_by(Report.as_of)
        )
        rows = db.scalars(
            select(Report)
            .where(
                Report.owner_id == user.id,
                Report.revision.in_(revisions),
                Report.as_of >= query.since,
                Report.as_of <= query.until,
            )
            .order_by(Report.as_of)
            .execution_options(yield_per=100)
        )
        values = [getattr(report_output(r, False), query.metric_id + "_cents") / 100 for r in rows]
        value = aggregate(values, query.aggregation)
        return MetricValue(
            value=value,
            state="missing" if value is None else "ok",
            sample_count=len(values),
            observed_at=utcnow(),
        )


provider = WealthMetrics()
