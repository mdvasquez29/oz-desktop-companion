import OzSpeechBubble from './OzSpeechBubble.jsx'
import './OzCharacter.css'

const ozImages = {
  idle: './oz/idle.png',
  thinking: './oz/thinking.png',
  happy: './oz/happy.png',
  concerned: './oz/concerned.png',
  angry: './oz/angry.png',
  sleeping: './oz/sleeping.png',
}

const moodToState = {
  focused: 'thinking',
  proud: 'happy',
  ready: 'idle',
}

export default function OzCharacter({
  state,
  mood,
  message,
  onClick,
  compact = false,
  bubbleExpanded = false,
  onBubbleToggle,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onAnimationEnd,
  dragging = false,
}) {
  const visualStates = {
    greeting: 'idle',
    reminder: 'happy',
    dance: 'happy',
    nervous: 'concerned',
    cool: 'happy',
    shy: 'idle',
    tired: 'concerned',
    surprised: 'happy',
    proud: 'happy',
    playful: 'happy',
    focused: 'thinking',
    embarrassed: 'concerned',
    awake: 'idle',
    hug: 'happy',
    confused: 'thinking',
    grounded: 'idle',
    sprout: 'happy',
    reflective: 'thinking',
    release: 'idle',
    grow: 'happy',
  }
  const resolvedState = ozImages[state] ? state : visualStates[state] || moodToState[mood] || 'idle'
  const isButton = typeof onClick === 'function'
  const body = (
    <span className="oz-companion-animation-layer">
      <span className="oz-companion-sparkle oz-companion-sparkle--one" aria-hidden="true" />
      <span className="oz-companion-sparkle oz-companion-sparkle--two" aria-hidden="true" />
      <img
        src={ozImages[resolvedState]}
        alt={`Oz is ${resolvedState}`}
        className="oz-companion-body"
        draggable="false"
      />
      {state === 'awake' && <span className="oz-awake-sparkle" aria-hidden="true">✦</span>}
      {state === 'hug' && <span className="oz-companion-accessory oz-companion-accessory--hug" aria-hidden="true">♥</span>}
      <span className="oz-companion-shadow" aria-hidden="true" />
    </span>
  )

  return (
    <div className={`oz-companion oz-companion--${resolvedState} oz-companion-action--${state || resolvedState}${compact ? ' oz-companion--compact' : ''}${dragging ? ' oz-companion--dragging' : ''}`} onAnimationEnd={onAnimationEnd}>
      <OzSpeechBubble state={resolvedState} expanded={bubbleExpanded} onToggle={onBubbleToggle}>
        {message}
      </OzSpeechBubble>
      {isButton ? (
        <button
          className="oz-companion-character"
          type="button"
          onClick={onClick}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          aria-label="Open Oz chat"
        >
          {body}
        </button>
      ) : (
        <div className="oz-companion-character">{body}</div>
      )}
    </div>
  )
}
