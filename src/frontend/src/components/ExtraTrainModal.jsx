import React, { useState, useRef, useEffect } from 'react'
import { t } from '../i18n'
import { X } from 'lucide-react'

export default function ExtraTrainModal({ stationId, emit, lang, onClose }) {
  const [trainId, setTrainId] = useState('')
  const inputRef = useRef(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  function handleSubmit(e) {
    e.preventDefault()
    if (!trainId.trim()) return
    emit('train:addExtra', { stationId, trainData: { trainId: trainId.trim() } })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-xs w-full space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-emerald-400">{t(lang, 'extra_train_title')}</h3>
          <button onClick={onClose}><X className="w-5 h-5 text-gray-400 hover:text-gray-200" /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-gray-400 mb-1">{t(lang, 'extra_train_id')}</label>
            <input
              ref={inputRef}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-lg font-bold text-gray-100 focus:outline-none focus:border-emerald-500 text-center tracking-widest"
              value={trainId}
              onChange={e => setTrainId(e.target.value)}
              placeholder={t(lang, 'extra_train_id')}
              required
            />
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg bg-gray-800 text-gray-300 text-sm">{t(lang, 'cancel_btn')}</button>
            <button type="submit" className="flex-1 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-semibold">{t(lang, 'extra_train_add')}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

