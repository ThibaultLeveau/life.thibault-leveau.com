from life_app.apps.agenda.assistant import provider as actions
from life_app.apps.agenda.router import router
from life_app.platform.applications.definition import ApplicationDefinition

application = ApplicationDefinition(
    id="agenda",
    name="Agenda",
    path="/agenda",
    icon="agenda",
    router=router,
    description="Réservez du temps pour vos rendez-vous et les tâches qui comptent.",
    translations={"en": ("Calendar", "Make time for appointments and the tasks that matter.")},
    actions=actions,
)
