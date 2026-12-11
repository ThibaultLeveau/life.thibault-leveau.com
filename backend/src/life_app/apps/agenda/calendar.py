"""Local calendar expansion, bounded by the requested window, without a scheduler."""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from life_app.apps.agenda import schemas as s


def matches(entry, day):
    if day < entry.date:
        return False
    rule = entry.recurrence
    if not rule:
        return day == entry.date
    if rule.until and day > rule.until:
        return False
    return (
        rule.frequency == "daily"
        or (rule.frequency == "weekly" and day.weekday() in rule.weekdays)
        or (rule.frequency == "monthly" and day.day == entry.date.day)
    )


def dates(entry, since, until):
    day = max(since, entry.date)
    while day <= until:
        if matches(entry, day):
            yield day
        day += timedelta(days=1)


def instants(fields: s.Fields):
    """Use the first fold of an ambiguous time; reject gaps by round-tripping UTC."""
    zone = ZoneInfo(fields.timezone)
    result = []
    for clock in (fields.start_time, fields.end_time):
        local = datetime.combine(fields.date, clock)
        instant = local.replace(tzinfo=zone, fold=0).astimezone(UTC)
        if instant.astimezone(zone).replace(tzinfo=None) != local:
            return None
        result.append(instant)
    return tuple(result) if result[1] > result[0] else None
