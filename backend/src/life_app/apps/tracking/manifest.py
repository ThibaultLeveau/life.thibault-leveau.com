from life_app.apps.tracking.assistant import provider as actions
from life_app.apps.tracking.progression import provider as progression
from life_app.apps.tracking.router import router
from life_app.platform.applications.definition import ApplicationDefinition

application = ApplicationDefinition(
    id="tracking",
    name="Habitudes",
    description="Habitudes et suivi des progrès. Trouvez votre rythme, un jour à la fois.",
    path="/tracking",
    icon="calendar",
    router=router,
    actions=actions,
    progression=progression,
    translations={
        "en": (
            "Habit Tracker",
            "Habits and progress tracking. Find your rhythm, one day at a time.",
        )
    },
)
