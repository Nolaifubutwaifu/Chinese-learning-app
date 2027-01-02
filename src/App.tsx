import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { TopBar } from './components/TopBar'
import { ProgressProvider } from './context/ProgressContext'
import { FlashcardsPage } from './pages/FlashcardsPage'
import { HomePage } from './pages/HomePage'
import { LearnPage } from './pages/LearnPage'
import { MatchPage } from './pages/MatchPage'
import { PlacePage } from './pages/PlacePage'
import { TestPage } from './pages/TestPage'
import { loadDeckFilter, saveDeckFilter } from './lib/filterStore'
import type { DeckFilter } from './types'

function Shell() {
  const [filter, setFilter] = useState<DeckFilter>(() => loadDeckFilter())

  useEffect(() => {
    saveDeckFilter(filter)
  }, [filter])

  return (
    <div className="app-shell">
      <TopBar filter={filter} onFilterChange={setFilter} />
      <Routes>
        <Route path="/" element={<HomePage filter={filter} />} />
        <Route path="/flashcards" element={<FlashcardsPage filter={filter} />} />
        <Route path="/learn" element={<LearnPage filter={filter} />} />
        <Route path="/place" element={<PlacePage filter={filter} />} />
        <Route path="/test" element={<TestPage filter={filter} />} />
        <Route path="/match" element={<MatchPage filter={filter} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

export default function App() {
  return (
    <ProgressProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </ProgressProvider>
  )
}
