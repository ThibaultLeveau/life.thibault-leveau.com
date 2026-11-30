"""Immutable first confirmations shared by Wealth's optional providers."""

from sqlalchemy import func, select

from life_app.apps.wealth.models import Report


def first_reports(user):
    # Select the first revision BEFORE filtering dates or content: a correction
    # must never become a new activity, even when the original report was empty.
    revisions = (
        select(func.min(Report.revision)).where(Report.owner_id == user.id).group_by(Report.as_of)
    )
    return select(Report).where(
        Report.owner_id == user.id,
        Report.revision.in_(revisions),
        func.jsonb_array_length(Report.entries) > 0,
    )


def counters(report):
    kinds = {entry["kind"] for entry in report.entries}
    return {
        "reports": 1,
        "account_reports": int("account" in kinds),
        "debt_reports": int("debt" in kinds),
    }
