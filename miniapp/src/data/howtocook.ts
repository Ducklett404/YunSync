import catalog from './howtocook.json'

export const howToCookRecipes = catalog.recipes
export const howToCookVersion = catalog.commit

const recipesById = new Map(howToCookRecipes.map(recipe => [recipe.id, recipe]))

export function getHowToCookRecipe(id: string) {
  return recipesById.get(id)
}

export function howToCookSourceUrl(path: string) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  return `https://github.com/Anduin2017/HowToCook/blob/${howToCookVersion}/${encodedPath}`
}
