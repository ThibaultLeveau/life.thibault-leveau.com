from life_app.apps.wealth.assistant import provider as actions
from life_app.apps.wealth.integrations import provider as metrics
from life_app.apps.wealth.progression import provider as progression
from life_app.apps.wealth.router import router
from life_app.platform.applications.definition import ApplicationDefinition

application = ApplicationDefinition(
    id="wealth",
    name="Patrimoine",
    description="Vos comptes, votre épargne et vos dettes, réunis pour voir plus loin.",
    path="/wealth",
    icon="wallet",
    router=router,
    actions=actions,
    metrics=metrics,
    progression=progression,
    translations={
        "en": ("Wealth", "Your accounts, savings and debts, together in one clear picture.")
    },
)
