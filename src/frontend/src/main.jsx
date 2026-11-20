import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import DepartureBoard from './components/DepartureBoard.jsx'
import ClockView from './components/ClockView.jsx'
import './index.css'

// The departure board and the public clock view are standalone, unauthenticated pages
// (opened via window.open / direct URL) and intentionally bypass AppProvider/session
// handling — they only need their own public REST endpoint(s) and live socket.io broadcasts.
const isDepartureBoard = /^\/departures\//.test(window.location.pathname)
const isClockView = /^\/clock\/?$/.test(window.location.pathname)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isDepartureBoard ? <DepartureBoard /> : isClockView ? <ClockView /> : <App />}
  </React.StrictMode>
)
