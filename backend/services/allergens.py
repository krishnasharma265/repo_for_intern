"""Canonical catalog tags for both saved profiles and historical cart data."""
import re

_ALIASES = {
    "peanuts": "peanut", "groundnut": "peanut", "groundnuts": "peanut",
    "ground nut": "peanut", "ground nuts": "peanut", "pea nut": "peanut",
    "pea nuts": "peanut", "tree nut": "tree_nut", "tree nuts": "tree_nut",
    "treenut": "tree_nut", "treenuts": "tree_nut", "eggs": "egg",
    "milk": "dairy", "soya": "soy", "soybean": "soy", "soybeans": "soy",
    "shell fish": "shellfish", "shrimp": "shellfish", "prawn": "shellfish",
    "prawns": "shellfish",
}


def canonical_allergen(value: str) -> str:
    key = re.sub(r"[\s_-]+", " ", value.casefold()).strip()
    return _ALIASES.get(key, key)
