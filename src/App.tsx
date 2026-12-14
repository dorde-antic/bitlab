import { QuickStart } from './QuickStart'
import { useState } from 'react'
import { useLibrary } from './library/useLibrary'
import { componentStore, circuits } from './storage/circuits'
import { Learn } from './learn/Learn'
import { progressStore } from './storage/progress'
import { Builder } from './editor/Builder'
import './styles.css'
import './learn/learn.css'

const modules = [
  ['Learn', 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'],
  ['Circuit Builder', 'M3 3h7v7H3zM14 14h7v7h-7zM10 6h8v8M6 10v8h8'],
  ['Component Library', 'M3 4v16M7 4v16M11 5v15M15 5l5 14'],
  ['Challenges', 'M6 4h12v5a6 6 0 0 1-12 0zM6 6H2q0 6 5 6M18 6h4q0 6-5 6M12 15v5M8 20h8'],
  ['CPU Workspace', 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3'],
] as const
export function App() {
  const { catalog, saveLibrary, warning, ready } = useLibrary(componentStore)
  const [store] = useState(() => progressStore(() => window.localStorage))

  const [page, setPage] = useState<string>('Circuit Builder')
  const [help, setHelp] = useState(false)
  const editing = page === 'Circuit Builder' || page === 'Challenges'
  return (
    <>
      <a className="skip" href="#workspace">
        Skip to workspace
      </a>
      <header>
        <div className="bar">
          <div className="brand">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <rect width="36" height="36" rx="9" fill="currentColor" />
              <path
                d="M5 14h7M5 22h7M24 18h7M12 9h4a9 9 0 0 1 0 18h-4Z"
                fill="none"
                stroke="white"
                strokeWidth="2.4"
              />
            </svg>
            BitLab
          </div>
          <nav aria-label="Modules">
            {modules.map(([name, path]) => (
              <button
                key={name}
                onClick={() => {
                  setPage(name)
                }}
                aria-current={page === name ? 'page' : undefined}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={path} />
                </svg>
                {name}
              </button>
            ))}
          </nav>
          <button
            className="guide-toggle"
            aria-expanded={help}
            aria-controls="quick-start"
            onClick={() => setHelp(!help)}
          >
            {help ? 'Close guide' : 'Quick start'}
          </button>
        </div>
        <div hidden={!help}>
          <QuickStart />
        </div>
      </header>
      <main id="workspace" tabIndex={-1} className={editing ? 'editor-main' : ''}>
        {warning && <p role="alert">{warning}</p>}
        {!ready && <p>Loading library…</p>}
        {ready && (
          <Builder
            catalog={catalog}
            saveLibrary={saveLibrary}
            libraryOpen={page === 'Component Library'}
            cpuOpen={page === 'CPU Workspace'}
            goToBuilder={() => setPage('Circuit Builder')}
            store={circuits}
            active={editing}
            challengesOpen={page === 'Challenges'}
          />
        )}
        {ready && page === 'Learn' && <Learn registry={catalog.registry} store={store} />}
      </main>
    </>
  )
}
