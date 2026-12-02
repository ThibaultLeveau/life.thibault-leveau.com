from life_app.apps.notes.assistant import provider as actions
from life_app.apps.notes.router import router
from life_app.platform.applications.definition import ApplicationDefinition

application = ApplicationDefinition(
    id="notes",
    name="Notes",
    description="Un espace calme pour écrire, relier vos idées et garder l'essentiel.",
    path="/notes",
    icon="notebook",
    router=router,
    actions=actions,
    translations={"en": ("Notes", "A quiet place to write, connect ideas and keep what matters.")},
)
