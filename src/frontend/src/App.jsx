import React, { useEffect, Component } from 'react'
import { AppProvider, useApp } from './context/AppContext'
import Login from './components/Login'
import Dashboard from './components/Dashboard'
import AdminPanel from './components/AdminPanel'
import Rosters from './components/Rosters'
import DriverView from './components/DriverView'

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { console.error('App crash:', error, info) }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-gray-950 flex items-center justify-center p-8">
          <div className="max-w-lg text-center">
            <p className="text-red-400 font-semibold mb-2">Chyba aplikace / Application error</p>
            <pre className="text-xs text-gray-400 bg-gray-900 rounded p-4 text-left overflow-auto max-h-64 mb-4">{String(this.state.error)}</pre>
            <button
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded text-sm"
              onClick={() => { localStorage.removeItem('mb_dd_session'); window.location.reload() }}
            >Odhlásit / Logout &amp; reload</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function AppRouter() {
  const { session, layout, theme } = useApp()

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme || 'dark')
  }, [theme])

  useEffect(() => {
    if (!session) {
      document.title = 'DD-MB'
    } else if (session.role === 'admin') {
      document.title = 'Admin — DD-MB'
    } else {
      const name = session.stationName || session.stationId || ''
      document.title = name ? `${name} — DD-MB` : 'DD-MB'
    }
  }, [session])

  if (!session) return <Login />
  if (session.role === 'admin') return <AdminPanel />
  if (session.role === 'roster') return <Rosters />
  const stationCfg = layout?.stations?.[session.stationId]
  if (stationCfg?.hiddenSimplified) return <DriverView />
  return <Dashboard />
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <ErrorBoundary>
          <AppRouter />
        </ErrorBoundary>
      </AppProvider>
    </ErrorBoundary>
  )
}
