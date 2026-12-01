"""Archive completed shopping lists while preserving purchases and immutable history."""

from alembic import op

revision = "0023_shopping_archives"
down_revision = "0022_answer_blocks"
branch_labels = None
depends_on = None


def upgrade():
    # Record the archive at migration time, never rewrite the original completion.
    # No reward key: this is organization of existing data, not a new achievement.
    op.execute("""
        WITH archived AS (
            UPDATE recipes_lists
            SET archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP,
                version = version + 1
            WHERE completed_at IS NOT NULL AND archived_at IS NULL
            RETURNING *
        )
        INSERT INTO recipes_events
            (id, owner_id, list_id, kind, occurred_at, snapshot)
        SELECT gen_random_uuid(), a.owner_id, a.id, 'archived', a.archived_at,
            jsonb_build_object(
                'id', a.id, 'title', a.title, 'kind', a.kind, 'version', a.version,
                'created_at', a.created_at, 'updated_at', a.updated_at,
                'completed_at', a.completed_at, 'archived_at', a.archived_at,
                'items', COALESCE((
                    SELECT jsonb_agg(jsonb_build_object(
                        'id', i.id, 'ingredient_id', i.ingredient_id,
                        'name', CASE WHEN i.ingredient_id IS NULL THEN i.name
                            WHEN u.locale = 'en' THEN g.name_en ELSE g.name_fr END,
                        'category', COALESCE(g.category, 'other'),
                        'quantity', i.quantity::text, 'unit', i.unit,
                        'position', i.position,
                        'purchased_quantity', i.purchased_quantity::text,
                        'checked', i.quantity = i.purchased_quantity
                    ) ORDER BY i.position, i.id)
                    FROM recipes_list_items i
                    LEFT JOIN recipes_ingredients g ON g.id = i.ingredient_id
                    WHERE i.list_id = a.id
                ), '[]'::jsonb)
            )
        FROM archived a JOIN users u ON u.id = a.owner_id
    """)
    op.create_check_constraint(
        "ck_recipes_completed_archived",
        "recipes_lists",
        "completed_at IS NULL OR archived_at IS NOT NULL",
    )


def downgrade():
    # Keep archives and their events: reverting the invariant must not erase history.
    op.drop_constraint("ck_recipes_completed_archived", "recipes_lists", type_="check")
