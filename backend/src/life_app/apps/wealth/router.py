from uuid import UUID

from fastapi import APIRouter

from life_app.apps.wealth import schemas as s
from life_app.apps.wealth import service as svc
from life_app.core.database import Database
from life_app.platform.auth.service import CurrentUser

router = APIRouter(prefix="/wealth", tags=["Wealth"])


@router.get("/state", response_model=s.State)
def state(user: CurrentUser, db: Database):
    return svc.state(db, user)


@router.put("/types", response_model=s.State)
def types(payload: s.TypesInput, user: CurrentUser, db: Database):
    result = svc.save_types(db, user, payload)
    db.commit()
    return result


@router.get("/projection", response_model=s.ProjectionOutput)
def projection(as_of: s.Day, user: CurrentUser, db: Database):
    return svc.projection(db, user, as_of)


@router.get("/items/{id}/schedule", response_model=s.ScheduleOutput)
def schedule(id: UUID, user: CurrentUser, db: Database):
    return svc.schedule(db, user, id)


@router.post("/reports", response_model=s.ReportOutput, status_code=201)
def save(payload: s.ReportInput, user: CurrentUser, db: Database):
    result = svc.save_report(db, user, payload)
    db.commit()
    return result


@router.get("/reports/{id}", response_model=s.ReportOutput)
def report(id: UUID, user: CurrentUser, db: Database):
    return svc.report(db, user, id)


@router.get("/revisions", response_model=list[s.ReportSummary])
def revisions(as_of: s.Day, user: CurrentUser, db: Database):
    return svc.revisions(db, user, as_of)
