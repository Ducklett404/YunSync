from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from .maas import MaaSClient
from .natural import MEDICAL_TERMS, OUT_OF_SCOPE_TERMS, UNSUPPORTED_RESTRICTIONS, URGENT_TERMS, _private_text
from .schemas import CookbookQuery


ALIASES = {"西红柿": "番茄", "马铃薯": "土豆", "圆白菜": "卷心菜", "包菜": "卷心菜"}
CATEGORIES = {"aquatic": "水产", "breakfast": "早餐", "condiment": "调味料", "dessert": "甜点",
              "drink": "饮品", "meat_dish": "荤菜", "semi-finished": "半成品", "soup": "汤",
              "staple": "主食", "vegetable_dish": "素菜"}


def normalize(value: str) -> str:
    for alias, canonical in ALIASES.items():
        value = value.replace(alias, canonical)
    return value.lower().strip()


@dataclass(frozen=True)
class Recipe:
    id: str
    name: str
    source: str
    version: str
    tags: list[str]
    ingredients: str
    features: str
    facts: list[str]
    minutes: int | None = None
    oil_per_serving: float | None = None
    non_spicy: bool = False
    complete_ingredients: bool = False


@lru_cache(maxsize=1)
def catalog() -> tuple[Recipe, ...]:
    directory = Path(__file__).resolve().parents[2] / "miniapp/src/data"
    public = json.loads((directory / "cookbook.json").read_text(encoding="utf-8"))
    imported = json.loads((directory / "howtocook.json").read_text(encoding="utf-8"))
    recipes = []
    for row in public:
        if row["isDemo"] or row["reviewStatus"] not in {"published", "approved"}:
            continue
        ingredients = "、".join(i["name"] for i in row["ingredients"])
        amounts = "、".join(i["name"] + i["amount"] for i in row["ingredients"])
        # Only the six reviewed ingredient lists currently carry these annotations.
        oil = OIL_PER_SERVING.get(row["id"]) if row["version"] == "1.0.0" else None
        verified = oil is not None
        facts = [f'{row["servings"]} 人份，用时 {row["minutes"]} 分钟。', "用料：" + amounts,
                 "厨具：" + "、".join(row["tools"])]
        if verified:
            facts.append(f"每人份添加油 {oil:g} 毫升，配方不含辣味调料。")
        facts.extend(step["action"] for step in row["steps"])
        features = "、".join([row["name"], row["category"], *row["tags"], *row["tools"]])
        recipes.append(Recipe(row["id"], row["name"], row["source"], row["version"], row["tags"],
                              normalize(ingredients), features, facts, row["minutes"], oil, verified, verified))
    for row in imported["recipes"]:
        category = CATEGORIES.get(row["path"].split("/")[1], "")
        ingredients = row["ingredients"].strip()
        facts = ["用料：" + ingredients[:450]]
        facts.extend(line.strip()[:220] for line in row["steps"].splitlines() if line.strip())
        recipes.append(Recipe(row["id"], row["name"], "HowToCook", imported["commit"], [category],
                              normalize(ingredients), row["name"] + "、" + category, facts))
    return tuple(recipes)


# Added cooking oil in ml per person, calculated from the versioned public recipe amounts.
OIL_PER_SERVING = {
    "m2-bailu-pear-lotus-soup": 0, "recipe-tomato-egg": 7.5, "recipe-pumpkin-millet-porridge": 0,
    "recipe-mushroom-tofu": 5, "recipe-garlic-greens": 5, "recipe-carrot-chicken": 7.5,
}


def local_query(text: str) -> CookbookQuery | None:
    """Resolve common conjunctive requests only when every meaningful word was understood."""
    rest = normalize(text)
    time = re.search(r"(\d{1,3})\s*分钟(?:以?内)?", rest)
    low_oil = "少油" in rest
    non_spicy = "不辣" in rest or "不吃辣" in rest
    if time:
        rest = rest.replace(time.group(), "")
    foods = []
    vocab = {food for recipe in catalog() if recipe.complete_ingredients for food in recipe.ingredients.split("、")}
    for food in sorted(vocab, key=lambda word: (-len(word), word)):
        if food in rest:
            foods.append(food)
            rest = rest.replace(food, "")
    rest = re.sub(r"不吃辣|不辣|少油|家里有|手头有|想吃|想要|以内|之内|做好|做完|能做什么|可以做什么|有什么菜|推荐|做一道|要求|而且|并且|还有|[有和要的，,、。？?\s]", "", rest)
    minutes = int(time[1]) if time else None
    if rest or (minutes is not None and minutes < 1) or not (foods or minutes or low_oil or non_spicy):
        return None
    return CookbookQuery(dishNames=[], ingredients=foods, excludedIngredients=[], maxMinutes=minutes,
                         lowOil=low_oil, nonSpicy=non_spicy, features=[], unsupported=[])


def retrieve(query: CookbookQuery) -> list[Recipe]:
    names = [normalize(s) for s in query.dishNames]
    foods = [normalize(s) for s in query.ingredients]
    excluded = [normalize(s) for s in query.excludedIngredients]
    ranked = []
    for recipe in catalog():
        title = normalize(recipe.name)
        if names and not any(name in title for name in names):
            continue
        if not all(food in recipe.ingredients for food in foods):
            continue
        if excluded and (not recipe.complete_ingredients or any(food in recipe.ingredients for food in excluded)):
            continue
        if query.maxMinutes is not None and (recipe.minutes is None or recipe.minutes > query.maxMinutes):
            continue
        if query.lowOil and (recipe.oil_per_serving is None or recipe.oil_per_serving > 5):
            continue
        if query.nonSpicy and not recipe.non_spicy:
            continue
        if not all(normalize(term) in normalize(recipe.features) for term in query.features):
            continue
        ranked.append((title in names, sum(food in title for food in foods), recipe))
    ranked.sort(key=lambda match: (-int(match[0]), -match[1]))
    unique = {}
    for _, _, recipe in ranked:
        unique.setdefault(normalize(recipe.name), recipe)
    return list(unique.values())[:8]


def answer_question(text: str, maas: MaaSClient) -> dict:
    def empty(status, message):
        return {"status": status, "message": message, "results": []}

    guarded = URGENT_TERMS + MEDICAL_TERMS + OUT_OF_SCOPE_TERMS + UNSUPPORTED_RESTRICTIONS
    if any(term in text for term in guarded) or re.search(r"过敏|不耐受|医嘱|忌口|不能吃|清真|无麸质", text):
        return empty("skipped", "此要求涉及饮食限制，请使用个人档案和安全筛查。")
    text = _private_text(text)
    query = local_query(text)
    if query is None:
        query, _ = maas.cookbook_query(text)
    if query is None:
        return empty("unavailable", "暂时无法解析全部条件。可以输入菜名，或列出食材、分钟数和口味。")
    if query.unsupported:
        return empty("unsupported", "菜谱资料无法核实这些条件：" + "、".join(query.unsupported))
    if not any(query.model_dump().values()):
        return empty("unrecognized", "请提供想吃的菜、食材或烹饪要求。")
    matches = retrieve(query)
    if not matches:
        return empty("no_match", "库中没有能核实全部条件的食谱。可以放宽时间或口味要求再试。")
    candidates = {r.id: {"name": r.name, "source": r.source, "version": r.version, "facts": r.facts[:8]} for r in matches}
    answer, _ = maas.cookbook_answer(text, candidates)
    citations = {choice["id"]: choice for choice in answer["choices"]} if answer else {}
    by_id = {r.id: r for r in matches}
    ordered = [by_id[key] for key in citations] + [r for r in matches if r.id not in citations]
    results = []
    for r in ordered:
        choice = citations.get(r.id, {})
        evidence = [r.facts[i] for i in dict.fromkeys(choice.get("evidence", []))]
        results.append({"id": r.id, "name": r.name, "source": r.source, "version": r.version,
                        "tags": r.tags, "description": choice.get("reason") or r.facts[0], "evidence": evidence})
    return {"status": "assisted" if answer else "retrieved",
            "message": "AI 已根据菜谱原文挑选，推荐依据列在对应菜谱下。" if answer else "按条件查到以下菜谱。AI 解读暂不可用。",
            "results": results}
