import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { api, type SafeInfo } from '@/lib/api'

export function ReceiveScreen() {
  const [safe, setSafe] = useState<SafeInfo | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    api.getSafe().then(setSafe).catch(() => {})
  }, [])

  const copy = async () => {
    if (!safe) return
    try {
      await navigator.clipboard.writeText(safe.address)
    } catch {
      // Fallback für unsichere Verbindung (http im WLAN)
      const t = document.createElement('textarea')
      t.value = safe.address
      document.body.appendChild(t)
      t.select()
      document.execCommand('copy')
      t.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-col items-center gap-5 px-5 py-6">
      <div className="rounded-[20px] bg-white p-4">
        {safe ? <QRCodeSVG value={safe.address} size={200} /> : <div className="size-[200px]" />}
      </div>
      <p className="break-all text-center font-mono text-lg">{safe?.address ?? '…'}</p>
      <button
        onClick={copy}
        disabled={!safe}
        className="min-h-12 rounded-[14px] bg-surface px-6 text-[15px] font-medium active:scale-[0.97] transition-[scale] disabled:opacity-50"
      >
        {copied ? 'Kopiert' : 'Kopieren'}
      </button>
      <p className="text-center text-sm text-muted-2">Nur USDC auf Avalanche Fuji senden</p>
    </div>
  )
}
