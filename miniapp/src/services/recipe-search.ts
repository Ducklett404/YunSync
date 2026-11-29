import { howToCookRecipes, howToCookVersion } from '../data/howtocook'
import { m2RecipeLibrary } from '../data/m2'

export interface RecipeSearchQuery {
  dishNames?: string[]
  ingredients?: string[]
}

export interface RecipeSearchResult {
  id: string
  name: string
  source: string
  version: string
  tags: string[]
  description?: string
  evidence?: string[]
}

const howToCookCategories: Record<string, string> = {
  aquatic: '水产', breakfast: '早餐', condiment: '调味料', dessert: '甜点',
  drink: '饮品', meat_dish: '荤菜', 'semi-finished': '半成品', soup: '汤',
  staple: '主食', vegetable_dish: '素菜',
}

function normalize(text: string) {
  return text.toLowerCase().replace(/[\s、，,。·（）()！？!?]/g, '')
    .replace(/西红柿/g, '番茄')
    .replace(/马铃薯/g, '土豆')
    .replace(/包菜|圆白菜/g, '卷心菜')
}

const searchIndex = [
  ...m2RecipeLibrary.filter(recipe => !recipe.isDemo && ['published', 'approved'].includes(recipe.reviewStatus))
    .map(recipe => ({ id: recipe.id, name: recipe.name, source: recipe.source, version: recipe.version,
      tags: recipe.tags, description: recipe.reason,
      ingredientText: recipe.ingredients.map(item => item.name).join('、') })),
  ...howToCookRecipes.map(recipe => ({ id: recipe.id, name: recipe.name, source: 'HowToCook',
    version: howToCookVersion, tags: [howToCookCategories[recipe.path.split('/')[1]]].filter(Boolean),
    ingredientText: recipe.ingredients })),
].map(({ ingredientText, ...recipe }) => ({
  recipe,
  title: normalize(recipe.name),
  ingredients: normalize(ingredientText.replace(/[\r\n]+/g, '|')),
}))

export function searchRecipes({ dishNames = [], ingredients = [] }: RecipeSearchQuery): RecipeSearchResult[] {
  const names = dishNames.map(normalize).filter(Boolean)
  const foods = [...new Set(ingredients.map(normalize).filter(Boolean))]
  if (!names.length && !foods.length) return []

  const ranked = searchIndex.flatMap(entry => {
    const titleScore = Math.max(0, ...names.map(name => {
      if (entry.title === name) return 3
      if (entry.title.startsWith(name)) return 2
      return entry.title.includes(name) ? 1 : 0
    }))
    if (names.length && !titleScore) return []
    const foodScore = foods.filter(food => entry.ingredients.includes(food)).length
    if (foodScore < foods.length) return []
    return [{ ...entry, titleScore, foodScore }]
  }).sort((a, b) => b.titleScore - a.titleScore || b.foodScore - a.foodScore)

  const titles = new Set<string>()
  const results: RecipeSearchResult[] = []
  for (const entry of ranked) {
    if (titles.has(entry.title)) continue
    titles.add(entry.title)
    results.push(entry.recipe)
    if (results.length === 20) break
  }
  return results
}
