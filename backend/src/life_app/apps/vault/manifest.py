from life_app.apps.vault.assistant import provider as actions
from life_app.apps.vault.router import router
from life_app.platform.applications.definition import ApplicationDefinition

application = ApplicationDefinition(
    id="vault",
    name="Documents",
    path="/vault",
    icon="vault",
    description="Vos documents importants, organisés et toujours à portée de main.",
    router=router,
    actions=actions,
    translations={
        "en": ("Documents", "Your important documents, organized and always within reach.")
    },
)
