import React, { useCallback, useEffect, useRef, useState } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, Volume2, VolumeX, Zap, Trophy, Timer } from "lucide-react";
import "./App.css";

const ROUND_SECONDS = 60;

function App() {
  const [photo, setPhoto] = useState("/friend.jpg");
  const [name, setName] = useState("YOUR FRIEND");
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("pyf-best") || 0));
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [status, setStatus] = useState("ready"); // ready | playing | ended
  const [combo, setCombo] = useState(0);
  const [muted, setMuted] = useState(false);
  const [impact, setImpact] = useState(0);
  const [floating, setFloating] = useState([]);
  const [flash, setFlash] = useState(false);
  const audioRef = useRef(null);
  const fileRef = useRef(null);
  const hitId = useRef(0);
  const comboTimer = useRef(null);

  const playSound = useCallback((kind = "hit") => {
    if (muted) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!audioRef.current) audioRef.current = new AudioContext();
      const ctx = audioRef.current;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = kind === "start" ? "square" : "sawtooth";
      const start = kind === "start" ? 420 : 115;
      const end = kind === "start" ? 760 : 48;
      osc.frequency.setValueAtTime(start, now);
      osc.frequency.exponentialRampToValueAtTime(end, now + (kind === "start" ? 0.16 : 0.11));
      gain.gain.setValueAtTime(kind === "start" ? 0.12 : 0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } catch {
      // Audio is optional; the game still works if the browser blocks it.
    }
  }, [muted]);

  const startGame = () => {
    setScore(0);
    setCombo(0);
    setTimeLeft(ROUND_SECONDS);
    setFloating([]);
    setStatus("playing");
    playSound("start");
  };

  const endGame = useCallback(() => {
    setStatus("ended");
    setCombo(0);
    setFloating([]);
    setScore(current => {
      setBest(old => {
        const next = Math.max(old, current);
        localStorage.setItem("pyf-best", String(next));
        return next;
      });
      return current;
    });
  }, []);

  useEffect(() => {
    if (status !== "playing") return;
    if (timeLeft <= 0) {
      endGame();
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft(t => t - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [status, timeLeft, endGame]);

  useEffect(() => () => window.clearTimeout(comboTimer.current), []);

  const punch = () => {
    if (status !== "playing") return;
    setScore(s => s + 1);
    setCombo(c => c + 1);
    setImpact(i => i + 1);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 75);
    playSound("hit");

    const id = ++hitId.current;
    const words = ["POW!", "BAM!", "WHAM!", "BONK!", "KAPOW!"];
    const item = {
      id,
      word: words[Math.floor(Math.random() * words.length)],
      left: 25 + Math.random() * 50,
      rotate: -25 + Math.random() * 50
    };
    setFloating(items => [...items.slice(-4), item]);
    window.setTimeout(() => setFloating(items => items.filter(x => x.id !== id)), 650);

    window.clearTimeout(comboTimer.current);
    comboTimer.current = window.setTimeout(() => setCombo(0), 1100);
  };

  const uploadPhoto = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    if (file.size > 8 * 1024 * 1024) {
      alert("Please choose an image smaller than 8 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.readAsDataURL(file);
  };

  const resetGame = () => {
    setStatus("ready");
    setScore(0);
    setCombo(0);
    setTimeLeft(ROUND_SECONDS);
    setFloating([]);
  };

  const timePercent = (timeLeft / ROUND_SECONDS) * 100;

  return (
    <main className={`app-shell ${flash ? "screen-flash" : ""} ${impact % 2 ? "impact-a" : "impact-b"}`}>
      <div className="scanlines" aria-hidden="true" />
      <header className="topbar">
        <div className="brand"><span className="brand-icon">★</span> ARCADE<span className="brand-light">//</span>RUMBLE</div>
        <div className="top-actions">
          <button className="icon-button" onClick={() => setMuted(m => !m)} aria-label={muted ? "Enable sound" : "Mute sound"}>
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <span className="live-tag"><i /> PLAYER 1</span>
        </div>
      </header>

      <section className="hero">
        <p className="eyebrow">THE FRIENDSHIP TESTING SIMULATOR</p>
        <h1>PUNCH YOUR <span>FRIEND</span></h1>
        <p className="subtitle">100% fictional arcade chaos. 0% actual beef.</p>
      </section>

      <section className="game-layout">
        <aside className="side-panel left-panel">
          <div className="panel-heading"><Trophy size={16} /> HIGH SCORE</div>
          <div className="big-stat">{String(best).padStart(3, "0")}</div>
          <div className="stat-caption">PERSONAL BEST</div>
          <div className="panel-divider" />
          <div className="mini-label">HOW TO PLAY</div>
          <ol className="instructions">
            <li>Start the round</li>
            <li>Tap the target</li>
            <li>Build your combo</li>
            <li>Cause cartoon chaos</li>
          </ol>
          <div className="pixel-stamp">INSERT<br />COIN</div>
        </aside>

        <section className="cabinet">
          <div className="cabinet-top">
            <span>ROUND 01</span>
            <span className="cabinet-title">FRIEND FIGHTER</span>
            <span>ARCADE MODE</span>
          </div>
          <div className="hud">
            <div className="hud-block">
              <span className="hud-label">PUNCHES</span>
              <strong>{String(score).padStart(3, "0")}</strong>
            </div>
            <div className="timer-block">
              <span className="hud-label"><Timer size={12} /> TIME LEFT</span>
              <strong className={timeLeft <= 10 && status === "playing" ? "danger" : ""}>{`00:${String(timeLeft).padStart(2, "0")}`}</strong>
              <div className="timer-track"><div style={{ width: `${timePercent}%` }} /></div>
            </div>
            <div className="hud-block align-right">
              <span className="hud-label">COMBO</span>
              <strong className="combo-number">x{combo}</strong>
            </div>
          </div>

          <div className={`arena ${status === "playing" ? "is-playing" : ""}`} onClick={punch} role="button" tabIndex={status === "playing" ? 0 : -1} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") punch(); }} aria-label="Punch target">
            <div className="arena-grid" />
            <div className="arena-glow" />
            <div className="target-wrap">
              <div className="target-shadow" />
              <div className={`target ${impact ? `hit-${impact % 3}` : ""}`}>
                {photo ? <img src={photo} alt="Uploaded friend target" /> : <div className="placeholder-face"><span>😎</span><small>YOUR FRIEND</small></div>}
              </div>
              <div className="target-name">{name}</div>
            </div>
            {floating.map(item => (
              <span key={item.id} className="pow" style={{ left: `${item.left}%`, transform: `rotate(${item.rotate}deg)` }}>{item.word}</span>
            ))}
            {status !== "playing" && (
              <div className="arena-overlay">
                <div className="overlay-card">
                  {status === "ended" ? <><span className="overlay-kicker">ROUND COMPLETE</span><strong>YOU SCORED {score}!</strong><p>{score >= best && score > 0 ? "NEW HIGH SCORE. ABSOLUTE ARCADE LEGEND." : "THE FRIENDSHIP SURVIVED. BARELY."}</p></> : <><span className="overlay-kicker">READY, PLAYER ONE?</span><strong>LET'S RUMBLE</strong><p>Upload a photo, then start the round.</p></>}
                  <button className="start-button" onClick={e => { e.stopPropagation(); startGame(); }}>{status === "ended" ? "PLAY AGAIN" : "START GAME"} <Zap size={16} /></button>
                </div>
              </div>
            )}
            {status === "playing" && <div className="tap-hint">TAP TARGET TO PUNCH!</div>}
          </div>

          <div className="cabinet-bottom">
            <button className="upload-button" onClick={() => fileRef.current?.click()} disabled={status === "playing"}><Camera size={16} /> {photo ? "CHANGE PHOTO" : "UPLOAD FRIEND"}</button>
            <input ref={fileRef} type="file" accept="image/*" onChange={uploadPhoto} hidden />
            <button className="reset-button" onClick={resetGame}><RotateCcw size={15} /> RESET</button>
          </div>
          <p className="cabinet-footnote">CLICK OR TAP THE TARGET DURING THE ROUND · MAX PHOTO SIZE 8 MB</p>
        </section>

        <aside className="side-panel right-panel">
          <div className="panel-heading"><Zap size={16} /> COMBO METER</div>
          <div className="combo-meter"><div style={{ height: `${Math.min(combo * 8, 100)}%` }} /></div>
          <div className="meter-caption">{combo >= 10 ? "UNSTOPPABLE!" : combo >= 5 ? "HEATING UP!" : "BUILD YOUR COMBO"}</div>
          <div className="panel-divider" />
          <div className="mini-label">ROUND RULES</div>
          <p className="rules-copy">You have <b>60 seconds</b>. Keep tapping to stack points. Miss the rhythm and your combo resets.</p>
          <div className="pixel-burst">★<br />★ ★</div>
        </aside>
      </section>

      <footer className="footer">
        <span>© 2026 FRIEND FIGHTER ARCADE</span>
        <span>MADE FOR MEMES, NOT MAYHEM</span>
      </footer>
    </main>
  );
}

export default App;
