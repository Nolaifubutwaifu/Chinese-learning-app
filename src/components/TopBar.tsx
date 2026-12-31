import { Link } from 'react-router-dom'
import { useProgress } from '../context/ProgressContext'
import { categoriesOf } from '../lib/cards'
import type { DeckFilter, TypeFilter } from '../types'
import { MoonIcon, SunIcon } from './Icons'

export function TopBar({
  filter,
  onFilterChange,
}: {
  filter: DeckFilter
  onFilterChange: (filter: DeckFilter) => void
}) {
  const { theme, toggleTheme } = useProgress()
  const categories = categoriesOf()

  const setType = (type: TypeFilter) => onFilterChange({ ...filter, type })

  return (
    <header className="topbar">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-2 md:flex-row md:items-center md:justify-between md:gap-3 md:py-3">
        <div className="flex items-center justify-between gap-3">
          <Link to="/" className="brand-link flex items-center gap-2 no-underline" style={{ color: 'inherit' }}>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#4255ff] text-lg font-black text-white">
              汉
            </span>
            <span className="font-bold">Mandarin Flashcards</span>
          </Link>
          <div className="flex items-center gap-2">
            <a
              href="https://taigaprojects.space"
              className="muted hidden text-sm no-underline hover:underline sm:inline"
            >
              taigaprojects.space
            </a>
            <button
              type="button"
              className="btn btn-ghost theme-toggle-mobile"
              style={{ padding: '0.45rem 0.7rem' }}
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </div>
        <div className="filter-scroll">
          {(
            [
              ['all', 'All'],
              ['starred', 'Starred'],
            ] as const
          ).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              className={`chip ${filter.kind === kind ? 'active' : ''}`}
              onClick={() => onFilterChange({ kind, type: filter.type })}
            >
              {label}
            </button>
          ))}
          {(
            [
              ['all', 'Words + phrases'],
              ['words', 'Words'],
              ['phrases', 'Phrases'],
            ] as const
          ).map(([type, label]) => (
            <button
              key={type}
              type="button"
              className={`chip ${filter.type === type ? 'active' : ''}`}
              onClick={() => setType(type)}
            >
              {label}
            </button>
          ))}
          <select
            aria-label="Filter by category"
            value={filter.kind === 'category' ? filter.category : ''}
            onChange={(event) => {
              const category = event.target.value
              onFilterChange(
                category
                  ? { kind: 'category', category, type: filter.type }
                  : { kind: 'all', type: filter.type },
              )
            }}
            className="category-filter"
          >
            <option value="">Category</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-ghost theme-toggle-desktop"
            style={{ padding: '0.45rem 0.7rem' }}
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </div>
    </header>
  )
}
