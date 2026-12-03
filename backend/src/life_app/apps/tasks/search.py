"""Accent-insensitive substring matching without changing stored task text."""

import re
from unicodedata import normalize

from sqlalchemy import func, literal_column

# The same combining-mark range is removed in Python and PostgreSQL after NFD.
DIACRITICS = "[\u0300-\u036f]"


def contains_text(column, query: str):
    folded = re.sub(DIACRITICS, "", normalize("NFD", query))
    text = func.regexp_replace(func.normalize(column, literal_column("NFD")), DIACRITICS, "", "g")
    return text.icontains(folded, autoescape=True)
