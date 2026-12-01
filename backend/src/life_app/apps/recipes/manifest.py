from life_app.apps.recipes.assistant import provider as actions
from life_app.apps.recipes.integrations import provider as metrics
from life_app.apps.recipes.progression import provider as progression
from life_app.apps.recipes.router import router
from life_app.platform.applications.definition import ApplicationDefinition

application = ApplicationDefinition(
    id="recipes",
    name="Cuisine",
    description="Recettes et listes de courses. De l’idée à l’assiette, tout est prêt.",
    path="/recipes",
    icon="book",
    router=router,
    actions=actions,
    metrics=metrics,
    progression=progression,
    translations={
        "en": (
            "Cooking Planner",
            "Recipes and shopping lists. From the first idea to the dinner table.",
        )
    },
)
