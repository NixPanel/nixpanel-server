import { useEffect, useRef, useState } from 'react'
import { Terminal as TerminalIcon, Maximize2, Minimize2, X, RefreshCw } from 'lucide-react'
import { Terminal as XTerm } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import '@xterm/xterm/css/xterm.css'
export default function Terminal() {
  const termRef = useRef(null)
  const xtermRef = useRef(null)
  const fitAddonRef = useRef(null)
  const wsRef = useRef(null)
  const [connected, setConnected] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [error, setError] = useState(null)
  const token = localStorage.getItem('accessToken')

  const connect = () => {
    if (wsRef.current) {
      wsRef.current.close()
    }

    const term = xtermRef.current
    if (!term) return

    term.clear()
    setError(null)
    setConnected(false)

    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const wsHost = window.location.hostname
    const wsPort = window.location.port || (window.location.protocol === 'https:' ? '443' : '80')
    const wsUrl = `${wsProto}//${wsHost}:${wsPort}/ws/terminal?token=${encodeURIComponent(token)}`

    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onopen = () => {
      setConnected(true)
      // Send initial size
      const fitAddon = fitAddonRef.current
      if (fitAddon) {
        fitAddon.fit()
        ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }))
      }
    }

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)
        if (msg.type === 'output') {
          term.write(msg.data)
        } else if (msg.type === 'error') {
          term.writeln(`\r\n\x1b[31m${msg.message}\x1b[0m\r\n`)
          setError(msg.message)
        }
      } catch {
        term.write(e.data)
      }
    }

    ws.onerror = () => {
      setError('WebSocket connection failed')
      setConnected(false)
    }

    ws.onclose = (e) => {
      setConnected(false)
      if (e.code !== 1000) {
        term.writeln('\r\n\x1b[33m[Connection closed]\x1b[0m\r\n')
      }
    }
  }

  useEffect(() => {
    const term = new XTerm({
      theme: {
        background: '#0d1117',
        foreground: '#c9d1d9',
        cursor: '#58a6ff',
        selectionBackground: '#264f78',
        black: '#484f58',
        red: '#ff7b72',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#b1bac4',
        brightBlack: '#6e7681',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#56d4dd',
        brightWhite: '#f0f6fc',
      },
      fontFamily: '"Cascadia Code", "Fira Code", "JetBrains Mono", monospace',
      fontSize: 13,
      lineHeight: 1.4,
      cursorBlink: true,
      cursorStyle: 'bar',
      scrollback: 5000,
      allowTransparency: false,
    })

    const fitAddon = new FitAddon()
    const webLinksAddon = new WebLinksAddon()
    term.loadAddon(fitAddon)
    term.loadAddon(webLinksAddon)
    fitAddonRef.current = fitAddon

    term.open(termRef.current)
    fitAddon.fit()
    xtermRef.current = term

    term.onData(data => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'input', data }))
      }
    })

    term.onResize(({ cols, rows }) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'resize', cols, rows }))
      }
    })

    const handleResize = () => fitAddon.fit()
    window.addEventListener('resize', handleResize)

    // Connect after terminal is ready
    setTimeout(() => connect(), 100)

    return () => {
      window.removeEventListener('resize', handleResize)
      wsRef.current?.close()
      term.dispose()
    }
  }, [])

  useEffect(() => {
    if (fitAddonRef.current) {
      setTimeout(() => fitAddonRef.current.fit(), 100)
    }
  }, [fullscreen])

  const disconnect = () => {
    wsRef.current?.close(1000, 'User disconnect')
    setConnected(false)
  }

  return (
    <div className={`flex flex-col ${fullscreen ? 'fixed inset-0 z-50 bg-gray-900' : 'h-full'}`}>
      {/* Toolbar */}
      <div className={`flex items-center justify-between px-4 py-2 ${fullscreen ? 'bg-gray-800' : 'bg-gray-900 rounded-t-xl'}`}>
        <div className="flex items-center gap-3">
          <TerminalIcon size={16} className="text-green-400" />
          <span className="text-sm font-medium text-gray-200">Root Terminal</span>
          <div className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`} />
            <span className="text-xs text-gray-400">{connected ? 'Connected' : 'Disconnected'}</span>
          </div>
          {error && <span className="text-xs text-red-400">{error}</span>}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={connect}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
            title="Reconnect"
          >
            <RefreshCw size={14} />
          </button>
          <button
            onClick={() => setFullscreen(f => !f)}
            className="p-1.5 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          {connected && (
            <button
              onClick={disconnect}
              className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-gray-700 rounded transition-colors"
              title="Disconnect"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Terminal */}
      <div
        ref={termRef}
        className={`flex-1 ${fullscreen ? '' : 'rounded-b-xl overflow-hidden'}`}
        style={{
          background: '#0d1117',
          minHeight: fullscreen ? undefined : '500px',
          padding: '8px',
        }}
      />
    </div>
  )
}
