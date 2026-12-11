from fastapi import HTTPException

from life_app.platform.applications.service import find_application
from life_app.platform.integrations.messages import tr
from life_app.platform.integrations.service import active


def provider(db, user, definitions, application_id):
    definition = find_application(definitions, application_id)
    if definition.resources is None:
        raise HTTPException(404, tr("not_found"))
    if not active(db, user, definition):
        # A disabled source does not unmount the consuming application.
        raise HTTPException(409, tr("disabled"))
    return definition.resources
