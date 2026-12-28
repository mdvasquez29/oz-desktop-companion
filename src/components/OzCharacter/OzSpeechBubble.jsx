import { Maximize2, Minimize2 } from 'lucide-react'

export default function OzSpeechBubble({ children, state = 'idle', expanded = false, onToggle }) {
  if (!children) return null

  return (
    <div
      className={`oz-companion-bubble oz-companion-bubble--${state}${expanded ? ' oz-companion-bubble--expanded' : ''}`}
      role="status"
      aria-live="polite"
    >
      <span className="oz-companion-bubble-text">{children}</span>
      {onToggle && (
        <button
          className="oz-companion-bubble-toggle"
          type="button"
          onClick={onToggle}
          aria-label={expanded ? 'Make Oz speech bubble smaller' : 'Expand Oz speech bubble'}
          title={expanded ? 'Make smaller' : 'Read full reply'}
        >
          {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      )}
    </div>
  )
}
