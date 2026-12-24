import type { Recipe } from '../core/recipe.ts'
import type { Table } from '../game/table.ts'
import type { Hud } from '../ui/hud.ts'

export interface Stage {
  table: Table
  hud: Hud
}

export interface Mode {
  title: string
  free: boolean
  readonly answer?: Recipe
  start(): void
  change(): void
  unfold?(): void
  next?(): void
  stop?(): void
}
