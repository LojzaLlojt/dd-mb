import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import DepartureBoard from './components/DepartureBoard.jsx'
import './index.css'

// The departure board is a standalone, unauthenticated page (opened via window.open from the
// burger menu) and intentionally bypasses AppProvider/session handling — it only needs the
// public /api/departures/:stationId endpoint and live socket.io broadcasts.
const isDepartureBoard = /^\/departures\//.test(window.location.pathname)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isDepartureBoard ? <DepartureBoard /> : <App />}
  </React.StrictMode>
)
