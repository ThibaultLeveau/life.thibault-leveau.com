import calendar
import hashlib
import json
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from uuid import uuid5
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func, select

from life_app.apps.wealth import models as m
from life_app.apps.wealth import schemas as s
from life_app.apps.wealth.messages import tr
from life_app.apps.wealth.progression import provider as progression
from life_app.core.database import utcnow
from life_app.platform.progression.service import record

PRESETS = (
    ("current", "account", "cash"),
    ("savings", "account", "savings"),
    ("pea", "account", "investment"),
    ("per", "account", "investment"),
    ("pel", "account", "savings"),
    ("securities", "account", "investment"),
    ("crypto", "account", "investment"),
    ("property", "account", "property"),
    ("other", "account", "other"),
    ("one_off", "debt", "one_off"),
    ("monthly", "debt", "monthly"),
)


def today():
    return utcnow().astimezone(ZoneInfo("Europe/Paris")).date()


def version(db, user):
    portfolio = db.get(m.Portfolio, user.id)
    return portfolio.version if portfolio else 0


def types(db, user):
    if db.get(m.Portfolio, user.id) is None:
        return [
            m.AssetType(
                id=uuid5(user.id, "wealth:" + key),
                owner_id=user.id,
                name=None,
                builtin_key=key,
                kind=kind,
                category=category,
                deleted=False,
            )
            for key, kind, category in PRESETS
        ]
    order = {key: index for index, (key, _, _) in enumerate(PRESETS)}
    return sorted(
        db.scalars(
            select(m.AssetType).where(
                m.AssetType.owner_id == user.id, m.AssetType.deleted.is_(False)
            )
        ),
        key=lambda row: (
            row.kind != "account",
            order.get(row.builtin_key, 100),
            (row.name or "").casefold(),
            str(row.id),
        ),
    )


def type_output(item):
    return s.TypeOutput(
        id=item.id,
        name=item.name or tr("type_" + item.builtin_key),
        kind=item.kind,
        category=item.category,
        builtin_key=item.builtin_key,
    )


def begin_write(db, user, expected):
    current = version(db, user)
    if current != expected:
        raise HTTPException(409, tr("conflict"))
    if current == 0:
        defaults = types(db, user)
        db.add(m.Portfolio(owner_id=user.id, version=1))
        db.add_all(defaults)
    else:
        db.get(m.Portfolio, user.id).version += 1
    db.flush()


def items(db, user):
    return list(
        db.scalars(
            select(m.Item).where(m.Item.owner_id == user.id).order_by(m.Item.name, m.Item.id)
        )
    )


def totals(entries):
    assets = sum(max(0, e.balance_cents) for e in entries if e.kind == "account")
    debts = sum(e.balance_cents if e.kind == "debt" else max(0, -e.balance_cents) for e in entries)
    savings = sum(e.balance_cents for e in entries if e.category in ("savings", "investment"))
    return s.Totals(
        assets_cents=assets, debts_cents=debts, net_cents=assets - debts, savings_cents=savings
    )


def report_output(row, full=True):
    entries = [s.SnapshotEntry.model_validate(e) for e in row.entries]
    values = dict(
        id=row.id,
        as_of=row.as_of,
        revision=row.revision,
        note=row.note,
        created_at=row.created_at,
        **totals(entries).model_dump(),
    )
    return s.ReportOutput(**values, entries=entries) if full else s.ReportSummary(**values)


def report_rows(db, user):
    # Corrections append revisions; the chart uses only the latest revision per date.
    return db.scalars(
        select(m.Report)
        .where(m.Report.owner_id == user.id)
        .distinct(m.Report.as_of)
        .order_by(m.Report.as_of, m.Report.revision.desc())
        .execution_options(yield_per=20)
    )


def state(db, user):
    return s.State(
        version=version(db, user),
        today=today(),
        types=[type_output(t) for t in types(db, user)],
        items=[s.ItemOutput.model_validate(i) for i in items(db, user)],
        history=[report_output(r, False) for r in report_rows(db, user)],
    )


def save_types(db, user, payload):
    begin_write(db, user, payload.expected_version)
    previous = {t.id: t for t in types(db, user)}
    proposed = {t.id: t for t in payload.types}
    if len(proposed) != len(payload.types) or len(
        {(t.kind, t.name.casefold()) for t in payload.types}
    ) != len(payload.types):
        raise HTTPException(422, tr("duplicate"))
    for item in items(db, user):
        if item.archived:
            continue
        target = proposed.get(item.type_id)
        if (
            target is None
            or target.kind != item.kind
            or ((target.category == "monthly") != (item.schedule is not None))
        ):
            raise HTTPException(409, tr("type_used"))
    for id, value in proposed.items():
        row = previous.get(id)
        if row is None:
            if db.get(m.AssetType, id) is not None:
                raise HTTPException(409, tr("identifier"))
            row = m.AssetType(id=id, owner_id=user.id, builtin_key=None)
            db.add(row)
        elif row.kind != value.kind:
            raise HTTPException(422, tr("category"))
        # Keep default translations until the user actually changes the name.
        if id not in previous or value.name != type_output(row).name:
            row.name, row.builtin_key = value.name, None
        row.kind, row.category, row.deleted = value.kind, value.category, False
    for id, row in previous.items():
        if id not in proposed:
            row.deleted = True
    db.flush()
    return state(db, user)


def interest(balance, rate):
    return int(
        (Decimal(balance) * Decimal(rate) / Decimal(120000)).quantize(
            Decimal(1), rounding=ROUND_HALF_UP
        )
    )


def installments(balance, anchor, schedule, *, until=None, limit=600):
    """Calendar dates stay anchored to the first payment day, including month ends.

    The anchor is a confirmed end-of-day balance: its own payment is already included.
    Interest is a monthly estimate (annual nominal rate / 12), without insurance/fees.
    """
    first = schedule.first_payment_on
    month = max(0, (anchor.year - first.year) * 12 + anchor.month - first.month)
    output = []
    while balance > 0 and len(output) < limit:
        year, index = divmod(first.year * 12 + first.month - 1 + month, 12)
        if year > 2199:
            break
        on = date(year, index + 1, min(first.day, calendar.monthrange(year, index + 1)[1]))
        month += 1
        if on <= anchor:
            continue
        if until is not None and on > until:
            break
        cost = interest(balance, schedule.annual_rate_bps)
        if schedule.payment_cents <= cost:
            raise HTTPException(422, tr("amortization"))
        payment = min(schedule.payment_cents, balance + cost)
        principal = payment - cost
        balance -= principal
        output.append(
            s.Installment(
                on=on,
                payment_cents=payment,
                interest_cents=cost,
                principal_cents=principal,
                remaining_cents=balance,
            )
        )
    return output


def projection(db, user, as_of):
    rows = items(db, user)
    if any(not i.archived and as_of < i.balance_date for i in rows):
        raise HTTPException(422, tr("date_order"))
    result = []
    for item in rows:
        plan = (
            installments(
                item.balance_cents,
                item.balance_date,
                s.Schedule.model_validate(item.schedule),
                until=as_of,
                limit=3600,
            )
            if item.schedule
            else []
        )
        result.append(
            s.Projection(
                id=item.id,
                balance_cents=plan[-1].remaining_cents if plan else item.balance_cents,
                payments=len(plan),
                estimated=bool(plan),
            )
        )
    return s.ProjectionOutput(version=version(db, user), as_of=as_of, items=result)


def schedule(db, user, id):
    item = db.scalar(select(m.Item).where(m.Item.owner_id == user.id, m.Item.id == id))
    if item is None:
        raise HTTPException(404, tr("not_found"))
    plan = (
        installments(
            item.balance_cents, item.balance_date, s.Schedule.model_validate(item.schedule)
        )
        if item.schedule
        else []
    )
    return s.ScheduleOutput(
        item_id=id,
        balance_date=item.balance_date,
        installments=plan,
        truncated=bool(plan and plan[-1].remaining_cents > 0),
    )


def save_report(db, user, payload):
    fingerprint = hashlib.sha256(
        json.dumps(payload.model_dump(mode="json"), sort_keys=True, ensure_ascii=False).encode()
    ).hexdigest()
    prior = db.scalar(
        select(m.Report).where(
            m.Report.owner_id == user.id, m.Report.request_id == payload.request_id
        )
    )
    if prior is not None:
        if prior.request_hash != fingerprint:
            raise HTTPException(409, tr("idempotency"))
        return report_output(prior)
    begin_write(db, user, payload.expected_version)
    latest = db.scalar(select(func.max(m.Report.as_of)).where(m.Report.owner_id == user.id))
    if payload.as_of > today() or (latest and payload.as_of < latest):
        raise HTTPException(422, tr("date_order"))
    if (
        db.scalar(select(func.count()).select_from(m.Report).where(m.Report.owner_id == user.id))
        >= 5000
    ):
        raise HTTPException(422, tr("limit"))
    existing = {i.id: i for i in items(db, user)}
    defined = {t.id: t for t in types(db, user)}
    given = {e.id for e in payload.entries}
    removed = set(payload.removed_ids)
    active = {i.id for i in existing.values() if not i.archived}
    if (
        len(given) != len(payload.entries)
        or len(removed) != len(payload.removed_ids)
        or given & removed
        or not removed <= active
        or not active <= given | removed
    ):
        raise HTTPException(422, tr("complete"))
    if len(set(existing) | given) > 1000:
        raise HTTPException(422, tr("limit"))
    frozen = []
    for entry in payload.entries:
        type_row = defined.get(entry.type_id)
        if type_row is None:
            raise HTTPException(404, tr("not_found"))
        if type_row.kind == "debt" and entry.balance_cents < 0:
            raise HTTPException(422, tr("negative_debt"))
        if (type_row.category == "monthly") != (entry.schedule is not None):
            raise HTTPException(422, tr("schedule"))
        if (
            entry.schedule
            and entry.balance_cents > 0
            and entry.schedule.payment_cents
            <= interest(entry.balance_cents, entry.schedule.annual_rate_bps)
        ):
            raise HTTPException(422, tr("amortization"))
        row = existing.get(entry.id)
        if row is None:
            if db.get(m.Item, entry.id) is not None:
                raise HTTPException(409, tr("identifier"))
            row = m.Item(id=entry.id, owner_id=user.id, kind=type_row.kind)
            db.add(row)
        elif row.kind != type_row.kind:
            raise HTTPException(422, tr("category"))
        row.name, row.type_id, row.balance_cents = entry.name, entry.type_id, entry.balance_cents
        row.balance_date, row.archived = payload.as_of, False
        row.schedule = entry.schedule.model_dump(mode="json") if entry.schedule else None
        frozen.append(
            s.SnapshotEntry(
                **entry.model_dump(),
                kind=type_row.kind,
                type_name=type_output(type_row).name,
                category=type_row.category,
                builtin_key=type_row.builtin_key,
            ).model_dump(mode="json")
        )
    for id in removed:
        existing[id].archived = True
    row = m.Report(
        owner_id=user.id,
        request_id=payload.request_id,
        request_hash=fingerprint,
        as_of=payload.as_of,
        revision=version(db, user),
        entries=frozen,
        note=payload.note,
    )
    db.add(row)
    db.flush()
    if latest != payload.as_of:
        record(db, user, "wealth", progression, progression.activity(row))
    return report_output(row)


def report(db, user, id):
    row = db.scalar(select(m.Report).where(m.Report.owner_id == user.id, m.Report.id == id))
    if row is None:
        raise HTTPException(404, tr("not_found"))
    return report_output(row)


def revisions(db, user, as_of):
    return [
        report_output(r, False)
        for r in db.scalars(
            select(m.Report)
            .where(m.Report.owner_id == user.id, m.Report.as_of == as_of)
            .order_by(m.Report.revision.desc())
        )
    ]
