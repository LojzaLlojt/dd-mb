import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { useApp } from '../context/AppContext'
import { t } from '../i18n'
import { resolveNeighborId } from '../utils'
import { getActiveTrainKeys, getTrainActivityFlags, sortTrainsForDashboard, hasDepartedAndArrivedNext, isTrainDoneForStation } from '../utils/trainSort'
import {
  Menu, X, Plus, Minus, Check, ChevronLeft, ChevronRight, ChevronUp, ChevronDown,
  Info, Trash2, Bell, Undo2, LogOut, Globe, Train, MessageSquare, Send, BarChart2, ListCollapse,
  Moon, Sun, Users, ArrowUpToLine, RotateCcw, Table2, Clock, SeparatorHorizontal, Wand2
} from 'lucide-react'
import TrainLog from './TrainLog'
import ExtraTrainModal from './ExtraTrainModal'

// ─── Sound helper ─────────────────────────────────────────────────────────────
// ─── Audio helpers ────────────────────────────────────────────────────────────
// Shared AudioContext — reused across calls to avoid "too many contexts" limits.
// We resume it on every playAlert call in case the browser suspended it (e.g. after
// the tab was backgrounded, on mobile, or after a network reconnect).
let _sharedAudioCtx = null
function getAudioContext() {
  if (!_sharedAudioCtx || _sharedAudioCtx.state === 'closed') {
    _sharedAudioCtx = new (window.AudioContext || window.webkitAudioContext)()
  }
  return _sharedAudioCtx
}

// Unlock / resume audio on user interaction. Called repeatedly on every pointerdown
// so that re-suspension (background tab, mobile, reconnect) is automatically healed.
function unlockAudio() {
  try {
    const ctx = getAudioContext()
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    // Also warm up the HTML Audio path by silently playing a 0-vol clip once
    if (!unlockAudio._warmed) {
      unlockAudio._warmed = true
      const audio = new Audio('/sounds/Default Alert1.mp3')
      audio.volume = 0
      audio.play().then(() => audio.pause()).catch(() => {})
    }
  } catch {}
}

function playAlert(soundFile, defaultSound) {
  try {
    const src = soundFile ? `/sounds/${soundFile}` : `/sounds/${defaultSound || 'Default Alert1.mp3'}`
    // Resume context in case it was suspended (background tab / autoplay policy)
    try {
      const ctx = getAudioContext()
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    } catch {}
    const audio = new Audio(src)
    const playPromise = audio.play()
    if (playPromise) {
      playPromise.catch(err => {
        // Autoplay blocked — try to resume and retry once
        console.warn('[DD-MB] Alert sound blocked:', err?.message)
        try {
          getAudioContext().resume().then(() => {
            const retry = new Audio(src)
            retry.play().catch(() => {})
          }).catch(() => {})
        } catch {}
      })
    }
  } catch (err) {
    console.warn('[DD-MB] playAlert error:', err?.message)
  }
}

function playBeeps(count = 3, interval = 350) {
  try {
    const ctx = getAudioContext()
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => playBeeps(count, interval)).catch(() => {})
      return
    }
    let i = 0
    function beep() {
      if (i >= count) { return } // don't close the shared context
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.type = 'sine'
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.4, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.18)
      i++
      setTimeout(beep, interval)
    }
    beep()
  } catch {}
}

// ─── Freight info helpers ─────────────────────────────────────────────────────
function hasCargoAction(freightIds) {
  if (!freightIds) return false
  return freightIds.includes('->')
}

function parseFreightItems(freightStr) {
  if (!freightStr) return []
  return freightStr.split(',').map(raw => {
    const item = raw.trim()
    if (!item) return null
    let action = 'transit'
    let id = item
    if (item.startsWith('->')) {
      action = 'unload'
      id = item.slice(2).trim()
    } else if (item.endsWith('->')) {
      action = 'load'
      id = item.slice(0, -2).trim()
    }
    // Strip surrounding dashes (e.g. -ID- → ID)
    id = id.replace(/^-+/, '').replace(/-+$/, '').trim()
    return id ? { id, action } : null
  }).filter(Boolean)
}

// ─── Time display helpers ─────────────────────────────────────────────────────
function fmtTime(t) {
  if (!t) return '—'
  const str = String(t).trim()
  // Handle both "H.MM" / "H,MM" (dot/comma) and "H:MM" / "H:MM:SS" (colon) formats
  const sep = str.includes(':') ? ':' : (str.includes('.') ? '.' : ',')
  const parts = str.split(sep)
  const h = (parts[0] || '0').padStart(2, '0')
  const m = (parts[1] || '00').padStart(2, '0')
  // parts[2] would be seconds — intentionally ignored
  return `${h}:${m}`
}

// ─── Route Block panel ────────────────────────────────────────────────────────
const STATUS_COLOR = {
  offered:  'text-yellow-200',
  accepted: 'text-yellow-200',
  departed: 'text-red-300',
  arrived:  'text-red-200',
}

function RouteBlock({ side, neighbor, neighborId, blockState, stationId, stations, emit, lang: l, hasUnreadFrom, onMessageClick, blockSize, onScrollToTrain }) {
  const queue = Array.isArray(blockState) ? blockState : (blockState ? [blockState] : [])
  const free = queue.length === 0
  const hasOffered = !free && queue.every(e => e.status === 'offered')
  const canAlert = !free && neighborId
  const baseClass = free
    ? 'route-block-free border-green-700 bg-green-950/50 text-green-400'
    : hasOffered
      ? 'route-block-offered border-yellow-600 bg-yellow-950/60 text-yellow-300 animate-pulse'
      : 'route-block-occupied border-red-700 bg-red-950/50 text-red-300'

  // Scale font proportionally: base size 28px → 12px font (0.43 ratio)
  const fontSize = Math.max(8, Math.round(blockSize * 0.43))
  const iconSize = Math.max(8, Math.round(blockSize * 0.43))

  function sendAlert() {
    emit('station:alert', { stationId, targetStationId: neighborId })
  }

  return (
    <div
      style={{ fontSize: `${fontSize}px`, height: `${blockSize}px`, lineHeight: `${blockSize}px` }}
      className={`flex items-center gap-1 px-2 rounded border font-mono ${baseClass}`}
    >
      <span className="font-semibold">{neighbor}</span>
      {free
        ? <><span className="opacity-50">|</span><span>{t(l, 'route_free')}</span></>
        : queue.map((e, i) => {
            // Arrow direction: incoming = train coming toward this station, outgoing = leaving
            // Left block incoming → →, outgoing → ←
            // Right block incoming → ←, outgoing → →
            const isOutgoing = e.fromStationId === stationId
            const dirArrow = side === 'left'
              ? (isOutgoing ? '←' : '→')
              : (isOutgoing ? '→' : '←')
            const isInProgress = e.status === 'offered' || e.status === 'accepted' || e.status === 'departed'
            return (
              <span key={i} className={`ml-1 flex items-center gap-0.5 ${STATUS_COLOR[e.status] || 'text-red-200'}`}>
                <span className="font-black">{dirArrow}</span>
                {isInProgress && onScrollToTrain
                  ? <span
                      className="cursor-pointer underline-offset-2 hover:underline"
                      title={t(l, 'block_scroll_to_train')}
                      onClick={() => onScrollToTrain(e.trainId)}
                    >{e.trainId}</span>
                  : e.trainId
                }
              </span>
            )
          })
      }
      {neighborId && (
        <button
          onClick={() => onMessageClick && onMessageClick(neighborId)}
          title={t(l, 'msg_direct')}
          style={{ width: iconSize, height: iconSize }}
          className={`ml-1 flex-shrink-0 flex items-center justify-center rounded hover:bg-white/10 transition-opacity ${hasUnreadFrom ? 'opacity-100 animate-pulse text-blue-300' : 'opacity-30 hover:opacity-70'}`}
        >
          <MessageSquare style={{ width: iconSize, height: iconSize }} />
        </button>
      )}
      {canAlert && (
        <button
          onClick={sendAlert}
          title={t(l, 'block_alert_btn')}
          style={{ width: iconSize, height: iconSize }}
          className="ml-1 flex-shrink-0 flex items-center justify-center rounded hover:bg-white/10 opacity-70 hover:opacity-100 transition-opacity"
        >
          <Bell style={{ width: iconSize, height: iconSize }} />
        </button>
      )}
    </div>
  )
}

// ─── Confirm modal ────────────────────────────────────────────────────────────
function ConfirmModal({ message, onConfirm, onCancel, lang: l, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
        <p className="text-gray-100 text-sm">{message}</p>
        {children}
        <div className="flex gap-3">
          <button onClick={onCancel} className="flex-1 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm font-medium">{t(l, 'cancel_btn')}</button>
          <button onClick={onConfirm} className="flex-1 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">{t(l, 'confirm_btn')}</button>
        </div>
      </div>
    </div>
  )
}

// ─── Train removal auth modal ─────────────────────────────────────────────────
function RemovalAuthModal({ trainId, onConfirm, onCancel, error, children, lang: l }) {
  const [pw, setPw] = React.useState('')
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
        <p className="text-gray-100 text-sm font-semibold">{t(l, 'action_remove_auth_title')}</p>
        <p className="text-gray-400 text-xs">{trainId}</p>
        <div>
          <label className="block text-xs text-gray-500 mb-1">{t(l, 'action_remove_auth_label')}</label>
          <input
            type="password"
            autoFocus
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
            value={pw}
            onChange={e => setPw(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && onConfirm(pw)}
          />
          {error && <p className="text-red-400 text-xs mt-1">{t(l, 'action_remove_auth_error')}</p>}
        </div>
        {children}
        <div className="flex gap-3">
          <button onClick={onCancel} className="flex-1 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm font-medium">{t(l, 'cancel_btn')}</button>
          <button onClick={() => onConfirm(pw)} className="flex-1 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-white text-sm font-semibold">{t(l, 'confirm_btn')}</button>
        </div>
      </div>
    </div>
  )
}

// ─── Info modal ───────────────────────────────────────────────────────────────
function InfoModal({ train, ts, infoBoxes, stations, onClose, lang: l }) {
  const freightStr = train.freightIds || ''
  const items = parseFreightItems(freightStr)
  const notes = train.notes || ''
  const rejection = ts?.rejectionReason
  const rejectedById = ts?.rejectedBy
  const rejectedByName = rejectedById
    ? (stations?.[rejectedById]?.name || rejectedById)
    : null

  useEffect(() => {
    const handleKeyDown = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-gray-100">{train.trainId}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-200"><X className="w-5 h-5" /></button>
        </div>
        {rejection && (
          <div className="bg-red-900/40 border border-red-700 rounded-lg p-3 space-y-1">
            <div className="text-red-400 text-xs font-bold uppercase tracking-wide">{t(l, 'rejection_title')}</div>
            {rejectedByName && <div className="text-red-300 text-xs">{t(l, 'rejection_by')}: <span className="font-semibold">{rejectedByName}</span></div>}
            <div className="text-red-200 text-sm">{rejection}</div>
          </div>
        )}
        <div className="space-y-2">
          {items.map(({ id, action }) => (
            <div key={id} className="bg-gray-800 rounded-lg p-3">
              <div className="text-xs text-gray-300 font-bold mb-1">{id}</div>
              {infoBoxes?.[id]
                ? <div className="text-gray-200 text-sm">{infoBoxes[id]}</div>
                : <div className="text-gray-500 text-xs italic">{t(l, 'none')}</div>
              }
              {action === 'unload' && <div className="text-amber-400 text-xs mt-1 font-semibold">↓ {t(l, 'freight_detach')}</div>}
              {action === 'load' && <div className="text-blue-300 text-xs mt-1 font-semibold">↑ {t(l, 'freight_attach')}</div>}
            </div>
          ))}
          {items.length === 0 && !rejection && !notes && <p className="text-gray-500 text-sm">—</p>}
        </div>
        {notes && (
          <div className="bg-gray-800 rounded-lg p-3">
            <div className="text-xs text-gray-500 mb-1">{t(l, 'info_notes')}</div>
            <div className="text-gray-200 text-sm whitespace-pre-wrap">{notes}</div>
          </div>
        )}
        <button onClick={onClose} className="w-full py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm">{t(l, 'close')}</button>
      </div>
    </div>
  )
}

// ─── Reject modal ─────────────────────────────────────────────────────────────
function RejectModal({ onReject, onCancel, train, ts, stations, lang: l }) {
  const fromStationId = ts?.stationId
  const fromStationName = (fromStationId && stations?.[fromStationId]?.name) || fromStationId || '?'
  const reasons = [
    { key: 'reject_full', label: t(l, 'reject_full') },
    { key: 'reject_priority', label: t(l, 'reject_priority') },
    { key: 'reject_defect', label: t(l, 'reject_defect') },
    { key: 'reject_other', label: t(l, 'reject_other') },
  ]
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
        <h3 className="font-semibold text-gray-300">
          {t(l, 'reject_reason_label')}{' '}
          <span className="text-white font-bold">{train?.trainId}</span>
          {' '}{t(l, 'rejection_from_station')}{' '}
          <span className="text-white font-bold">{fromStationName}</span>
        </h3>
        <div className="space-y-2">
          {reasons.map(r => (
            <button
              key={r.key}
              onClick={() => onReject(r.label)}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm border border-gray-700 bg-gray-800 text-gray-300 hover:border-gray-400 hover:bg-gray-700 hover:text-white transition-colors"
            >
              {r.label}
            </button>
          ))}
        </div>
        <button onClick={onCancel} className="w-full py-2 rounded-lg bg-gray-800 text-gray-300 text-sm">{t(l, 'cancel_btn')}</button>
      </div>
    </div>
  )
}

// ─── Messaging Modal ──────────────────────────────────────────────────────────
function MessagingModal({ stationId, stationName, messages, allStations, onSend, onClose, preselect, lang: l }) {
  const [recipient, setRecipient] = useState(preselect || '')
  const [text, setText] = useState('')
  const messagesEndRef = useRef(null)

  // Sync recipient if preselect changes (e.g. modal reopened with new unread sender)
  useEffect(() => {
    if (preselect !== undefined) setRecipient(preselect || '')
  }, [preselect])

  // Messages relevant to this station: direct + broadcasts
  const myMessages = messages.filter(m =>
    m.fromStation === stationId ||
    m.toStation === stationId ||
    m.broadcast
  )
  // Filter by selected recipient
  const visible = recipient === '__all__'
    ? messages.filter(m => m.broadcast)
    : recipient
      ? myMessages.filter(m =>
          (m.fromStation === stationId && m.toStation === recipient) ||
          (m.fromStation === recipient && m.toStation === stationId)
        )
      : myMessages

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [visible.length])

  function handleSend() {
    if (!recipient || !text.trim()) return
    onSend({ toStation: recipient, text: text.trim() })
    setText('')
  }

  function handleKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  const others = Object.entries(allStations || {})
    .filter(([id]) => id !== stationId)
    .map(([id, s]) => ({ id, name: s.name }))

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-lg flex flex-col" style={{ maxHeight: '80vh' }}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
          <span className="font-semibold text-gray-100">{t(l, 'msg_title')}</span>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-200"><X className="w-5 h-5" /></button>
        </div>
        {/* Recipient selector */}
        <div className="px-4 py-2 border-b border-gray-800 flex items-center gap-2">
          <span className="text-xs text-gray-500 flex-shrink-0">{t(l, 'msg_to')}:</span>
          <select
            value={recipient}
            onChange={e => setRecipient(e.target.value)}
            className="flex-1 bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-gray-400"
          >
            <option value="">{t(l, 'msg_select_recipient')}</option>
            <option value="__all__">📢 {t(l, 'msg_all_stations')}</option>
            {others.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2 min-h-0">
          {!recipient
            ? <p className="text-gray-600 text-sm text-center py-4">{t(l, 'msg_select_recipient')}</p>
            : visible.length === 0
              ? <p className="text-gray-600 text-sm text-center py-4">{t(l, 'msg_no_messages')}</p>
              : visible.map(m => {
                  const isMine = m.fromStation === stationId
                  return (
                    <div key={m.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                      {m.broadcast && !isMine && (
                        <span className="text-xs font-semibold text-amber-500 px-1 mb-0.5">📢 {m.fromName}</span>
                      )}
                      <div className={`max-w-xs px-3 py-2 rounded-xl text-sm ${isMine ? m.broadcast ? 'bg-amber-700 text-white' : 'bg-blue-700 text-white' : 'bg-gray-700 text-gray-100'}`}>
                        {m.text}
                      </div>
                      <span className="text-xs text-gray-600 mt-0.5 px-1">
                        {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  )
                })
          }
          <div ref={messagesEndRef} />
        </div>
        {/* Compose */}
        <div className="px-4 py-3 border-t border-gray-800 flex gap-2">
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={handleKey}
            placeholder={t(l, 'msg_placeholder')}
            rows={2}
            disabled={!recipient}
            className="flex-1 bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-gray-400 resize-none disabled:opacity-40"
          />
          <button
            onClick={handleSend}
            disabled={!recipient || !text.trim()}
            className="px-3 py-1.5 bg-blue-700 hover:bg-blue-600 disabled:bg-gray-800 disabled:text-gray-600 text-white rounded-lg self-end"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Train Row ────────────────────────────────────────────────────────────────
function TrainRow({ train, ts, stationId, stations, infoBoxes, emit, lang: l, onIncomingOffer, collapsed, onToggleCollapse, onHighlight, highlightedTrainId, shortcutMap, stationRouteBlocks, assignmentMap, showAssignments, defaultAlertSound, activeOnTop, isFirstActive, isLastActive, onMoveUp, onMoveDown, departedDelimiter, isLastDelimiterTrain, autoTrainAssignment }) {
  const { socket } = useApp()
  const trainKey = train.id
  const isExtra = !!train.isExtra || !!ts?.isExtra
  const {
    isDone,
    isActive,
    isOfferedToMe,
    isAcceptedInbound,
    isPassThroughForwardOffer,
    hasBlockInbound,
    isTrainActive,
  } = getTrainActivityFlags(train, ts, stationId)
  const trackOptions = (stations?.[stationId]?.tracks || '').split(';').map(s => s.trim()).filter(Boolean)
  const isDeparted = ts?.status === 'departed' && ts?.stationId === stationId
  const isOfferedFromMe = ts?.status === 'offered' && ts?.stationId === stationId
  const canAddTrain = !ts?.active && !isDone
  const showMoveControls = activeOnTop && isTrainActive && !isDone

  function stationName(abbrevOrId) {
    if (!abbrevOrId) return null
    // Try direct ID lookup first, then resolve shortcode (with manual shortcutMap)
    const id = stations?.[abbrevOrId] ? abbrevOrId : resolveNeighborId(abbrevOrId, stations, shortcutMap)
    return stations?.[id]?.name || abbrevOrId
  }

  const [showConfirm, setShowConfirm] = useState(null) // 'add' | 'remove' | 'retract'
  const [removePermanent, setRemovePermanent] = useState(false)
  const [showRemoveAuth, setShowRemoveAuth] = useState(false)
  const [removeAuthError, setRemoveAuthError] = useState(false)
  const [showReject, setShowReject] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const [showExtraOffer, setShowExtraOffer] = useState(false)
  const [showSlotPicker, setShowSlotPicker] = useState(false) // multi-block slot picker
  const [track, setTrack] = useState(ts?.track || train.platform || '')
  // Track pre-selected by THIS station while the train is still en route (accepted, not yet
  // arrived) — kept separate from `track`/ts.track so it never overwrites the departing
  // station's own current-track display; applied to ts.track automatically on arrival.
  const [arrivalTrack, setArrivalTrack] = useState(ts?.nextTrack || train.platform || '')

  useEffect(() => {
    if (ts?.track !== undefined) setTrack(ts.track)
  }, [ts?.track])

  useEffect(() => {
    setArrivalTrack(ts?.nextTrack || train.platform || '')
  }, [ts?.nextTrack])

  useEffect(() => {
    const sock = socket.current
    if (!sock) return
    const errorHandler = ({ trainKey: errKey }) => {
      if (errKey === trainKey) setRemoveAuthError(true)
    }
    const deletedHandler = ({ trainKey: delKey }) => {
      if (delKey === trainKey) { setShowRemoveAuth(false); setRemovePermanent(false) }
    }
    const updatedHandler = ({ trainId }) => {
      if (trainId === trainKey) { setShowRemoveAuth(false); setRemovePermanent(false) }
    }
    sock.on('train:removeError', errorHandler)
    sock.on('train:deleted', deletedHandler)
    sock.on('train:updated', updatedHandler)
    return () => {
      sock.off('train:removeError', errorHandler)
      sock.off('train:deleted', deletedHandler)
      sock.off('train:updated', updatedHandler)
    }
  }, [socket, trainKey])

  // Row style
  const isDelimiterRow = departedDelimiter && activeOnTop && !!isLastDelimiterTrain
  let rowClass = 'border-b border-gray-800 transition-colors'
  if (isDelimiterRow) rowClass += ' row-delimiter'
  if (isDone) rowClass += ' row-done'
  else if (!isTrainActive && canAddTrain) rowClass += ' row-upcoming'
  else if (isOfferedToMe) rowClass += ' row-offered-in'
  else if (isAcceptedInbound || isPassThroughForwardOffer || hasBlockInbound) rowClass += ' row-accepted-inbound'
  else if (isActive && ts?.status === 'arrived') rowClass += ' row-in-station'
  else if (isActive) rowClass += ' row-active'

  // Collapsed row: show minimal summary
  // isPassThroughForwardOffer is already computed above (before rowClass).
  // This button goes in the OFFER column (not col 2) and uses "Cancel offer" text.
  const canCancelAcceptReceiver = !!train.prevStation && (
    (ts?.stationId !== stationId && ts?.status === 'accepted' && ts?.acceptedBy === stationId) ||
    (ts?.status === 'accepted' && ts?.offeredFrom === stationId)
  )

  if (collapsed) {
    const hasInfoCollapsed = hasCargoAction(train.freightIds) || !!train.notes
    return (
      <>
        <tr id={`train-row-${trainKey}`} className={`${rowClass} ${!isDone ? 'cursor-pointer hover:bg-gray-800/40' : ''}`} onClick={!isDone ? onToggleCollapse : undefined}>
          <td className="px-1 py-0.5 w-8">
            {showMoveControls && (
              <div className="flex flex-col items-center gap-0">
                <button
                  onClick={e => { e.stopPropagation(); onMoveUp?.() }}
                  disabled={isFirstActive}
                  className="w-7 h-5 flex items-center justify-center rounded text-blue-400 hover:text-blue-200 hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronUp className="w-4 h-4" strokeWidth={2.5} />
                </button>
                <button
                  onClick={e => { e.stopPropagation(); onMoveDown?.() }}
                  disabled={isLastActive}
                  className="w-7 h-5 flex items-center justify-center rounded text-blue-400 hover:text-blue-200 hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronDown className="w-4 h-4" strokeWidth={2.5} />
                </button>
              </div>
            )}
          </td>
          <td className="px-1 py-0.5 w-8">
            {canCancelAcceptReceiver && (
              <button
                onClick={e => { e.stopPropagation(); setShowConfirm('cancelAccept') }}
                title={t(l, 'action_cancel_accept')}
                className="btn-touch bg-red-900/60 hover:bg-red-800 text-red-400 w-8 h-7"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            )}
          </td>
          <td className="px-2 py-0.5 font-mono text-gray-600">{stationName(train.prevStation) || '—'}</td>
          <td className="px-2 py-0.5">
            <span className="font-bold text-gray-600">{train.trainId}</span>
            {showAssignments && (
              <span className="ml-1 text-xs text-gray-600 font-normal">
                ({assignmentMap?.[train.trainId] || t(l, 'roster_unassigned')})
              </span>
            )}
          </td>
          {/* col 5: track — w-16 matches header */}
          <td className="px-1 py-0.5 w-16 text-gray-700 text-center">{train.platform || '—'}</td>
          <td className="px-1 py-0.5 w-14 text-gray-700 text-center">{fmtTime(train.arrTime)}</td>
          <td className="px-1 py-0.5 w-14 text-gray-700 text-center">{fmtTime(train.depTime)}</td>
          <td className="px-2 py-0.5 text-gray-700">{stationName(ts?.stationId || train.prevStation) || '—'}</td>
          <td className="px-2 py-0.5 text-gray-700">{stationName(train.nextStation) || '—'}</td>
          {/* col 10: offer slot — show cancel-forward-offer button when pass-through forwarded */}
          <td className="px-1 py-0.5 w-10">
            {isPassThroughForwardOffer && (
              <button
                onClick={e => { e.stopPropagation(); setShowConfirm('cancelOffer') }}
                title={t(l, 'action_cancel_offer')}
                className="btn-touch bg-red-900/60 hover:bg-red-800 text-red-400 w-8 h-7"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            )}
          </td>
          {/* col 11: info — aligned with info button column */}
          <td className="px-1 py-0.5 w-8 text-center">
            {hasInfoCollapsed && (
              <button
                onClick={e => { e.stopPropagation(); setShowInfo(true) }}
                className="text-xs text-gray-500 hover:text-blue-400 underline underline-offset-2 transition-colors"
                title={t(l, 'col_info')}
              >
                info
              </button>
            )}
          </td>
          {/* col 12: retract slot */}
          <td className="w-8" />
          {/* col 13: remove slot */}
          <td className="w-8" />
          {/* col 14: collapse toggle — ▶ expand indicator for non-done */}
          <td className="px-1 py-0.5 w-8 text-center text-gray-700">
            {!isDone && <ChevronLeft className="w-3.5 h-3.5 -rotate-90 mx-auto opacity-40" />}
          </td>
        </tr>
        {showInfo && <InfoModal train={train} ts={ts} infoBoxes={infoBoxes} stations={stations} onClose={() => setShowInfo(false)} lang={l} />}
        {showConfirm === 'cancelAccept' && (
          <ConfirmModal
            message={t(l, 'action_cancel_accept_confirm')}
            onConfirm={() => { emit('train:cancelAccept', { stationId, trainKey }); setShowConfirm(null) }}
            onCancel={() => setShowConfirm(null)}
            lang={l}
          />
        )}
        {showConfirm === 'cancelOffer' && (
          <ConfirmModal
            message={t(l, 'action_cancel_offer_confirm')}
            onConfirm={() => { emit('train:cancelAccept', { stationId, trainKey }); setShowConfirm(null) }}
            onCancel={() => setShowConfirm(null)}
            lang={l}
          />
        )}
      </>
    )
  }

  function doAdd() {
    const isOrigin = !train.prevStation
    if (isOrigin) {
      emit('train:add', { stationId, trainKey })
    } else {
      setShowConfirm('add')
    }
  }

  const btnBase = 'btn-touch'

  function doOffer() {
    if (isExtra) { setShowExtraOffer(true); return }
    // Check if there are multiple blocks to this neighbor
    const nextId = resolveNeighborId(train.nextStation, stations, shortcutMap)
    const slotCount = (stations?.[stationId]?.blockSlots || {})[nextId] || 1
    if (slotCount > 1) {
      setShowSlotPicker(true)
    } else {
      emit('train:offer', { stationId, trainKey, blockSlot: 0 })
    }
  }
  function doAccept() { emit('train:accept', { stationId, trainKey }) }
  function doReject(reason) { emit('train:reject', { stationId, trainKey, reason }); setShowReject(false) }
  function doArrival() {
    const ok = canArrival
    if (ok) emit('train:arrivalConfirmed', { stationId, trainKey })
  }
  function doDeparture() {
    if (canDeparture) emit('train:departureConfirmed', { stationId, trainKey, autoAssign: autoTrainAssignment })
  }
  function doPassThrough() {
    emit('train:arrivalConfirmed', { stationId, trainKey })
    emit('train:departureConfirmed', { stationId, trainKey, autoAssign: autoTrainAssignment })
  }
  function doRetract() { setShowConfirm('retract') }
  function doCancelAccept() { setShowConfirm('cancelAccept') }
  function doWithdrawOffer() { emit('train:cancelAccept', { stationId, trainKey }) }
  function doRemove() {
    const atTerminus = !train.nextStation && !isExtra
    if (isExtra || atTerminus) {
      setShowConfirm('remove')  // normal confirm, no credentials needed
    } else {
      setRemoveAuthError(false)
      setShowRemoveAuth(true)   // mid-route: credentials required
    }
  }
  function doTrackChange(v) {
    setTrack(v)
    emit('train:updateTrack', { stationId, trainKey, track: v })
  }
  function doArrivalTrackChange(v) {
    setArrivalTrack(v)
    emit('train:updateArrivalTrack', { stationId, trainKey, track: v })
  }

  const isTerminus = !train.nextStation && !isExtra
  // The direct next physical station from where the train currently is.
  // blockNeighborId is the most reliable source — it's set at offer time and preserved
  // through all pass-through chain extensions. Fall back to offeredFrom/acceptedBy for
  // trains without blockNeighborId (e.g., hidden station origins).
  const directNextHop = ts?.blockNeighborId
    || (ts?.offeredFrom && ts?.offeredFrom !== ts?.stationId ? ts?.offeredFrom : ts?.acceptedBy)
  // Only the direct next hop can confirm arrival, regardless of whether that station has since forwarded.
  // 'offered' is allowed only when this station already re-offered forward (isPassThroughForwardOffer):
  // i.e. B accepted from A, forwarded to C, and A has departed — B can still confirm arrival even
  // though the status is back to 'offered' (for C).
  const canArrival = ts?.stationId !== stationId && directNextHop === stationId && (
    ts?.status === 'departed' || ts?.status === 'accepted' ||
    (ts?.status === 'offered' && isPassThroughForwardOffer)
  )
  // Pass-through: this station IS the physical next hop AND it has an accepted forward block.
  // Use stationRouteBlocks to check if any downstream station has accepted from here — this
  // correctly handles multi-hop chains where offeredFrom no longer points to this station.
  // Exclude the inbound block (all slots from ts.stationId: key === stationId OR key starts with stationId|).
  const fwdBlockAccepted = Object.entries(stationRouteBlocks || {}).some(([key, entries]) =>
    key !== ts?.stationId && !key.startsWith(`${ts?.stationId}|`) &&
    Array.isArray(entries) && entries.some(e => e.trainId === ts?.trainId && e.status === 'accepted')
  )
  const isPassThroughReady = canArrival && ts?.blockNeighborId === stationId && fwdBlockAccepted
  // Resolve next neighbor once — used by both outboundBlockDeparted and outboundBlockFree below.
  const nextNeighborId = resolveNeighborId(train.nextStation, stations, shortcutMap)
  // Guard: if the outbound block already shows 'departed' for this train, the departure was already
  // processed (corrupted/race state). Hide the departure button to avoid confusing double-departure.
  // Check ALL slots toward nextNeighborId (slot 0 = key, slot N = key|N).
  const outboundBlockDeparted = !!(nextNeighborId && Object.entries(stationRouteBlocks || {}).some(
    ([key, entries]) =>
      (key === nextNeighborId || key.startsWith(`${nextNeighborId}|`)) &&
      Array.isArray(entries) && entries.some(e => e.trainId === ts?.trainId && e.status === 'departed')
  ))
  const canDeparture = !outboundBlockDeparted && ts?.stationId === stationId && (
    (isTerminus && ts?.status === 'arrived' && !ts?.offeredTo) ||
    (!isTerminus && (
      // Normal: adjacent station accepted and hasn't forwarded yet
      (!ts?.offeredTo && ts?.status === 'accepted') ||
      (!ts?.offeredTo && ts?.status === 'offered' && !!ts?.acceptedBy && ts?.acceptedBy !== stationId) ||
      // Pass-through: B accepted and re-offered to C — offeredFrom is B (not A), A can still depart
      (ts?.status === 'offered' && !!ts?.offeredFrom && ts?.offeredFrom !== stationId)
    ))
  )
  // Normal offer (arrived here) or pass-through (this station accepted the incoming offer)
  // Extra trains can be offered to any station (no fixed route)
  // Also: downstream pass-through intermediate — this station is further down the chain than
  // the current acceptedBy, but still has an inbound accepted block and the fwd2 slot is free.
  // Guard: outbound block toward the train's next station must not already be accepted/offered
  // (prevents VP from offering again after it already forwarded to Cejc).
  // Check ALL slots toward nextNeighborId so a multi-slot offer on track 2 also blocks a re-offer on track 1.
  const outboundBlockFree = !nextNeighborId || !Object.entries(stationRouteBlocks || {}).some(
    ([key, entries]) =>
      (key === nextNeighborId || key.startsWith(`${nextNeighborId}|`)) &&
      Array.isArray(entries) && entries.some(e => e.trainId === ts?.trainId && (e.status === 'accepted' || e.status === 'offered'))
  )
  const isDownstreamIntermediate = ts?.stationId !== stationId &&
    ts?.acceptedBy !== stationId &&   // not the direct next hop — that's handled by the acceptedBy case
    !ts?.fwd2BlockKey &&
    outboundBlockFree &&              // outbound block toward next station must be free
    (ts?.status === 'accepted' || ts?.status === 'departed') &&
    Object.entries(stationRouteBlocks || {}).some(([key, entries]) =>
      (key === ts?.stationId || key.startsWith(`${ts?.stationId}|`)) &&
      Array.isArray(entries) && entries.some(e => e.trainId === ts?.trainId && e.status === 'accepted')
    )
  const canOffer = (!!train.nextStation || isExtra) && (
    (ts?.active && ts?.status === 'arrived' && ts?.stationId === stationId) ||
    // acceptedBy: only if this station hasn't already forwarded (no outbound accepted/offered block)
    ((ts?.status === 'accepted' && ts?.acceptedBy === stationId) && !fwdBlockAccepted) ||
    ((ts?.status === 'departed' && ts?.acceptedBy === stationId) && !fwdBlockAccepted) ||
    isDownstreamIntermediate
  )
  const canRetract = isDeparted
  // Cancel acceptance — split by perspective:
  // Origin station (they offered, next accepted) → button goes in offer column
  const canCancelAcceptOrigin = (
    ts?.stationId === stationId && ts?.status === 'accepted'
  )
  // canCancelAcceptReceiver is computed early (before collapsed check) so both collapsed and full rows can use it
  const canCancelAccept = canCancelAcceptOrigin || canCancelAcceptReceiver
  const hasRejection = isActive && !!ts?.rejectionReason
  const hasInfo = hasCargoAction(train.freightIds) || hasRejection || !!train.notes

  return (
    <>
      <tr id={`train-row-${trainKey}`} className={rowClass}>
        {/* Add / Accept buttons */}
        <td className="px-1 py-1 w-8">
          <div className="flex flex-col items-center gap-0.5">
            {showMoveControls && (
              <button
                onClick={e => { e.stopPropagation(); onMoveUp?.() }}
                disabled={isFirstActive}
                className="w-7 h-5 flex items-center justify-center rounded text-blue-400 hover:text-blue-200 hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronUp className="w-4 h-4" strokeWidth={2.5} />
              </button>
            )}
            {canAddTrain && (
              <button onClick={doAdd} title={t(l, 'action_add')} className={`${btnBase} bg-gray-700 hover:bg-gray-600 text-gray-200 w-8 h-8`}>
                <Plus className="w-4 h-4" />
              </button>
            )}
            {isOfferedToMe && (
              <button onClick={doAccept} title={t(l, 'action_accept')} className={`${btnBase} bg-green-700 hover:bg-green-600 text-white w-8 h-8 animate-pulse`}>
                <Check className="w-4 h-4" />
              </button>
            )}
            {showMoveControls && (
              <button
                onClick={e => { e.stopPropagation(); onMoveDown?.() }}
                disabled={isLastActive}
                className="w-7 h-5 flex items-center justify-center rounded text-blue-400 hover:text-blue-200 hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronDown className="w-4 h-4" strokeWidth={2.5} />
              </button>
            )}
          </div>
        </td>
        {/* Reject / Cancel-Accept button — always in column 2 */}
        <td className="px-1 py-1 w-8">
          {isOfferedToMe && (
            <button onClick={() => setShowReject(true)} title={t(l, 'action_reject')} className={`${btnBase} bg-red-800 hover:bg-red-700 text-white w-8 h-8`}>
              <Minus className="w-4 h-4" />
            </button>
          )}
          {canCancelAcceptReceiver && (
            <button onClick={doCancelAccept} title={t(l, 'action_cancel_accept')} className={`${btnBase} bg-red-900/60 hover:bg-red-800 text-red-400 w-8 h-8`}>
              <Minus className="w-3.5 h-3.5" />
            </button>
          )}
        </td>
        {/* From */}
        <td className={`px-2 py-1 whitespace-nowrap ${isOfferedToMe ? 'text-green-400 font-bold animate-pulse' : 'text-gray-400'}`}>{stationName(train.prevStation) || <span className="text-gray-700">—</span>}</td>
        {/* Train ID */}
        <td className="px-2 py-1">
          <span
            onClick={onHighlight ? () => onHighlight(train.trainId) : undefined}
            className={`font-bold cursor-pointer hover:underline ${
              highlightedTrainId === train.trainId
                ? 'text-green-400'
                : isActive || isOfferedToMe ? 'text-white' : 'text-gray-500'
            }`}
            title={t(l, 'timetable_highlight')}
          >
            {train.trainId}
          </span>
          {showAssignments && (
            <span className="ml-1 text-xs text-gray-500 font-normal">
              ({assignmentMap?.[train.trainId] || t(l, 'roster_unassigned')})
            </span>
          )}
        </td>
        {/* Track */}
        <td className="px-1 py-1 w-16">
          {(isActive && !isDone) ? (
            trackOptions.length > 0 ? (
              <select
                className="w-14 bg-gray-800 border border-gray-600 rounded px-1 py-0.5 text-gray-100 focus:outline-none focus:border-gray-400 text-center"
                value={track}
                onChange={e => doTrackChange(e.target.value)}
              >
                <option value="">—</option>
                {trackOptions.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            ) : (
              <input
                className="w-14 bg-gray-800 border border-gray-600 rounded px-1 py-0.5 text-gray-100 focus:outline-none focus:border-gray-400 text-center"
                value={track}
                onChange={e => doTrackChange(e.target.value)}
                maxLength={4}
              />
            )
          ) : (isAcceptedInbound || isPassThroughForwardOffer) ? (
            trackOptions.length > 0 ? (
              <select
                className="w-14 bg-gray-800 border border-gray-600 rounded px-1 py-0.5 text-gray-100 focus:outline-none focus:border-gray-400 text-center"
                value={arrivalTrack}
                title={t(l, 'arrival_track_preselect')}
                onChange={e => doArrivalTrackChange(e.target.value)}
              >
                <option value="">—</option>
                {trackOptions.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            ) : (
              <input
                className="w-14 bg-gray-800 border border-gray-600 rounded px-1 py-0.5 text-gray-100 focus:outline-none focus:border-gray-400 text-center"
                value={arrivalTrack}
                title={t(l, 'arrival_track_preselect')}
                onChange={e => doArrivalTrackChange(e.target.value)}
                maxLength={4}
              />
            )
          ) : (
            <span className="text-gray-500 px-1">{track || train.platform || '—'}</span>
          )}
        </td>
        {/* Arrival */}
        <td className="px-1 py-1 w-14">
          <button
            onClick={doArrival}
            disabled={!canArrival}
            title={t(l, 'action_confirm_arrival')}
            className={`font-mono px-1 py-1 rounded transition-colors ${canArrival ? 'text-emerald-400 font-bold hover:bg-emerald-900/40 cursor-pointer animate-pulse' : 'text-gray-600 cursor-default'}`}
          >
            {isExtra ? t(l, 'extra_arr_label') : fmtTime(train.arrTime)}
          </button>
        </td>
        {/* Departure */}
        <td className="px-1 py-1 w-14">
          <button
            onClick={isPassThroughReady ? doPassThrough : doDeparture}
            disabled={!canDeparture && !isPassThroughReady}
            title={isPassThroughReady ? t(l, 'action_pass_through') : isTerminus ? t(l, 'action_end_circulation') : t(l, 'action_confirm_departure')}
            className={`font-mono px-1 py-1 rounded transition-colors ${
              isPassThroughReady
                ? 'text-sky-400 font-bold hover:bg-sky-900/40 cursor-pointer animate-pulse'
                : canDeparture
                  ? 'text-amber-400 font-bold hover:bg-amber-900/40 cursor-pointer'
                  : isActive && ts?.status === 'arrived'
                    ? 'text-white font-bold'
                    : isOfferedFromMe
                      ? 'text-gray-500'
                      : 'text-gray-600 cursor-default'
            }`}
          >
            {isTerminus && canDeparture ? t(l, 'action_end_circulation') : isExtra ? t(l, 'extra_dep_label') : fmtTime(train.depTime)}
          </button>
        </td>
        {/* Last station */}
        <td className="px-2 py-1 whitespace-nowrap text-gray-600">{stationName(ts?.stationId) || '—'}</td>
        {/* To */}
        <td className={`px-2 py-1 whitespace-nowrap ${isActive && ts?.status === 'arrived' ? 'text-white font-bold' : 'text-gray-400'}`}>{stationName(train.nextStation) || <span className="text-gray-700">—</span>}</td>
        {/* Offer button */}
        <td className="px-1 py-1 w-10">
          {canOffer && (
            <button onClick={doOffer} title={t(l, 'action_offer')} className={`${btnBase} bg-gray-700 hover:bg-gray-600 text-gray-200 w-8 h-8`}>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
          {isOfferedFromMe && (
            <button onClick={doWithdrawOffer} title={t(l, 'action_cancel_offer')} className={`${btnBase} bg-red-900/60 hover:bg-red-800 text-red-400 w-8 h-8`}>
              <Minus className="w-3.5 h-3.5" />
            </button>
          )}
          {isPassThroughForwardOffer && (
            <button onClick={() => setShowConfirm('cancelOffer')} title={t(l, 'action_cancel_offer')} className={`${btnBase} bg-red-900/60 hover:bg-red-800 text-red-400 w-8 h-8`}>
              <Minus className="w-3.5 h-3.5" />
            </button>
          )}
          {canCancelAcceptOrigin && (
            <button onClick={doCancelAccept} title={t(l, 'action_cancel_accept')} className={`${btnBase} bg-red-900/60 hover:bg-red-800 text-red-400 w-8 h-8`}>
              <Minus className="w-3.5 h-3.5" />
            </button>
          )}
        </td>
        {/* Info button */}
        <td className="px-1 py-1 w-8">
          {hasInfo && (
            <button onClick={() => setShowInfo(true)} title={t(l, 'col_info')} className={`${btnBase} w-8 h-8 ${hasRejection ? 'bg-red-900/60 hover:bg-red-800 text-red-400 animate-pulse' : isActive ? 'bg-orange-900/60 hover:bg-orange-800 text-orange-400' : 'bg-gray-800 hover:bg-gray-700 text-gray-400'}`}>
              <Info className="w-3.5 h-3.5" />
            </button>
          )}
        </td>
        {/* Retract */}
        <td className="px-1 py-1 w-8">
          {canRetract && (
            <button onClick={doRetract} title={t(l, 'action_retract')} className={`${btnBase} bg-gray-800 hover:bg-gray-700 text-gray-400 w-8 h-8`}>
              <Undo2 className="w-3.5 h-3.5" />
            </button>
          )}
        </td>
        {/* Remove */}
        <td className="px-1 py-1 w-8">
          {isActive && !isDone && (
            <button onClick={doRemove} title={t(l, 'action_remove')} className={`${btnBase} bg-red-900/60 hover:bg-red-700 text-red-400 w-8 h-8`}>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </td>
        {/* Collapse toggle */}
        <td className="px-1 py-1 w-8">
          <button onClick={onToggleCollapse} title={t(l, 'action_collapse')} className={`${btnBase} text-gray-700 hover:text-gray-400 w-8 h-8`}>
            <ChevronLeft className="w-3.5 h-3.5 rotate-90" />
          </button>
        </td>
      </tr>

      {/* Modals */}
      {showConfirm === 'add' && (
        <ConfirmModal
          message={train.prevStation ? t(l, 'action_add_midroute') : t(l, 'action_add_origin')}
          onConfirm={() => { emit('train:add', { stationId, trainKey }); setShowConfirm(null) }}
          onCancel={() => setShowConfirm(null)}
          lang={l}
        />
      )}
      {showConfirm === 'remove' && (
        <ConfirmModal
          message={t(l, 'action_remove_confirm')}
          onConfirm={() => {
            const atTerminus = !train.nextStation && !isExtra
            emit('train:remove', { stationId, trainKey, permanent: isExtra || atTerminus || removePermanent, autoAssign: autoTrainAssignment })
            setShowConfirm(null)
            setRemovePermanent(false)
          }}
          onCancel={() => { setShowConfirm(null); setRemovePermanent(false) }}
          lang={l}
        >
          {!isExtra && train.nextStation && (
            <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={removePermanent}
                onChange={e => setRemovePermanent(e.target.checked)}
                className="w-4 h-4 accent-red-500"
              />
              {t(l, 'action_remove_permanent')}
            </label>
          )}
        </ConfirmModal>
      )}
      {showConfirm === 'cancelAccept' && (
        <ConfirmModal
          message={t(l, 'action_cancel_accept_confirm')}
          onConfirm={() => { emit('train:cancelAccept', { stationId, trainKey }); setShowConfirm(null) }}
          onCancel={() => setShowConfirm(null)}
          lang={l}
        />
      )}
      {showConfirm === 'cancelOffer' && (
        <ConfirmModal
          message={t(l, 'action_cancel_offer_confirm')}
          onConfirm={() => { emit('train:cancelAccept', { stationId, trainKey }); setShowConfirm(null) }}
          onCancel={() => setShowConfirm(null)}
          lang={l}
        />
      )}
      {showConfirm === 'retract' && (
        <ConfirmModal
          message={t(l, 'action_retract_confirm')}
          onConfirm={() => { emit('train:retract', { stationId, trainKey }); setShowConfirm(null) }}
          onCancel={() => setShowConfirm(null)}
          lang={l}
        />
      )}
      {showReject && <RejectModal onReject={doReject} onCancel={() => setShowReject(false)} train={train} ts={ts} stations={stations} lang={l} />}
      {showRemoveAuth && (
        <RemovalAuthModal
          trainId={train.trainId}
          error={removeAuthError}
          onConfirm={(password) => {
            setRemoveAuthError(false)
            emit('train:remove', { stationId, trainKey, permanent: removePermanent, removalPassword: password, autoAssign: autoTrainAssignment })
            // Modal stays open; closes on train:updated/deleted or shows error on train:removeError
          }}
          onCancel={() => { setShowRemoveAuth(false); setRemovePermanent(false); setRemoveAuthError(false) }}
          lang={l}
        >
          <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={removePermanent}
              onChange={e => setRemovePermanent(e.target.checked)}
              className="w-4 h-4 accent-red-500"
            />
            {t(l, 'action_remove_permanent')}
          </label>
        </RemovalAuthModal>
      )}
      {showInfo && <InfoModal train={train} ts={ts} infoBoxes={infoBoxes} stations={stations} onClose={() => setShowInfo(false)} lang={l} />}
      {showSlotPicker && (() => {
        const nextId = resolveNeighborId(train.nextStation, stations, shortcutMap)
        const slotCount = (stations?.[stationId]?.blockSlots || {})[nextId] || 1
        const slots = Array.from({ length: slotCount }, (_, i) => i)
        return (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-xs w-full space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-emerald-400">{t(l, 'slot_picker_title')}</h3>
                <button onClick={() => setShowSlotPicker(false)}><X className="w-5 h-5 text-gray-400 hover:text-gray-200" /></button>
              </div>
              <div className="flex flex-col gap-1">
                {slots.map(slot => (
                  <button
                    key={slot}
                    onClick={() => { emit('train:offer', { stationId, trainKey, blockSlot: slot }); setShowSlotPicker(false) }}
                    className="text-left px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-100 font-medium"
                  >
                    {t(l, 'slot_picker_track')} {slot + 1}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )
      })()}
      {showExtraOffer && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-sm w-full space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-emerald-400">{t(l, 'extra_offer_dest_title', { trainId: train.trainId })}</h3>
              <button onClick={() => setShowExtraOffer(false)}><X className="w-5 h-5 text-gray-400 hover:text-gray-200" /></button>
            </div>
            <div className="flex flex-col gap-1 max-h-72 overflow-y-auto">
              {[...(stations?.[stationId]?.left || []), ...(stations?.[stationId]?.right || [])]
                .map(nb => resolveNeighborId(nb, stations, shortcutMap))
                .filter((sid, idx, arr) => {
                  if (!sid || arr.indexOf(sid) !== idx) return false
                  if (stations?.[sid]?.hiddenStation) return false
                  // If train hasn't arrived here yet (pass-through), exclude the station it's currently at
                  if (ts?.stationId !== stationId && sid === ts?.stationId) return false
                  return true
                })
                .flatMap(sid => {
                  const slotCount = (stations?.[stationId]?.blockSlots || {})[sid] || 1
                  const baseName = stations[sid]?.name || sid
                  return Array.from({ length: slotCount }, (_, slot) => ({
                    sid,
                    slot,
                    label: slotCount > 1 ? `${baseName} (${slot + 1})` : baseName,
                  }))
                })
                .map(({ sid, slot, label }) => (
                  <button
                    key={`${sid}|${slot}`}
                    onClick={() => { emit('train:offer', { stationId, trainKey, destStationId: sid, blockSlot: slot }); setShowExtraOffer(false) }}
                    className="text-left px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-100 font-medium"
                  >
                    {label}
                  </button>
                ))
              }
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ─── Resizable Log Panel ───────────────────────────────────────────────────────
function LogPanel({ lang: l, logTab, setLogTab, logOpen, setLogOpen, localLog, globalLog, stations }) {
  const [flexBasis, setFlexBasis] = useState(null) // null = auto split; number = px height
  const dragging = useRef(false)
  const startY = useRef(0)
  const startB = useRef(0)

  function startDrag(clientY, panelEl) {
    dragging.current = true
    startY.current = clientY
    startB.current = panelEl.offsetHeight
  }

  function onMouseDown(e) {
    startDrag(e.clientY, e.currentTarget.closest('[data-log-panel]'))
    e.preventDefault()
  }

  function onTouchStart(e) {
    startDrag(e.touches[0].clientY, e.currentTarget.closest('[data-log-panel]'))
  }

  useEffect(() => {
    function applyDelta(clientY) {
      if (!dragging.current) return
      const delta = startY.current - clientY
      const newH = Math.max(80, Math.min(window.innerHeight * 0.9, startB.current + delta))
      setFlexBasis(newH)
    }
    function onMove(e) { applyDelta(e.clientY) }
    function onTouchMove(e) { applyDelta(e.touches[0].clientY) }
    function onUp() { dragging.current = false }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onUp)
    }
  }, [])

  // When open: use explicit height if user dragged, else default 240px
  const openStyle = flexBasis != null
    ? { flexBasis: flexBasis + 'px', flexShrink: 0, flexGrow: 0 }
    : { flexBasis: '240px', flexShrink: 0, flexGrow: 0 }

  return (
    <div
      data-log-panel
      className={`border-t border-gray-800 flex flex-col ${logOpen ? 'min-h-0' : 'flex-shrink-0'}`}
      style={logOpen ? openStyle : { height: 'auto' }}
    >
      {/* Drag handle — only when open */}
      {logOpen && (
        <div
          onMouseDown={onMouseDown}
          onTouchStart={onTouchStart}
          className="h-3 cursor-ns-resize bg-gray-800 hover:bg-blue-700 active:bg-blue-600 transition-colors select-none flex-shrink-0 touch-none"
        />
      )}
      {/* Toggle header */}
      <button
        onClick={() => { setFlexBasis(null); setLogOpen(v => !v) }}
        className="flex items-center gap-2 w-full text-left px-5 py-1.5 hover:bg-gray-800 transition-colors flex-shrink-0"
      >
        <ChevronRight className={`w-4 h-4 text-gray-500 transition-transform ${logOpen ? 'rotate-90' : ''}`} />
        <span className="text-xs font-medium text-gray-500">{logTab === 'local' ? t(l, 'log_local_title') : t(l, 'log_global_title')}</span>
      </button>
      {/* Content */}
      {logOpen && (
        <div className="flex flex-col flex-1 min-h-0 px-3 pb-2">
          <div className="flex gap-2 mb-2">
            {['local', 'global'].map(tab => (
              <button
                key={tab}
                onClick={() => setLogTab(tab)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${logTab === tab ? 'bg-gray-700 text-gray-100' : 'bg-gray-900 text-gray-500 hover:text-gray-300'}`}
              >
                {tab === 'local' ? t(l, 'log_local_title') : t(l, 'log_global_title')}
              </button>
            ))}
          </div>
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <TrainLog entries={logTab === 'local' ? localLog : globalLog} lang={l} stations={stations} />
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Model clock helpers ──────────────────────────────────────────────────────
function getModelMinutes(clock) {
  if (!clock || !clock.running || !clock.realStartMs) {
    return clock?.pausedAtMinutes ?? clock?.initialMinutes ?? 0
  }
  // Compute model minutes that had elapsed by the time the client received this clock state
  const receivedMs = clock.clientReceivedMs ?? Date.now()
  const elapsedAtReceive = Math.max(0, receivedMs - clock.realStartMs) / 60000 * clock.accelerator
  const minutesAtReceive = clock.initialMinutes + elapsedAtReceive
  // Add model time elapsed since reception (uses only the local clock — no server skew)
  const elapsedSinceReceive = Math.max(0, Date.now() - receivedMs) / 60000 * clock.accelerator
  return (minutesAtReceive + elapsedSinceReceive) % (24 * 60)
}

function minutesToHHMM(mins) {
  const total = Math.floor(((mins % (24 * 60)) + 24 * 60) % (24 * 60))
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function Dashboard() {
  const { session, persistSession, lang, changeLang, theme, changeTheme, layout, trainStates, routeBlocks, localLog, globalLog, messages, emit, socket, connected, shortcutMap, clock, defaultAlertSound } = useApp()
  const [menuOpen, setMenuOpen] = useState(false)
  const [showAbout, setShowAbout] = useState(false)
  const [showExtraTrain, setShowExtraTrain] = useState(false)
  const [logTab, setLogTab] = useState('local') // 'local' | 'global'
  const [logOpen, setLogOpen] = useState(false) // log panel collapsed by default
  const [incomingOffers, setIncomingOffers] = useState([]) // trainKeys offered to this station
  const [offerVisibility, setOfferVisibility] = useState({}) // {tk: 'above'|'visible'|'below'}
  const [stationAlert, setStationAlert] = useState(null) // { fromName } or null
  const [showMessaging, setShowMessaging] = useState(false)
  const [msgPreselect, setMsgPreselect] = useState('') // pre-selected recipient station ID
  const [readMessageIds, setReadMessageIds] = useState(new Set()) // IDs of seen messages
  const [fontSize, setFontSize] = useState(() => localStorage.getItem('dispatcher_fontSize') || 'text-xs')
  const [timetables, setTimetables] = useState([])
  const [showTimetablePicker, setShowTimetablePicker] = useState(false)
  const [highlightedTrainId, setHighlightedTrainId] = useState(null)
  const [modelTimeStr, setModelTimeStr] = useState('00:00')
  const [showAssignments, setShowAssignments] = useState(() => localStorage.getItem('dispatcher_showAssignments') === 'true')
  const [activeOnTop, setActiveOnTop] = useState(() => localStorage.getItem('dispatcher_activeOnTop') === 'true')
  const [hideCompleted, setHideCompleted] = useState(() => localStorage.getItem('dispatcher_hideCompleted') === 'true')
  const [hiddenTrains, setHiddenTrains] = useState(() => new Set())
  // Enabled by default — only an explicit 'false' turns it off
  const [departedDelimiter, setDepartedDelimiter] = useState(() => localStorage.getItem('dispatcher_departedDelimiter') !== 'false')
  const [autoTrainAssignment, setAutoTrainAssignment] = useState(() => localStorage.getItem('dispatcher_autoTrainAssignment') !== 'false')
  const [assignmentMap, setAssignmentMap] = useState({}) // { trainId: personName }
  const [availableSounds, setAvailableSounds] = useState([])

  // Per-dispatcher custom row colors — separate defaults & storage per theme
  const THEME_DEFAULTS = {
    dark:  { instation: '#7c2d12', incoming: '#14532d' },
    light: { instation: '#ffedd5', incoming: '#dcfce7' },
  }
  const THEME_ALPHAS = {
    dark:  { instation: 0.4, incoming: 0.5 },
    light: { instation: 1.0, incoming: 1.0 },
  }

  function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`
  }
  function applyRowColors(instation, incoming, t) {
    const alphas = THEME_ALPHAS[t] || THEME_ALPHAS.dark
    const root = document.documentElement.style
    root.setProperty('--row-in-station-bg',           hexToRgba(instation, alphas.instation))
    root.setProperty('--row-in-station-hover',         hexToRgba(instation, Math.min(1, alphas.instation + 0.15)))
    // row-active (train at station, being offered forward) uses the same instation color
    root.setProperty('--row-active-bg',                hexToRgba(instation, alphas.instation))
    root.setProperty('--row-active-hover',             hexToRgba(instation, Math.min(1, alphas.instation + 0.15)))
    root.setProperty('--row-offered-in-bg',            hexToRgba(incoming,  alphas.incoming))
    root.setProperty('--row-offered-in-hover',         hexToRgba(incoming,  Math.min(1, alphas.incoming + 0.15)))
    // accepted-inbound uses the same incoming hue but slightly lower alpha so it's visually distinct from offered-in
    const acceptedAlpha = Math.max(0, alphas.incoming - 0.1)
    root.setProperty('--row-accepted-inbound-bg',      hexToRgba(incoming,  acceptedAlpha))
    root.setProperty('--row-accepted-inbound-hover',   hexToRgba(incoming,  Math.min(1, acceptedAlpha + 0.15)))
  }

  const curTheme = theme || 'dark'
  const defaultInStation = THEME_DEFAULTS[curTheme]?.instation || THEME_DEFAULTS.dark.instation
  const defaultIncoming  = THEME_DEFAULTS[curTheme]?.incoming  || THEME_DEFAULTS.dark.incoming

  const [colorInStation, setColorInStation] = useState(() =>
    localStorage.getItem(`dispatcher_color_instation_${curTheme}`) || defaultInStation)
  const [colorIncoming, setColorIncoming] = useState(() =>
    localStorage.getItem(`dispatcher_color_incoming_${curTheme}`) || defaultIncoming)

  // Re-sync picker values when theme changes
  useEffect(() => {
    setColorInStation(localStorage.getItem(`dispatcher_color_instation_${curTheme}`) || THEME_DEFAULTS[curTheme]?.instation || THEME_DEFAULTS.dark.instation)
    setColorIncoming(localStorage.getItem(`dispatcher_color_incoming_${curTheme}`)  || THEME_DEFAULTS[curTheme]?.incoming  || THEME_DEFAULTS.dark.incoming)
  }, [curTheme]) // eslint-disable-line

  // Apply colors whenever they or the theme change
  useEffect(() => {
    applyRowColors(colorInStation, colorIncoming, curTheme)
  }, [colorInStation, colorIncoming, curTheme]) // eslint-disable-line

  // Build trainId → person map from a circulations array
  const buildAssignmentMap = useCallback((circulations) => {
    const map = {} // trainId → Set of persons
    for (const circ of (circulations || [])) {
      if (circ.person) {
        for (const tr of (circ.trains || [])) {
          if (tr.label) {
            if (!map[tr.label]) map[tr.label] = new Set()
            map[tr.label].add(circ.person)
          }
        }
      }
    }
    const resolved = {}
    for (const [trainId, persons] of Object.entries(map)) {
      resolved[trainId] = [...persons].join(', ')
    }
    setAssignmentMap(resolved)
  }, [])

  // Fetch circulations and build trainId → person map (multiple circulations may share a train)
  useEffect(() => {
    if (!session?.token) return
    fetch('/api/circulations', { headers: { Authorization: `Bearer ${session.token}` } })
      .then(r => r.ok ? r.json() : { circulations: [] })
      .then(d => buildAssignmentMap(d.circulations || []))
      .catch(() => {})
  }, [session?.token, buildAssignmentMap])

  // Live-update assignment map when admin changes assignments
  useEffect(() => {
    const sock = socket.current
    if (!sock) return
    const handler = ({ circulations }) => buildAssignmentMap(circulations)
    sock.on('assignments:updated', handler)
    return () => sock.off('assignments:updated', handler)
  }, [socket, buildAssignmentMap, connected])

  // Derive stationId early so localStorage keys can reference it in useState initializers
  const stationId = session?.stationId
  const station = layout?.stations?.[stationId]
  const infoBoxes = layout?.infoBoxes || {}
  const manualOrderKey = stationId ? `dispatcher_manualOrder_${stationId}` : null
  const [manualOrder, setManualOrder] = useState(() => {
    try { return stationId ? JSON.parse(localStorage.getItem(`dispatcher_manualOrder_${stationId}`) || '[]') : [] } catch { return [] }
  })

  useEffect(() => {
    if (!manualOrderKey) { setManualOrder([]); return }
    try {
      const stored = JSON.parse(localStorage.getItem(manualOrderKey) || '[]')
      setManualOrder(Array.isArray(stored) ? stored : [])
    } catch {
      setManualOrder([])
    }
  }, [manualOrderKey])

  // Block size: px height of each block pill (also scales font). Persisted per station.
  const blockSizeKey = stationId ? `mb_dd_blockSize_${stationId}` : null
  const [blockSize, setBlockSize] = useState(() => parseInt(localStorage.getItem(stationId ? `mb_dd_blockSize_${stationId}` : '') || '28', 10))
  const blockDragging = useRef(false)
  const blockDragStartY = useRef(0)
  const blockDragStartSize = useRef(28)

  // Block ordering — persisted per-station in localStorage
  const blockOrderKey = stationId ? `mb_dd_blockOrder_${stationId}` : null
  const [blockOrderLeft, setBlockOrderLeft] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`mb_dd_blockOrder_${stationId}`))?.left || null } catch { return null }
  })
  const [blockOrderRight, setBlockOrderRight] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`mb_dd_blockOrder_${stationId}`))?.right || null } catch { return null }
  })
  const blockDragRef = useRef(null) // { nb, side }
  const [blockDragOver, setBlockDragOver] = useState(null) // { nb, side, before }
  const timetableWindowsRef = useRef({})
  const timetablePickerBtnRef = useRef(null)
  const timetablePickerDropRef = useRef(null)
  useEffect(() => { if (blockSizeKey) localStorage.setItem(blockSizeKey, blockSize) }, [blockSize, blockSizeKey])

  // Per-station notification sound override (dispatcher's personal preference)
  const soundKey = stationId ? `mb_dd_sound_${stationId}` : null
  const [notifSound, setNotifSound] = useState(() => (soundKey ? localStorage.getItem(soundKey) || '' : ''))
  useEffect(() => {
    if (soundKey) localStorage.setItem(soundKey, notifSound)
  }, [notifSound, soundKey])

  // Read message IDs — persisted to localStorage so they survive reload
  const readMsgKey = stationId ? `mb_dd_readMsgIds_${stationId}` : null
  useEffect(() => {
    if (!readMsgKey) return
    try {
      const stored = JSON.parse(localStorage.getItem(readMsgKey) || '[]')
      if (stored.length) setReadMessageIds(new Set(stored))
    } catch {}
  }, [readMsgKey])
  useEffect(() => {
    if (!readMsgKey || !readMessageIds.size) return
    localStorage.setItem(readMsgKey, JSON.stringify([...readMessageIds]))
  }, [readMsgKey, readMessageIds])

  // Ref so socket handlers always read the latest sound without stale closures
  const notifSoundRef = useRef(notifSound)
  const stationAlertSoundRef = useRef(layout?.stations?.[stationId]?.alertSound)
  const defaultAlertSoundRef = useRef(defaultAlertSound)
  useEffect(() => { notifSoundRef.current = notifSound }, [notifSound])
  useEffect(() => { stationAlertSoundRef.current = layout?.stations?.[stationId]?.alertSound }, [layout, stationId])
  useEffect(() => { defaultAlertSoundRef.current = defaultAlertSound }, [defaultAlertSound])

  // Fetch available sounds from library on mount
  useEffect(() => {
    fetch('/api/sounds-list').then(r => r.json()).then(d => setAvailableSounds(d.sounds || [])).catch(() => {})
  }, [])

  // Resolve effective alert sound: dispatcher override takes priority, then station setting, then default
  function effectiveAlertSound() {
    return notifSoundRef.current || stationAlertSoundRef.current || null
  }

  const collapsedKey = stationId ? `mb_dd_collapsed_${stationId}` : null
  const expandedKey  = stationId ? `mb_dd_expanded_${stationId}`  : null

  const [collapsedTrains, setCollapsedTrains] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(collapsedKey) || '[]')) } catch { return new Set() }
  })
  const [manuallyExpanded, setManuallyExpanded] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(expandedKey) || '[]')) } catch { return new Set() }
  })

  useEffect(() => {
    if (collapsedKey) localStorage.setItem(collapsedKey, JSON.stringify([...collapsedTrains]))
  }, [collapsedTrains, collapsedKey])

  useEffect(() => {
    if (expandedKey) localStorage.setItem(expandedKey, JSON.stringify([...manuallyExpanded]))
  }, [manuallyExpanded, expandedKey])

  // On layout reset: clear all collapsed/expanded state so all rows expand
  useEffect(() => {
    const handler = () => {
      setCollapsedTrains(new Set())
      setManuallyExpanded(new Set())
      setHiddenTrains(new Set())
      if (collapsedKey) localStorage.removeItem(collapsedKey)
      if (expandedKey) localStorage.removeItem(expandedKey)
    }
    window.addEventListener('mb:layoutReset', handler)
    return () => window.removeEventListener('mb:layoutReset', handler)
  }, [collapsedKey, expandedKey])

  useEffect(() => {
    fetch('/api/timetables').then(r => r.json()).then(d => setTimetables(d.files || [])).catch(() => {})
  }, [])

  // Close timetable picker when clicking outside
  useEffect(() => {
    if (!showTimetablePicker) return
    function handleClick(e) {
      if (
        !timetablePickerBtnRef.current?.contains(e.target) &&
        !timetablePickerDropRef.current?.contains(e.target)
      ) setShowTimetablePicker(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showTimetablePicker])

  // Model clock — update display every second
  useEffect(() => {
    function tick() { setModelTimeStr(minutesToHHMM(getModelMinutes(clock))) }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [clock])

  // When the clock is paused, keep the header "live" by alternating the centred
  // display between the actual time and a "PAUSED" label every ~3 seconds.
  const [showPausedLabel, setShowPausedLabel] = useState(false)
  useEffect(() => {
    if (clock?.running) { setShowPausedLabel(false); return }
    const id = setInterval(() => setShowPausedLabel(v => !v), 3000)
    return () => clearInterval(id)
  }, [clock?.running])

  function openTimetable(filename) {
    const winName = 'mb_tt_' + filename.replace(/[^a-zA-Z0-9]/g, '_')
    const existing = timetableWindowsRef.current[filename]
    const stationName = station?.name || ''
    if (existing && !existing.closed) {
      existing.focus()
      existing.postMessage({ type: 'mb_station', stationName }, '*')
    } else {
      const url = '/timetable-viewer?file=' + encodeURIComponent(filename) +
        (stationName ? '&station=' + encodeURIComponent(stationName) : '') +
        '&lang=' + encodeURIComponent(lang || 'EN')
      const w = window.open(url, winName)
      timetableWindowsRef.current[filename] = w
      // Send station once the popup has loaded
      w.addEventListener('load', () => {
        w.postMessage({ type: 'mb_station', stationName }, '*')
      })
    }
    setShowTimetablePicker(false)
  }

  function highlightTrainInTimetables(trainId) {
    const next = highlightedTrainId === trainId ? null : trainId
    setHighlightedTrainId(next)
    Object.values(timetableWindowsRef.current).forEach(w => {
      if (w && !w.closed) {
        w.postMessage({ type: 'mb_highlight', trainId: next || '' }, '*')
      }
    })
  }

  // Listen for incoming offer sounds
  useEffect(() => {
    const sock = socket.current
    if (!sock) return
    const handler = ({ trainKey }) => {
      setIncomingOffers(prev => prev.includes(trainKey) ? prev : [...prev, trainKey])
      playAlert(effectiveAlertSound(), defaultAlertSoundRef.current)
      setCollapsedTrains(prev => { const s = new Set(prev); s.delete(trainKey); return s })
      setManuallyExpanded(prev => new Set(prev).add(trainKey))
    }
    const acceptHandler = ({ trainKey }) => {
      setIncomingOffers(prev => prev.filter(k => k !== trainKey))
    }
    sock.on('train:incomingOffer', handler)
    sock.on('train:accepted', acceptHandler)
    sock.on('train:rejected', acceptHandler)
    sock.on('train:accepted_cancelled', acceptHandler)

    const alertHandler = ({ fromName }) => {
      setStationAlert({ fromName })
      playAlert(effectiveAlertSound(), defaultAlertSoundRef.current)
      setTimeout(() => setStationAlert(null), 8000)
    }
    sock.on('station:alertReceived', alertHandler)

    const msgHandler = (msg) => {
      // Only play/notify for incoming messages (not ones we sent)
      if (msg.fromStation !== stationId) {
        playBeeps(3)
      }
    }
    sock.on('message:received', msgHandler)

    return () => {
      sock.off('train:incomingOffer', handler)
      sock.off('train:accepted', acceptHandler)
      sock.off('train:rejected', acceptHandler)
      sock.off('train:accepted_cancelled', acceptHandler)
      sock.off('station:alertReceived', alertHandler)
      sock.off('message:received', msgHandler)
    }
  }, [socket, stationId])

  // Track visibility of each offered train row (above / visible / below) for the floating alert
  useEffect(() => {
    function check() {
      const result = {}
      for (const tk of incomingOffers) {
        const el = document.getElementById(`train-row-${tk}`)
        if (!el) { result[tk] = 'below'; continue }
        const rect = el.getBoundingClientRect()
        if (rect.bottom < 0) result[tk] = 'above'
        else if (rect.top > window.innerHeight) result[tk] = 'below'
        else result[tk] = 'visible'
      }
      setOfferVisibility(result)
    }
    check()
    const wrapper = document.querySelector('.train-table-wrapper')
    window.addEventListener('scroll', check, { passive: true })
    if (wrapper) wrapper.addEventListener('scroll', check, { passive: true })
    return () => {
      window.removeEventListener('scroll', check)
      if (wrapper) wrapper.removeEventListener('scroll', check)
    }
  }, [incomingOffers])

  // Re-unlock/resume audio on every user interaction.
  // This handles cases where the browser suspends the AudioContext after the tab
  // is backgrounded, the device sleeps, or a network reconnect happens.
  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio, { passive: true })
    return () => window.removeEventListener('pointerdown', unlockAudio)
  }, [])

  // Block resize drag — global mouse/touch move & up handlers
  useEffect(() => {
    function onMove(clientY) {
      if (!blockDragging.current) return
      const delta = clientY - blockDragStartY.current
      setBlockSize(Math.max(18, Math.min(80, blockDragStartSize.current + delta)))
    }
    function onUp() { blockDragging.current = false; document.body.style.cursor = '' }
    const onMouseMove = e => onMove(e.clientY)
    const onTouchMove = e => onMove(e.touches[0].clientY)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onUp)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', onUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onUp)
    }
  }, [])

  // Clear incomingOffers for any train that's no longer offered to us
  // (defensive fallback — the primary clear is via train:accepted socket event)
  useEffect(() => {
    if (!stationId || !trainStates) return
    setIncomingOffers(prev => prev.filter(tk => {
      const ts = trainStates[tk]
      if (!ts) return false
      return ts.offeredTo === stationId &&
        (ts.status === 'offered' || ts.status === 'departed')
    }))
  }, [trainStates, stationId])

  const blocks = routeBlocks[stationId] || {}
  const leftNeighbors = station?.left || []
  const rightNeighbors = station?.right || []
  const allNeighbors = [...leftNeighbors, ...rightNeighbors]
  const blockSlots = layout?.stations?.[stationId]?.blockSlots || {}

  // Compute flat slot-key lists — each slot of each neighbor gets its own draggable key.
  // Key format: neighborId for slot 0, "neighborId|N" for slot N.
  // These are the canonical "flat" lists passed to buildOrderedGrid.
  const leftSlotKeys = leftNeighbors.flatMap(nb => {
    const nbId = resolveNeighborId(nb, layout?.stations, shortcutMap) || nb
    const cnt = blockSlots[nbId] || 1
    return Array.from({ length: cnt }, (_, s) => s === 0 ? nbId : `${nbId}|${s}`)
  })
  const rightSlotKeys = rightNeighbors.flatMap(nb => {
    const nbId = resolveNeighborId(nb, layout?.stations, shortcutMap) || nb
    const cnt = blockSlots[nbId] || 1
    return Array.from({ length: cnt }, (_, s) => s === 0 ? nbId : `${nbId}|${s}`)
  })

  // Build a 2D grid (rows of slot keys) from saved order, migrating legacy formats.
  // NOTE: these useMemo/useEffect hooks must be BEFORE any conditional return (Rules of Hooks)
  function buildOrderedGrid(saved, flat) {
    if (!saved) return flat.length ? [flat] : []
    // Legacy flat string[] (neighbor specs or old slot keys) → single row, remap to valid keys
    if (Array.isArray(saved) && saved.every(x => typeof x === 'string')) {
      const valid = saved.filter(k => flat.includes(k))
      const added = flat.filter(k => !valid.includes(k))
      const all = [...valid, ...added]
      return all.length ? [all] : []
    }
    // 2D string[][] — filter to valid keys only, append any new ones
    const seen = new Set()
    const result = saved
      .map(row => row.filter(k => flat.includes(k) && !seen.has(k) && seen.add(k)))
      .filter(row => row.length > 0)
    const added = flat.filter(k => !seen.has(k))
    if (added.length) result.push(added)
    return result.length ? result : (flat.length ? [flat] : [])
  }

  const orderedLeftKeys = useMemo(
    () => buildOrderedGrid(blockOrderLeft, leftSlotKeys),
    [blockOrderLeft, leftSlotKeys.join(',')]  // eslint-disable-line react-hooks/exhaustive-deps
  )
  const orderedRightKeys = useMemo(
    () => buildOrderedGrid(blockOrderRight, rightSlotKeys),
    [blockOrderRight, rightSlotKeys.join(',')]  // eslint-disable-line react-hooks/exhaustive-deps
  )

  // Persist block order when it changes
  useEffect(() => {
    if (!blockOrderKey) return
    localStorage.setItem(blockOrderKey, JSON.stringify({
      left: orderedLeftKeys,
      right: orderedRightKeys,
    }))
  }, [blockOrderKey, JSON.stringify(orderedLeftKeys), JSON.stringify(orderedRightKeys)])   // eslint-disable-line react-hooks/exhaustive-deps

  // Sort trains — must come before early return to keep hook order stable
  const sortedTrains = useMemo(() => sortTrainsForDashboard({
    trains: station?.trains || [],
    trainStates,
    stationId,
    incomingOffers,
    activeOnTop,
    manualOrder,
    nowMin: getModelMinutes(clock),
    departedDelimiter,
  }), [station?.trains, trainStates, stationId, incomingOffers, activeOnTop, manualOrder, clock, departedDelimiter])

  const activeTrainKeys = useMemo(() => (
    activeOnTop ? getActiveTrainKeys(sortedTrains, trainStates, stationId) : []
  ), [activeOnTop, sortedTrains, trainStates, stationId])

  const visibleTrains = useMemo(() => (
    hiddenTrains.size === 0 ? sortedTrains : sortedTrains.filter(t => !hiddenTrains.has(t.id))
  ), [sortedTrains, hiddenTrains])

  // Only the very last train in the currently visible, sorted list that has departed this
  // station AND had its arrival confirmed at the next one gets the delimiter border — a single
  // line marking the boundary, not one per matching row.
  const lastDelimiterTrainId = useMemo(() => {
    if (!activeOnTop || !departedDelimiter) return null
    for (let i = visibleTrains.length - 1; i >= 0; i--) {
      if (hasDepartedAndArrivedNext(trainStates[visibleTrains[i].id], stationId)) return visibleTrains[i].id
    }
    return null
  }, [visibleTrains, trainStates, stationId, activeOnTop, departedDelimiter])

  const handleMoveActive = useCallback((trainKey, direction) => {
    const idx = activeTrainKeys.indexOf(trainKey)
    if (idx < 0) return
    if (direction === 'up' && idx === 0) return
    if (direction === 'down' && idx === activeTrainKeys.length - 1) return
    const newOrder = [...activeTrainKeys]
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    ;[newOrder[idx], newOrder[swapIdx]] = [newOrder[swapIdx], newOrder[idx]]
    setManualOrder(newOrder)
    if (manualOrderKey) localStorage.setItem(manualOrderKey, JSON.stringify(newOrder))
  }, [activeTrainKeys, manualOrderKey])

  if (!station) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-400">
        <div className="text-center">
          <Train className="w-12 h-12 mx-auto mb-4 text-gray-600" />
          <p>{t(lang, 'station_not_found')}</p>
          <button onClick={() => persistSession(null)} className="mt-4 text-sm text-gray-400 hover:text-gray-200">{t(lang, 'header_menu_logoff')}</button>
        </div>
      </div>
    )
  }

  // Offers for trains NOT in this station's timetable (e.g. from hidden station origin)
  const trainIdsInSheet = new Set((station.trains || []).map(t => t.id))
  const offersNotInSheet = incomingOffers.filter(tk => !trainIdsInSheet.has(tk))

  function handleBlockDrop(side, targetKey, direction) {
    const src = blockDragRef.current
    if (!src || src.side !== side) { blockDragRef.current = null; setBlockDragOver(null); return }
    const srcKey = src.nb
    if (srcKey === targetKey) { blockDragRef.current = null; setBlockDragOver(null); return }

    const grid = (side === 'left' ? orderedLeftKeys : orderedRightKeys).map(row => [...row])

    // Remove src from its current position
    let srcRow = -1, srcCol = -1
    for (let r = 0; r < grid.length; r++) {
      const c = grid[r].indexOf(srcKey)
      if (c >= 0) { srcRow = r; srcCol = c; break }
    }
    if (srcRow < 0) { blockDragRef.current = null; setBlockDragOver(null); return }
    grid[srcRow].splice(srcCol, 1)
    if (grid[srcRow].length === 0) grid.splice(srcRow, 1)

    // Find target after removal
    let tgtRow = -1, tgtCol = -1
    for (let r = 0; r < grid.length; r++) {
      const c = grid[r].indexOf(targetKey)
      if (c >= 0) { tgtRow = r; tgtCol = c; break }
    }
    if (tgtRow < 0) { blockDragRef.current = null; setBlockDragOver(null); return }

    if (direction === 'left') {
      grid[tgtRow].splice(tgtCol, 0, srcKey)
    } else if (direction === 'right') {
      grid[tgtRow].splice(tgtCol + 1, 0, srcKey)
    } else if (direction === 'above') {
      grid.splice(tgtRow, 0, [srcKey])
    } else { // below
      grid.splice(tgtRow + 1, 0, [srcKey])
    }

    if (side === 'left') setBlockOrderLeft(grid)
    else setBlockOrderRight(grid)
    blockDragRef.current = null
    setBlockDragOver(null)
  }

  // Scroll to a train row by trainId (e.g. "TP1") — finds the trainKey from trainStates
  function scrollToTrainByTrainId(trainId) {
    const allTrains = Object.values(layout?.stations || {}).flatMap(s => s.trains || [])
    const found = allTrains.find(t => t.trainId === trainId)
    if (!found) return
    const trainKey = found.id
    setCollapsedTrains(prev => { const s = new Set(prev); s.delete(trainKey); return s })
    setManuallyExpanded(prev => new Set(prev).add(trainKey))
    setTimeout(() => {
      const el = document.getElementById(`train-row-${trainKey}`)
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 50)
  }

  // Messaging helpers
  const stationMessages = messages.filter(m =>
    m.toStation === stationId || m.fromStation === stationId || m.broadcast
  )
  const hasUnread = stationMessages.some(m =>
    (m.toStation === stationId || m.broadcast) && m.fromStation !== stationId && !readMessageIds.has(m.id)
  )
  function getHasUnreadFrom(neighborId) {
    return messages.some(m => m.toStation === stationId && m.fromStation === neighborId && !readMessageIds.has(m.id))
  }
  function handleOpenChat(neighborId = '') {
    // If no specific neighbor, auto-select sender of most recent unread message
    if (!neighborId) {
      const unread = stationMessages
        .filter(m => (m.toStation === stationId || m.broadcast) && m.fromStation !== stationId && !readMessageIds.has(m.id))
        .sort((a, b) => b.timestamp - a.timestamp)
      if (unread.length > 0) {
        neighborId = unread[0].broadcast ? '__all__' : unread[0].fromStation
      }
    }
    setMsgPreselect(neighborId)
    setShowMessaging(true)
  }
  function handleSendMessage({ toStation, text }) {
    emit('message:send', { fromStation: stationId, toStation, text })
  }
  function handleCloseMessaging() {
    const newRead = new Set(readMessageIds)
    stationMessages.forEach(m => {
      if (m.toStation === stationId || m.broadcast) newRead.add(m.id)
    })
    setReadMessageIds(newRead)
    setShowMessaging(false)
  }

  return (
    <div className="h-screen flex flex-col bg-gray-950 overflow-hidden">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="relative flex items-center gap-3 px-3 py-2 bg-gray-900 border-b border-gray-800 sticky top-0 z-30">
        <img src="/images/moduly-brno-logo.png" alt="Moduly Brno" className="h-9 object-contain flex-shrink-0" />
        <div style={{width:'1ex'}} className="flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <h1 className="font-bold text-gray-100 text-2xl leading-tight truncate">{station.name}</h1>
          {station.phone && (
            <span className={`${station.phoneFontSize || 'text-sm'} text-gray-200 font-mono`}>{station.phone}</span>
          )}
        </div>

        {/* ── Model clock — centred in header ── */}
        <span
          className={`hidden sm:block absolute left-1/2 -translate-x-1/2 font-mono font-bold text-3xl tracking-wider pointer-events-none ${
            clock?.running ? 'text-green-400' : 'text-gray-400'
          }`}
        >
          {!clock?.running && showPausedLabel ? t(lang, 'admin_clock_paused').toUpperCase() : modelTimeStr}
        </span>

        {timetables.length === 1 && (
          <button
            onClick={() => openTimetable(timetables[0])}
            className="btn-touch flex-shrink-0 px-2 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-gray-200 text-xs flex items-center gap-1 whitespace-nowrap"
            title={t(lang, 'timetable_open')}
          >
            <BarChart2 className="w-4 h-4 flex-shrink-0" />
            <span>{timetables[0].replace(/\.[^.]+$/, '')}</span>
          </button>
        )}
        {timetables.length > 1 && (
          <div className="relative flex-shrink-0">
            <button
              ref={timetablePickerBtnRef}
              onClick={() => setShowTimetablePicker(v => !v)}
              className="btn-touch px-2 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-gray-200 text-xs flex items-center gap-1 whitespace-nowrap"
              title={t(lang, 'timetable_open')}
            >
              <BarChart2 className="w-4 h-4 flex-shrink-0" />
              <span>{t(lang, 'timetable_open')}</span>
            </button>
            {showTimetablePicker && (() => {
              const rect = timetablePickerBtnRef.current?.getBoundingClientRect()
              const top = rect ? rect.bottom + 4 : 60
              const right = rect ? window.innerWidth - rect.right : 0
              return (
                <div
                  ref={timetablePickerDropRef}
                  className="fixed bg-gray-900 border border-gray-700 rounded-lg shadow-xl z-50 w-max py-1"
                  style={{ top, right }}
                >
                  {timetables.map(f => (
                    <button key={f} onClick={() => openTimetable(f)} className="block w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-800 whitespace-nowrap">
                      {f}
                    </button>
                  ))}
                </div>
              )
            })()}
          </div>
        )}

        {/* ── Messaging button — centred in header ── */}
        <button
          onClick={() => handleOpenChat('')}
          className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all ${
            hasUnread
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/50 animate-pulse scale-105'
              : 'bg-gray-700 text-gray-400 hover:bg-gray-600 hover:text-gray-200'
          }`}
          title={t(lang, 'msg_button')}
        >
          <MessageSquare className="w-4 h-4" />
          {t(lang, 'msg_button')}
        </button>

        <div className="text-xs text-gray-500 flex-shrink-0 font-mono flex items-center gap-1.5">
          <span className={`sm:hidden font-medium ${clock?.running ? 'text-green-400' : 'text-gray-400'}`}>
            {!clock?.running && showPausedLabel ? t(lang, 'admin_clock_paused').toUpperCase() : modelTimeStr}
          </span>
          <span title={connected ? t(lang, 'status_connected') : t(lang, 'status_disconnected')}
            className={`w-2 h-2 rounded-full flex-shrink-0 ${connected ? 'bg-green-500' : 'bg-red-500 animate-pulse'}`}
          />
        </div>
        <button onClick={() => setMenuOpen(v => !v)} className="btn-touch w-10 h-10 text-gray-400 hover:text-gray-100 flex-shrink-0" data-testid="dashboard-menu-btn">
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* ── Hamburger Menu ─────────────────────────────────────────────────── */}
      {menuOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)}>
          <div
            className="absolute right-3 top-14 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-y-auto"
            style={{ width: 'min(28rem, calc(100vw - 1.5rem))', maxHeight: 'calc(100vh - 4rem)' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Full-width: Add extra train */}
            <button
              onClick={() => { setShowExtraTrain(true); setMenuOpen(false) }}
              className="w-full text-left px-4 py-3 text-sm text-gray-200 hover:bg-gray-800 flex items-center gap-3"
            >
              <Plus className="w-4 h-4 text-gray-400" />
              {t(lang, 'header_menu_add_train')}
            </button>
            <div className="border-t border-gray-800" />

            {/* Full-width: Departure board (opens in a new window) */}
            <button
              onClick={() => {
                window.open(`/departures/${encodeURIComponent(stationId)}?lang=${lang}`, '_blank', 'width=960,height=720,noopener,noreferrer')
                setMenuOpen(false)
              }}
              className="w-full text-left px-4 py-3 text-sm text-gray-200 hover:bg-gray-800 flex items-center gap-3"
            >
              <Table2 className="w-4 h-4 text-gray-400" />
              {t(lang, 'header_menu_departure_board')}
            </button>
            <div className="border-t border-gray-800" />

            {/* Full-width: current time speed (accelerator) info */}
            <div className="w-full px-4 py-3 text-sm text-gray-200 flex items-center gap-3">
              <Clock className="w-4 h-4 text-gray-400 flex-shrink-0" />
              <span className="flex-1">{t(lang, 'admin_clock_accelerator')}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${clock?.running ? 'bg-green-900 text-green-300' : 'bg-gray-700 text-gray-400'}`}>
                {clock?.running ? t(lang, 'admin_clock_running') : t(lang, 'admin_clock_paused')}
              </span>
              <span className="font-mono font-semibold text-gray-100">{clock?.accelerator ?? 1}×</span>
            </div>
            <div className="border-t border-gray-800" />

            {/* Two-column settings grid */}
            <div className="grid grid-cols-2 divide-x divide-gray-800">

              {/* ── LEFT COLUMN ── */}
              <div className="flex flex-col divide-y divide-gray-800">
                {/* Language */}
                <div className="px-3 py-2">
                  <span className="text-xs text-gray-500 uppercase tracking-wider block mb-2">{t(lang, 'header_menu_language')}</span>
                  <div className="grid grid-cols-3 gap-1">
                    {['CZ', 'SK', 'PL', 'DE', 'HU', 'EN'].map(lc => (
                      <button
                        key={lc}
                        onClick={() => changeLang(lc)}
                        className={`py-1.5 rounded text-sm font-semibold transition-colors ${lang === lc ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
                      >
                        {lc}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Font size */}
                <div className="px-3 py-2">
                  <span className="text-xs text-gray-500 uppercase tracking-wider block mb-2">{t(lang, 'header_menu_font_size')}</span>
                  <div className="grid grid-cols-4 gap-1">
                    {[['text-xs','S'],['text-sm','M'],['text-base','L'],['text-lg','XL']].map(([size, label]) => (
                      <button
                        key={size}
                        onClick={() => { setFontSize(size); localStorage.setItem('dispatcher_fontSize', size) }}
                        className={`py-1.5 rounded text-sm font-semibold transition-colors ${fontSize === size ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Row colours */}
                <div className="px-3 py-2">
                  <span className="text-xs text-gray-500 uppercase tracking-wider block mb-2">{t(lang, 'header_menu_row_colours')}</span>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="flex-1 text-xs text-gray-400">{t(lang, 'row_color_in_station')}</span>
                      <input
                        type="color"
                        value={colorInStation}
                        onChange={e => {
                          setColorInStation(e.target.value)
                          localStorage.setItem(`dispatcher_color_instation_${curTheme}`, e.target.value)
                        }}
                        className="w-8 h-7 rounded cursor-pointer border border-gray-700 bg-transparent p-0"
                        title={t(lang, 'row_color_in_station_title')}
                      />
                      {colorInStation !== defaultInStation && (
                        <button
                          onClick={() => { setColorInStation(defaultInStation); localStorage.removeItem(`dispatcher_color_instation_${curTheme}`) }}
                          className="text-xs text-gray-500 hover:text-gray-200"
                          title={t(lang, 'row_color_reset_title')}
                        >↺</button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="flex-1 text-xs text-gray-400">{t(lang, 'row_color_incoming')}</span>
                      <input
                        type="color"
                        value={colorIncoming}
                        onChange={e => {
                          setColorIncoming(e.target.value)
                          localStorage.setItem(`dispatcher_color_incoming_${curTheme}`, e.target.value)
                        }}
                        className="w-8 h-7 rounded cursor-pointer border border-gray-700 bg-transparent p-0"
                        title={t(lang, 'row_color_incoming_title')}
                      />
                      {colorIncoming !== defaultIncoming && (
                        <button
                          onClick={() => { setColorIncoming(defaultIncoming); localStorage.removeItem(`dispatcher_color_incoming_${curTheme}`) }}
                          className="text-xs text-gray-500 hover:text-gray-200"
                          title={t(lang, 'row_color_reset_title')}
                        >↺</button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* ── RIGHT COLUMN ── */}
              <div className="flex flex-col divide-y divide-gray-800">
                {/* Notification sound */}
                <div className="px-3 py-2">
                  <span className="text-xs text-gray-500 uppercase tracking-wider block mb-2">{t(lang, 'header_menu_notification_sound')}</span>
                  <div className="flex gap-1 items-center">
                    <select
                      value={notifSound}
                      onChange={e => setNotifSound(e.target.value)}
                      className="flex-1 bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-xs text-gray-100 focus:outline-none focus:border-gray-500 min-w-0"
                    >
                      <option value="">{t(lang, 'header_menu_sound_default')}</option>
                      {availableSounds.map(s => (
                        <option key={s} value={s}>{s.replace(/\.[^.]+$/, '')}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => playAlert(notifSound || layout?.stations?.[stationId]?.alertSound, defaultAlertSound)}
                      title={t(lang, 'header_menu_sound_preview')}
                      className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded bg-gray-800 hover:bg-gray-700 text-gray-300"
                    >
                      <Bell className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Theme */}
                <div className="px-3 py-2">
                  <span className="text-xs text-gray-500 uppercase tracking-wider block mb-2">{t(lang, 'header_menu_theme')}</span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => changeTheme('dark')}
                      className={`flex-1 py-1.5 rounded text-sm font-semibold flex items-center justify-center gap-1 transition-colors ${theme === 'dark' ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      {t(lang, 'theme_dark')}
                    </button>
                    <button
                      onClick={() => changeTheme('light')}
                      className={`flex-1 py-1.5 rounded text-sm font-semibold flex items-center justify-center gap-1 transition-colors ${theme === 'light' ? 'bg-gray-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      {t(lang, 'theme_light')}
                    </button>
                  </div>
                </div>

                {/* Show assignments */}
                <div className="px-3 py-2">
                  <button
                    onClick={() => {
                      const next = !showAssignments
                      setShowAssignments(next)
                      localStorage.setItem('dispatcher_showAssignments', String(next))
                    }}
                    className="w-full flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span className="flex-1 text-left text-xs">{t(lang, 'menu_show_assignments')}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${showAssignments ? 'bg-blue-700 text-white' : 'bg-gray-700 text-gray-400'}`}>
                      {showAssignments ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>

                <div className="px-3 py-2">
                  <button
                    onClick={() => {
                      const next = !activeOnTop
                      setActiveOnTop(next)
                      localStorage.setItem('dispatcher_activeOnTop', String(next))
                    }}
                    className="w-full flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
                  >
                    <ArrowUpToLine className="w-4 h-4 shrink-0" />
                    <span className="flex-1 text-left text-xs">{t(lang, 'menu_active_on_top')}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${activeOnTop ? 'bg-blue-700 text-white' : 'bg-gray-700 text-gray-400'}`}>
                      {activeOnTop ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>

                {activeOnTop && (
                  <div className="px-3 py-2">
                    <button
                      onClick={() => {
                        setManualOrder([])
                        if (manualOrderKey) localStorage.removeItem(manualOrderKey)
                        setMenuOpen(false)
                      }}
                      className="w-full flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span className="flex-1 text-left text-xs">{t(lang, 'menu_reset_sort')}</span>
                    </button>
                  </div>
                )}

                {activeOnTop && (
                  <div className="px-3 py-2">
                    <button
                      onClick={() => {
                        const next = !departedDelimiter
                        setDepartedDelimiter(next)
                        localStorage.setItem('dispatcher_departedDelimiter', String(next))
                      }}
                      className="w-full flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
                    >
                      <SeparatorHorizontal className="w-4 h-4 shrink-0" />
                      <span className="flex-1 text-left text-xs">{t(lang, 'menu_departed_delimiter')}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${departedDelimiter ? 'bg-blue-700 text-white' : 'bg-gray-700 text-gray-400'}`}>
                        {departedDelimiter ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>
                )}

                {activeOnTop && (
                  <div className="px-3 py-2">
                    <button
                      onClick={() => {
                        const next = !hideCompleted
                        setHideCompleted(next)
                        localStorage.setItem('dispatcher_hideCompleted', String(next))
                        if (!next) setHiddenTrains(new Set())
                      }}
                      className="w-full flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
                    >
                      <ListCollapse className="w-4 h-4 shrink-0" />
                      <span className="flex-1 text-left text-xs">{t(lang, 'menu_hide_completed')}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${hideCompleted ? 'bg-blue-700 text-white' : 'bg-gray-700 text-gray-400'}`}>
                        {hideCompleted ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>
                )}

                <div className="px-3 py-2">
                  <button
                    onClick={() => {
                      const next = !autoTrainAssignment
                      setAutoTrainAssignment(next)
                      localStorage.setItem('dispatcher_autoTrainAssignment', String(next))
                    }}
                    className="w-full flex items-center gap-2 text-sm text-gray-400 hover:text-gray-200"
                  >
                    <Wand2 className="w-4 h-4 shrink-0" />
                    <span className="flex-1 text-left text-xs">{t(lang, 'menu_auto_train_assignment')}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${autoTrainAssignment ? 'bg-blue-700 text-white' : 'bg-gray-700 text-gray-400'}`}>
                      {autoTrainAssignment ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Full-width footer actions */}
            <div className="border-t border-gray-800">
              <button
                onClick={() => { setShowAbout(true); setMenuOpen(false) }}
                className="w-full text-left px-4 py-3 text-sm text-gray-400 hover:bg-gray-800 flex items-center gap-3"
              >
                <Info className="w-4 h-4" />
                {t(lang, 'about_title')}
              </button>
              <div className="border-t border-gray-800" />
              <button
                onClick={() => persistSession(null)}
                className="w-full text-left px-4 py-3 text-sm text-gray-400 hover:bg-gray-800 flex items-center gap-3"
              >
                <LogOut className="w-4 h-4" />
                {t(lang, 'header_menu_logoff')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Station Alert Banner ───────────────────────────────────────────── */}
      {stationAlert && (
        <div className="mx-3 mt-2 flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-500 bg-amber-950/60 text-amber-300 text-sm animate-pulse">
          <Bell className="w-4 h-4 flex-shrink-0" />
          <span className="font-semibold">{t(lang, 'block_alert_received', { from: stationAlert.fromName })}</span>
          <button onClick={() => setStationAlert(null)} className="ml-auto text-amber-400 hover:text-amber-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── Route Blocks ───────────────────────────────────────────────────── */}
      {allNeighbors.length > 0 && (
        <div className="border-b border-gray-800">
          <div className="px-3 py-1.5 flex justify-between gap-2">
            {/* Left blocks: column of rows, each cell = one slot key */}
            <div className="flex flex-col gap-2 justify-start">
              {orderedLeftKeys.map((row, rowIdx) => (
                <div key={rowIdx} className="flex gap-2">
                  {row.map(slotKey => {
                    const nbId = slotKey.split('|')[0]
                    const slot = parseInt(slotKey.split('|')[1] || '0', 10)
                    const nbName = layout.stations[nbId]?.name || nbId
                    const slotCount = blockSlots[nbId] || 1
                    const label = slotCount > 1 ? `${nbName} (${slot + 1})` : nbName
                    const blockState = blocks[slotKey]
                    const isDraggingThis = blockDragRef.current?.nb === slotKey && blockDragRef.current?.side === 'left'
                    const dir = blockDragOver?.nb === slotKey && blockDragOver?.side === 'left' ? blockDragOver.direction : null
                    return (
                      <div
                        key={slotKey}
                        className={`flex cursor-grab active:cursor-grabbing transition-opacity ${isDraggingThis ? 'opacity-30' : ''}`}
                        style={dir ? {
                          borderTop:    dir === 'above' ? '2px solid #3b82f6' : undefined,
                          borderBottom: dir === 'below' ? '2px solid #3b82f6' : undefined,
                          borderLeft:   dir === 'left'  ? '2px solid #3b82f6' : undefined,
                          borderRight:  dir === 'right' ? '2px solid #3b82f6' : undefined,
                          borderRadius: '4px',
                        } : {}}
                        draggable
                        onDragStart={e => { blockDragRef.current = { nb: slotKey, side: 'left' }; e.dataTransfer.effectAllowed = 'move' }}
                        onDragOver={e => {
                          e.preventDefault()
                          const rect = e.currentTarget.getBoundingClientRect()
                          const relX = e.clientX - rect.left, relY = e.clientY - rect.top
                          let direction
                          if (relY < rect.height * 0.25) direction = 'above'
                          else if (relY > rect.height * 0.75) direction = 'below'
                          else direction = relX < rect.width / 2 ? 'left' : 'right'
                          setBlockDragOver({ nb: slotKey, side: 'left', direction })
                        }}
                        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setBlockDragOver(null) }}
                        onDrop={e => { e.preventDefault(); handleBlockDrop('left', slotKey, blockDragOver?.direction || 'right') }}
                        onDragEnd={() => { blockDragRef.current = null; setBlockDragOver(null) }}
                      >
                        <RouteBlock side="left" neighbor={label} neighborId={nbId} blockState={blockState} stationId={stationId} stations={layout.stations} emit={emit} lang={lang} hasUnreadFrom={getHasUnreadFrom(nbId)} onMessageClick={handleOpenChat} blockSize={blockSize} onScrollToTrain={scrollToTrainByTrainId} />
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            {/* Right blocks: column of rows, each cell = one slot key */}
            <div className="flex flex-col gap-2 justify-end items-end">
              {orderedRightKeys.map((row, rowIdx) => (
                <div key={rowIdx} className="flex gap-2 justify-end">
                  {row.map(slotKey => {
                    const nbId = slotKey.split('|')[0]
                    const slot = parseInt(slotKey.split('|')[1] || '0', 10)
                    const nbName = layout.stations[nbId]?.name || nbId
                    const slotCount = blockSlots[nbId] || 1
                    const label = slotCount > 1 ? `${nbName} (${slot + 1})` : nbName
                    const blockState = blocks[slotKey]
                    const isDraggingThis = blockDragRef.current?.nb === slotKey && blockDragRef.current?.side === 'right'
                    const dir = blockDragOver?.nb === slotKey && blockDragOver?.side === 'right' ? blockDragOver.direction : null
                    return (
                      <div
                        key={slotKey}
                        className={`flex cursor-grab active:cursor-grabbing transition-opacity ${isDraggingThis ? 'opacity-30' : ''}`}
                        style={dir ? {
                          borderTop:    dir === 'above' ? '2px solid #3b82f6' : undefined,
                          borderBottom: dir === 'below' ? '2px solid #3b82f6' : undefined,
                          borderLeft:   dir === 'left'  ? '2px solid #3b82f6' : undefined,
                          borderRight:  dir === 'right' ? '2px solid #3b82f6' : undefined,
                          borderRadius: '4px',
                        } : {}}
                        draggable
                        onDragStart={e => { blockDragRef.current = { nb: slotKey, side: 'right' }; e.dataTransfer.effectAllowed = 'move' }}
                        onDragOver={e => {
                          e.preventDefault()
                          const rect = e.currentTarget.getBoundingClientRect()
                          const relX = e.clientX - rect.left, relY = e.clientY - rect.top
                          let direction
                          if (relY < rect.height * 0.25) direction = 'above'
                          else if (relY > rect.height * 0.75) direction = 'below'
                          else direction = relX < rect.width / 2 ? 'left' : 'right'
                          setBlockDragOver({ nb: slotKey, side: 'right', direction })
                        }}
                        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setBlockDragOver(null) }}
                        onDrop={e => { e.preventDefault(); handleBlockDrop('right', slotKey, blockDragOver?.direction || 'right') }}
                        onDragEnd={() => { blockDragRef.current = null; setBlockDragOver(null) }}
                      >
                        <RouteBlock side="right" neighbor={label} neighborId={nbId} blockState={blockState} stationId={stationId} stations={layout.stations} emit={emit} lang={lang} hasUnreadFrom={getHasUnreadFrom(nbId)} onMessageClick={handleOpenChat} blockSize={blockSize} onScrollToTrain={scrollToTrainByTrainId} />
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
          {/* Drag handle to resize blocks */}
          <div
            className="h-2 flex items-center justify-center cursor-ns-resize group"
            onMouseDown={e => { blockDragging.current = true; blockDragStartY.current = e.clientY; blockDragStartSize.current = blockSize; document.body.style.cursor = 'ns-resize'; e.preventDefault() }}
            onTouchStart={e => { blockDragging.current = true; blockDragStartY.current = e.touches[0].clientY; blockDragStartSize.current = blockSize }}
          >
            <div className="w-12 h-0.5 rounded-full bg-gray-700 group-hover:bg-gray-500 transition-colors" />
          </div>
        </div>
      )}

      {/* ── Train Sheet ─────────────────────────────────────────────────────── */}
      <div className="flex-1 px-1 pb-0 min-h-0 flex flex-col">
        <div className="train-table-wrapper rounded-xl border border-gray-800 bg-gray-950">
          <table className={`w-full ${fontSize} min-w-[640px]`}>
            <thead className="bg-gray-900 border-b-2 border-gray-700">
              <tr>
                <th className="px-1 py-2 text-gray-600 w-8"></th>
                <th className="px-1 py-2 text-gray-600 w-8"></th>
                <th className="px-2 py-2 text-gray-500 text-left font-medium">{t(lang, 'col_from')}</th>
                <th className="px-2 py-2 text-gray-500 text-left font-medium">{t(lang, 'col_train')}</th>
                <th className="px-1 py-2 text-gray-500 w-16 font-medium text-left">{t(lang, 'col_track')}</th>
                <th className="px-1 py-2 text-gray-500 w-14 font-medium">{t(lang, 'col_arr')}</th>
                <th className="px-1 py-2 text-gray-500 w-14 font-medium">{t(lang, 'col_dep')}</th>
                <th className="px-2 py-2 text-gray-500 text-left font-medium">{t(lang, 'col_last')}</th>
                <th className="px-2 py-2 text-gray-500 text-left font-medium">{t(lang, 'col_to')}</th>
                <th className="px-1 py-2 text-gray-600 w-10">{t(lang, 'col_offer')}</th>
                <th className="px-1 py-2 text-gray-600 w-8"></th>
                <th className="px-1 py-2 text-gray-600 w-8"></th>
                <th className="px-1 py-2 text-gray-600 w-8"></th>
                <th className="px-1 py-2 text-gray-600 w-8">
                  <button
                    onClick={() => {
                      const doneKeys = sortedTrains
                        .filter(t => isTrainDoneForStation(trainStates[t.id], stationId))
                        .map(t => t.id)
                      if (activeOnTop && hideCompleted) {
                        setHiddenTrains(prev => {
                          const next = new Set(prev)
                          doneKeys.forEach(k => next.add(k))
                          return next
                        })
                      } else {
                        setCollapsedTrains(prev => {
                          const next = new Set(prev)
                          doneKeys.forEach(k => next.add(k))
                          return next
                        })
                      }
                      // With "Active on top" sorting, collapsing/hiding the done trains pushes the
                      // first active train further up the (now shorter) list — bring it into view.
                      // If there are no active trains at all, fall back to the first undone train.
                      if (activeOnTop) {
                        const targetKey = activeTrainKeys.length > 0
                          ? activeTrainKeys[0]
                          : sortedTrains.find(t => !doneKeys.includes(t.id))?.id
                        if (targetKey) {
                          setTimeout(() => {
                            const el = document.getElementById(`train-row-${targetKey}`)
                            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                          }, 50)
                        }
                      }
                    }}
                    title={t(lang, 'collapse_done')}
                    className="flex items-center justify-center w-8 h-6 rounded text-gray-600 hover:text-gray-300 hover:bg-gray-700 transition-colors mx-auto"
                  >
                    <ListCollapse className="w-3.5 h-3.5" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleTrains.length === 0 && (
                <tr><td colSpan={14} className="text-center text-gray-600 py-8">—</td></tr>
              )}
              {visibleTrains.map(train => {
                const isCollapsed = collapsedTrains.has(train.id)
                const ts = trainStates[train.id]
                const activeIdx = activeTrainKeys.indexOf(train.id)
                const isInActiveGroup = activeIdx >= 0
                return (
                  <TrainRow
                    key={train.id}
                    train={train}
                    ts={ts}
                    stationId={stationId}
                    stations={layout.stations}
                    infoBoxes={infoBoxes}
                    emit={emit}
                    lang={lang}
                    shortcutMap={shortcutMap}
                    stationRouteBlocks={routeBlocks[stationId] || {}}
                    onHighlight={highlightTrainInTimetables}
                    highlightedTrainId={highlightedTrainId}
                    collapsed={isCollapsed}
                    onToggleCollapse={() => {
                      const isCurrentlyCollapsed = collapsedTrains.has(train.id)
                      setCollapsedTrains(prev => {
                        const next = new Set(prev)
                        if (next.has(train.id)) next.delete(train.id)
                        else next.add(train.id)
                        return next
                      })
                      // Track manual expansion so auto-collapse doesn't immediately re-collapse
                      if (isCurrentlyCollapsed) {
                        setManuallyExpanded(prev => new Set(prev).add(train.id))
                      } else {
                        setManuallyExpanded(prev => { const s = new Set(prev); s.delete(train.id); return s })
                      }
                    }}
                    assignmentMap={assignmentMap}
                    showAssignments={showAssignments}
                    defaultAlertSound={defaultAlertSound}
                    activeOnTop={activeOnTop}
                    isFirstActive={isInActiveGroup && activeIdx === 0}
                    isLastActive={isInActiveGroup && activeIdx === activeTrainKeys.length - 1}
                    onMoveUp={() => handleMoveActive(train.id, 'up')}
                    onMoveDown={() => handleMoveActive(train.id, 'down')}
                    departedDelimiter={departedDelimiter}
                    isLastDelimiterTrain={train.id === lastDelimiterTrainId}
                    autoTrainAssignment={autoTrainAssignment}
                  />
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Digital Train Log (resizable) ───────────────────────────────────── */}
      <LogPanel lang={lang} logTab={logTab} setLogTab={setLogTab} logOpen={logOpen} setLogOpen={setLogOpen} localLog={localLog} globalLog={globalLog} stations={layout?.stations || {}} />

      {/* ── Extra Train Modal ───────────────────────────────────────────────── */}
      {showExtraTrain && (
        <ExtraTrainModal
          stationId={stationId}
          emit={emit}
          lang={lang}
          onClose={() => setShowExtraTrain(false)}
        />
      )}

      {/* ── Messaging Modal ──────────────────────────────────────────────────── */}
      {showMessaging && (
        <MessagingModal
          stationId={stationId}
          stationName={station.name}
          messages={stationMessages}
          allStations={layout.stations}
          onSend={handleSendMessage}
          onClose={handleCloseMessaging}
          preselect={msgPreselect}
          lang={lang}
        />
      )}

      {/* ── Floating offer alert for incoming offers ─────────────────────────── */}
      {incomingOffers.length > 0 && (
        <div className="fixed bottom-6 left-6 z-50 flex flex-col gap-2 pointer-events-none">
          {incomingOffers.map(tk => {
            const vis = offerVisibility[tk] || 'below'
            if (vis === 'visible') return null // row is on screen, no badge needed
            const ts = trainStates[tk]
            const arrow = vis === 'above' ? '↑' : '↓'
            return (
              <div
                key={tk}
                onClick={() => {
                  // Remove alert
                  setIncomingOffers(prev => prev.filter(k => k !== tk))
                  // Expand row if collapsed
                  setCollapsedTrains(prev => { const s = new Set(prev); s.delete(tk); return s })
                  setManuallyExpanded(prev => new Set(prev).add(tk))
                  // Scroll to row
                  setTimeout(() => {
                    const el = document.getElementById(`train-row-${tk}`)
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                  }, 50)
                }}
                className="pointer-events-auto flex items-center gap-3 bg-yellow-500 text-gray-900 rounded-xl px-4 py-3 shadow-2xl animate-pulse cursor-pointer hover:bg-yellow-400 transition-colors"
              >
                <span className="text-2xl font-bold">{arrow}</span>
                <div>
                  <div className="font-bold text-sm">{ts?.trainId || tk}</div>
                  <div className="text-xs opacity-80">{t(lang, 'incoming_offer_alert')}</div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── About Modal ───────────────────────────────────────────────────────── */}
      {showAbout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowAbout(false)}>
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-xs w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-4">
              <Info className="w-5 h-5 text-gray-400" />
              <h2 className="text-gray-100 font-semibold text-lg">{t(lang, 'about_title')}</h2>
            </div>
            <p className="text-gray-300 text-sm mb-1">
              {t(lang, 'about_text').split(/(\{brand\})/).map((part, i) => (
                part === '{brand}'
                  ? <a key={i} href="https://www.modulybrno.cz/" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">Moduly Brno</a>
                  : part
              ))}
            </p>
            <p className="text-gray-500 text-sm">{t(lang, 'about_version')}: v26-12-11</p>
            <button
              onClick={() => setShowAbout(false)}
              className="mt-5 w-full bg-blue-700 hover:bg-blue-600 text-white rounded-lg py-2 text-sm font-medium transition-colors"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
