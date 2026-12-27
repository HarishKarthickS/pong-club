import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Direction, Player, RoomState, WinningScore } from '../../shared/protocol.js';
import GameCanvas from './GameCanvas';
import { usePaddleControls } from './usePaddleControls';
import { useRoom } from './useRoom';
import { useTheme } from './useTheme';

export default function App() {
  const session = useRoom();
  const { theme, toggleTheme } = useTheme();
  const help = useRef<HTMLDialogElement>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="/" aria-label="Pong Club home">
          <span className="brand-mark" aria-hidden="true"><i /><b /><i /></span>
          PONG<span className="brand-club">CLUB</span><span className="brand-dot">®</span>
        </a>
        <span className="header-note"><i /> GOOD GAMES. BETTER COMPANY.</span>
        <div className="header-actions">
          <button className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} aria-pressed={theme === 'dark'} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              {theme === 'dark' ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>
                : <path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 8.5 8.5 0 1 0 20.5 14Z" />}
            </svg><span className="theme-label">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
          <button className="text-button" onClick={() => { setHelpOpen(true); help.current?.showModal(); }}>How to play <span aria-hidden="true">↗</span></button>
        </div>
      </header>

      {session.room && session.player
        ? <RoomView {...session} room={session.room} player={session.player} controlsEnabled={!helpOpen} />
        : <Welcome connected={session.connected} busy={session.busy} error={session.error} join={session.join} />}

      <footer className="site-footer"><span>PONG CLUB <b>©</b> THE ORIGINAL GOOD TIME.</span><span>Built for one more game.</span><span role="status" className={session.connected ? 'connection online' : 'connection'}>
        <i />{session.connected ? 'Connected to the club' : 'Connecting to the club…'}
      </span></footer>

      <dialog ref={help} className="help-dialog" aria-labelledby="help-title" onClose={() => setHelpOpen(false)}>
        <button className="dialog-close text-button" aria-label="Close instructions" onClick={() => help.current?.close()}>✕</button>
        <span className="eyebrow">THE HOUSE RULES</span><h2 id="help-title">SIMPLE GAME.<br /><em>ENDLESS REMATCHES.</em></h2>
        <ol><li>Create a room and share its invite, or join with a six-character code.</li>
          <li>Both players select “I’m ready” to start a new game.</li>
          <li>Hold <kbd>W</kbd> / <kbd>S</kbd> or <kbd>↑</kbd> / <kbd>↓</kbd> to move your paddle. Touch controls work too.</li>
          <li>Send the ball past your opponent to score. Edge hits change the angle. Reach the room’s point target to win.</li></ol>
        <p>After the final point, both players can choose a rematch in the same room.</p>
        <button className="primary" onClick={() => help.current?.close()}>Let’s play <span aria-hidden="true">→</span></button>
      </dialog>
    </div>
  );
}

interface WelcomeProps {
  connected: boolean;
  busy: boolean;
  error: string;
  join: (mode: 'create' | 'join', name: string, code: string, winningScore: WinningScore) => Promise<void>;
}

function Welcome({ connected, busy, error, join }: WelcomeProps) {
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const invite = new URLSearchParams(window.location.search).get('room') ?? '';
  const [mode, setMode] = useState<'create' | 'join'>(invite ? 'join' : 'create');
  const [winningScore, setWinningScore] = useState<WinningScore>(7);
  const [code, setCode] = useState(invite.toUpperCase().slice(0, 6));
  const [name, setName] = useState(() => {
    try { return sessionStorage.getItem('pong-name') ?? ''; } catch { return ''; }
  });
  const entryCard = useRef<HTMLElement>(null);
  const chooseMode = (next: 'create' | 'join') => {
    setMode(next);
    entryCard.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    try { sessionStorage.setItem('pong-name', name.trim()); } catch { /* Storage is optional. */ }
    void join(mode, name.trim(), code, winningScore);
  };

  return <main className="welcome">
    <section className="hero">
      <div className="hero-kicker"><span className="edition-tag">THE MULTIPLAYER ORIGINAL</span><span className="eyebrow">A FRIENDLY RIVALRY AWAITS</span></div>
      <h1>ONE MORE<br /><em>RALLY.</em><span className="hero-asterisk" aria-hidden="true">✳</span></h1>
      <p className="hero-description">A spare minute. A worthy rival. A game that never gets old. Pull up a paddle and make the next point yours.</p>
      <div className="hero-proof"><span><svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="7" cy="6" r="3" /><path d="M1 17v-2a6 6 0 0 1 12 0v2M14 3a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5" /></svg>Two players</span><span>No sign-up</span><span>All good fun</span></div>
      <div className="hero-actions"><button className="primary" onClick={() => chooseMode('create')}>Find your table <span aria-hidden="true">↗</span></button><button className="text-button" onClick={() => chooseMode('join')}>Have a room code? Join in →</button></div>
      <div className="hero-court" aria-hidden="true">
        <div className="preview-topline"><span><i /> YOUR NEXT GOOD GAME</span><span>01 / THE CLASSIC</span></div>
        <div className="court-art"><div className="art-line" /><div className="art-circle" /><div className="preview-score"><b>00</b><span>VS</span><b>00</b></div><div className="art-paddle one" /><div className="art-paddle two" /><div className="art-ball" /><span className="art-you">YOUR SIDE</span><span className="art-them">A WORTHY RIVAL</span></div>
        <div className="court-caption bottom"><span>SIMPLE RULES. ENDLESS REMATCHES.</span><span>KEEP IT FRIENDLY ↗</span></div>
      </div>
    </section>

    <section ref={entryCard} className="entry-card" aria-labelledby="entry-title">
      <div className="card-number"><span className="eyebrow">PULL UP A PADDLE</span><span className={connected ? 'card-availability available' : 'card-availability'}><i />{connected ? 'TABLES OPEN' : 'CONNECTING'}</span></div>
      <h2 id="entry-title">LET’S PLAY<span>.</span></h2><p>Good company is one room away.</p>
      <div className="mode-tabs" role="group" aria-label="Choose how to play">
        <button className={mode === 'create' ? 'selected' : ''} aria-pressed={mode === 'create'} onClick={() => setMode('create')}><span aria-hidden="true">＋</span> Create a room</button>
        <button className={mode === 'join' ? 'selected' : ''} aria-pressed={mode === 'join'} onClick={() => setMode('join')}><span aria-hidden="true">↗</span> Join a room</button>
      </div>
      <form onSubmit={submit}>
        <label htmlFor="player-name">PLAYER NAME <span>Make a name for yourself.</span></label>
        <div className="input-shell"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></svg><input id="player-name" autoComplete="nickname" placeholder="Your name goes here" maxLength={20} required value={name} onChange={event => setName(event.target.value)} /></div>
        {mode === 'join' ? <div className="code-field"><label htmlFor="room-code">ROOM CODE <span>Six characters. One good match.</span></label>
          <input id="room-code" className="code-input" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="A1B2C3" pattern="[A-Fa-f0-9]{6}" maxLength={6} required value={code} onChange={event => setCode(event.target.value.toUpperCase())} />
        </div> : <fieldset className="match-format" disabled={busy}>
          <legend>FIRST TO</legend>
          <div className="format-options">{([5, 7, 11] as const).map(points =>
            <label key={points} className={winningScore === points ? 'selected' : ''}>
              <input type="radio" name="winning-score" value={points} checked={winningScore === points} onChange={() => setWinningScore(points)} />
              <span>{points} points</span>
            </label>
          )}</div>
        </fieldset>}
        {error && <p className="error-message" role="alert">{error}</p>}
        <button className="primary" disabled={!connected || busy || !name.trim()} type="submit">{busy ? 'Pulling up a chair…' : !connected ? 'Connecting…' : mode === 'create' ? 'Create my room' : 'Join the table'}<span aria-hidden="true">→</span></button>
      </form>
      <div className="card-footnote"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="m5 10 3 3 7-7" /></svg>No downloads. No sign-ups. Just a good game.</div>
      <div className="quick-controls"><span>QUICK CONTROLS</span><div><kbd>W</kbd><kbd>S</kbd><small>or</small><kbd>↑</kbd><kbd>↓</kbd><small>to move</small></div></div>
    </section>

    <section className="welcome-steps" aria-label="Three steps to play">
      <div><span>01</span><p>MAKE A LITTLE SPACE.<small>Create your own private table.</small></p><span className="step-icon" aria-hidden="true">＋</span></div>
      <div><span>02</span><p>BRING YOUR PERSON.<small>One invite. A worthy opponent.</small></p><span className="step-icon" aria-hidden="true">↗</span></div>
      <div><span>03</span><p>LET THE RIVALRY BEGIN.<small>Ready up. Find your rally rhythm.</small></p><span className="step-icon" aria-hidden="true">✳</span></div>
    </section>
  </main>;
}

interface RoomProps {
  room: RoomState;
  player: Player;
  connected: boolean;
  busy: boolean;
  error: string;
  controlsEnabled: boolean;
  ready: () => Promise<void>;
  leave: () => Promise<void>;
}

function RoomView({ room, player, connected, busy, error, controlsEnabled, ready, leave }: RoomProps) {
  const playing = room.phase === 'playing';
  const finished = room.phase === 'finished';
  const winnerName = room.winner ? room.players[room.winner]?.name : undefined;
  const scoreText = room.game.score.left + ' to ' + room.game.score.right;
  const serveTowardsYou = room.game.serve.direction === (player === 'left' ? -1 : 1);
  const serving = playing && room.game.serve.remaining > 0;
  const matchPoint = playing && Math.max(room.game.score.left, room.game.score.right) === room.winningScore - 1;
  const control = usePaddleControls(playing && connected && controlsEnabled);
  const [copyStatus, setCopyStatus] = useState('');
  const [copied, setCopied] = useState<'code' | 'invite' | null>(null);
  const [copyFallback, setCopyFallback] = useState('');
  const [focusError, setFocusError] = useState('');
  const [focused, setFocused] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const courtSection = useRef<HTMLElement>(null);
  const matchStatus = useRef<HTMLDivElement>(null);
  const moveFocusOnStart = useRef(false);
  const bothPresent = !!room.players.left && !!room.players.right;
  const myReady = room.players[player]?.ready;
  const rival = room.players[player === 'left' ? 'right' : 'left'];
  const readyLabel = finished
    ? myReady ? 'Cancel rematch' : 'Rematch'
    : myReady ? 'Cancel ready' : 'I’m ready';

  useEffect(() => () => clearTimeout(copyTimer.current), []);
  useEffect(() => {
    const onFullscreen = () => setFocused(!!document.fullscreenElement && document.fullscreenElement === courtSection.current);
    onFullscreen();
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => document.removeEventListener('fullscreenchange', onFullscreen);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => {
    if (playing && moveFocusOnStart.current) {
      matchStatus.current?.focus({ preventScroll: true });
      moveFocusOnStart.current = false;
    }
    if (playing && window.matchMedia('(max-width: 800px)').matches) {
      courtSection.current?.scrollIntoView({ block: 'start' });
    }
  }, [playing]);

  const copyRoom = async (kind: 'code' | 'invite') => {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('room', room.code);
    const text = kind === 'code' ? room.code : url.toString();
    clearTimeout(copyTimer.current);
    setCopyFallback('');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setCopyStatus(kind === 'code' ? 'Room code copied.' : 'Invite link copied.');
      copyTimer.current = setTimeout(() => { setCopied(null); setCopyStatus(''); }, 2500);
    } catch {
      setCopied(null);
      setCopyStatus('Select and copy the text below:');
      setCopyFallback(text);
    }
  };

  const focusCourt = async () => {
    try {
      setFocusError('');
      if (document.fullscreenElement) await document.exitFullscreen();
      else await courtSection.current?.requestFullscreen();
    } catch { setFocusError('Your browser couldn’t open fullscreen. You can keep playing here.'); }
  };

  return <main className="room-view">
    <div className="room-toolbar"><button className="text-button leave-button" disabled={busy} onClick={() => void leave()}>← Leave room</button>
      <span className="eyebrow">{finished ? 'MATCH COMPLETE' : playing ? 'LIVE MATCH' : 'PRIVATE ROOM'}</span><div className="room-tools">
        {document.fullscreenEnabled && <button className="focus-button toolbar-focus" aria-label="Focus court" title="Open the court in fullscreen" onClick={() => void focusCourt()}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M7 2H2v5m11-5h5v5M2 13v5h5m11-5v5h-5" /></svg><span>Focus court</span></button>}
        <span className="room-code-label"><i /> ROOM <strong>{room.code}</strong></span></div></div>
    <div className="room-heading"><div><span className="eyebrow">{'FIRST TO ' + room.winningScore}</span><h1>{finished ? 'THAT’S THE MATCH.' : playing ? 'LET IT RALLY.' : 'THE TABLE IS YOURS.'}</h1></div>
      <div className="share-actions"><div className="share-buttons">
        <button className="outline-button" onClick={() => void copyRoom('code')}>{copied === 'code' ? 'Code copied' : 'Copy code'} <span aria-hidden="true">{copied === 'code' ? '✓' : '⧉'}</span></button>
        <button className="outline-button" onClick={() => void copyRoom('invite')}>{copied === 'invite' ? 'Invite copied' : 'Copy invite'} <span aria-hidden="true">{copied === 'invite' ? '✓' : '↗'}</span></button>
      </div><p className="share-feedback" role="status">{copyStatus}</p>
        {copyFallback && <input className="copy-fallback" aria-label="Text to copy manually" readOnly value={copyFallback} onFocus={event => event.currentTarget.select()} />}
      </div></div>

    <div className="match-layout">
      <section ref={courtSection} className="court-section" aria-label="Pong match">
        <div ref={matchStatus} className="scoreboard" role="group" tabIndex={-1} aria-label="Match scoreboard">
          <div className={player === 'left' ? 'score-player yours' : 'score-player'}><span><i className="player-dot" />{room.players.left?.name ?? 'Open seat'}<small>{player === 'left' ? 'YOUR PADDLE' : 'LEFT PADDLE'}</small></span><strong>{String(room.game.score.left).padStart(2, '0')}</strong></div>
          <span className="score-divider"><i className={playing ? 'live-dot' : 'idle-dot'} />{finished ? 'FINAL SCORE' : matchPoint ? 'MATCH POINT' : playing ? 'LIVE MATCH' : 'LOBBY'}<b aria-hidden="true">:</b></span>
          <div className={player === 'right' ? 'score-player yours right' : 'score-player right'}><span><i className="player-dot" />{room.players.right?.name ?? 'Open seat'}<small>{player === 'right' ? 'YOUR PADDLE' : 'RIGHT PADDLE'}</small></span><strong>{String(room.game.score.right).padStart(2, '0')}</strong></div>
        </div>
        <p className="sr-only" role="status" aria-atomic="true">
          {finished ? winnerName + ' won. Final score ' + scoreText + '.'
            : playing ? 'Score ' + scoreText + '.' + (matchPoint ? ' Match point.' : '') + (serving ? (serveTowardsYou ? ' Serve to you.' : ' Serve to your opponent.') : '') : ''}
        </p>
        <div className="court-wrap">
          <GameCanvas room={room} player={player} />
          {finished && <div className="court-overlay result-overlay">
            <span className="eyebrow">FINAL SCORE</span>
            <h2>{room.winner === player ? 'YOU WIN.' : 'GOOD GAME.'}</h2>
            <p>{winnerName} won the match.</p>
          </div>}
          {!playing && !finished && <div className="court-overlay"><span className="lobby-emblem" aria-hidden="true"><i /><b /><i /></span><span className="eyebrow">GOOD GAMES START WITH GOOD COMPANY</span><h2>{bothPresent ? 'LET’S MAKE IT A MATCH.' : 'SAVE A SEAT FOR YOUR RIVAL.'}</h2><p>{bothPresent ? 'You’re both here. Ready up and make the first point count.' : 'Send an invite. Bring a friend. The next rally is waiting.'}</p><span className="waiting-indicator"><i />{bothPresent ? 'Ready when you both are' : 'Waiting for your second player'}</span></div>}
          {serving && <div className="serve-indicator" aria-hidden="true">{serveTowardsYou ? "Serve to you" : "Serve to opponent"} <strong>{Math.ceil(room.game.serve.remaining)}</strong></div>}
        </div>
        <div className="court-bottom"><span><i className="your-paddle" /> YOUR PADDLE IS ON THE {player.toUpperCase()}</span>{focused && <button className="focus-button" onClick={() => void focusCourt()}>↙ Exit fullscreen</button>}<span className="court-sync">{playing ? 'LIVE & IN SYNC' : 'FIRST TO ' + room.winningScore} <i className="live-dot" /></span></div>
        {error && <p className="error-message" role="alert">{error}</p>}
        {focusError && <p className="focus-error" role="status">{focusError}</p>}
        {!playing && <div className="court-ready">
          <div role="status">
            <strong>{finished ? 'Play again?' : bothPresent ? 'Ready to serve?' : 'Waiting for an opponent'}</strong>
            <p>{myReady ? 'Waiting for your opponent.'
              : rival?.ready ? 'Your opponent is ready.'
              : finished ? 'Both players must choose a rematch.'
              : bothPresent ? 'Both players must be ready.'
              : 'Share the invite so a friend can join.'}</p>
          </div>
          <button className={myReady ? 'outline-button' : 'primary'} disabled={!connected || busy || !bothPresent}
            onClick={event => {
              moveFocusOnStart.current = event.currentTarget === document.activeElement && !myReady;
              void ready();
            }}>
            {busy ? 'One moment…' : readyLabel}
          </button>
        </div>}
        {playing && <div className="touch-controls" aria-label="Paddle controls">
          {([-1, 1] as Direction[]).map(direction => <button key={direction} disabled={!connected || !controlsEnabled} aria-label={direction === -1 ? 'Move paddle up' : 'Move paddle down'}
            onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); control(direction); }}
            onPointerUp={() => control(0)} onPointerCancel={() => control(0)} onLostPointerCapture={() => control(0)}
            onKeyDown={event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); control(direction); } }}
            onKeyUp={event => { if (event.key === ' ' || event.key === 'Enter') control(0); }} onBlur={() => control(0)}>
            {direction === -1 ? '↑' : '↓'}<span>{direction === -1 ? 'UP' : 'DOWN'}</span></button>)}
        </div>}
      </section>

      <aside className="room-panel">
        <div className="panel-heading"><span className="eyebrow">THE LINEUP</span><span><i />{bothPresent ? '2' : '1'} / 2 PLAYERS</span></div>
        <div className="players-list">{(['left', 'right'] as const).map((side, index) => <div key={side} className={`player-seat ${side === player ? 'own-seat' : ''} ${!room.players[side] ? 'empty-seat' : ''}`}>
          <span className="seat-avatar">{room.players[side]?.name.slice(0, 1).toUpperCase() || '+'}</span>
          <div><strong>{room.players[side]?.name || 'A seat for your rival'}{side === player && <small>YOU</small>}</strong><span>{!room.players[side] ? 'Send them the invite' : playing ? `${side === 'left' ? 'Left' : 'Right'} paddle` : room.players[side]?.ready ? 'Ready' : finished ? 'Finished match' : 'Getting settled'}</span></div>
          <span className={room.players[side]?.ready ? 'seat-status ready' : 'seat-status'}>{room.players[side]?.ready ? '✓' : `0${index + 1}`}</span>
        </div>)}</div>
        <div className="match-rule"><span>WIN CONDITION</span><strong>First to {room.winningScore}</strong></div>
        <div className="controls-guide"><span className="eyebrow">YOUR MOVES</span><div><span>Move up</span><span><kbd>W</kbd><small>or</small><kbd>↑</kbd></span></div><div><span>Move down</span><span><kbd>S</kbd><small>or</small><kbd>↓</kbd></span></div><p>Hold a key. Own your side of the table.</p></div>
      </aside>
    </div>
    <p className="room-footnote"><span>Keep it competitive.</span><span className="footnote-signoff"><em>Keep it friendly.</em><svg className="footnote-star" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M12 2v20M2 12h20M5 5l14 14M5 19 19 5" /></svg></span></p>
  </main>;
}
