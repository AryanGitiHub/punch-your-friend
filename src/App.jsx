import React, { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, Volume2, VolumeX, Zap, Trophy, Timer, Mic, Square, Trash2 } from "lucide-react";
import "./App.css";

const ROUND_SECONDS = 60;
const TAUNTS = ["TOO SLOW!", "MISS ME!", "OVER HERE!", "CAN'T CATCH ME!", "HAHA!"];
const HIT_LINES = ["POW!", "BONK!", "SMACK!", "WHAM!", "CRITICAL!"];

function App() {
  const [photo, setPhoto] = useState("/friend.jpg");
  const [name, setName] = useState("YOUR FRIEND");
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("pyf-best") || 0));
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [status, setStatus] = useState("ready"); // ready | playing | ended
  const [combo, setCombo] = useState(0);
  const [muted, setMuted] = useState(false);

  // Pop-up target state
  const [popState, setPopState] = useState("hidden"); // hidden | up | hit
  const [targetX, setTargetX] = useState(50); // percentage 22% - 78%
  const [taunt, setTaunt] = useState("");
  const [fistPos, setFistPos] = useState(null);
  const [floating, setFloating] = useState([]);
  const [flash, setFlash] = useState(false);
  const [shake, setShake] = useState(false);

  // Custom recorded hit sound state
  const [customSoundUrl, setCustomSoundUrl] = useState(() => localStorage.getItem("pyf-custom-sound") || "");
  const [isRecording, setIsRecording] = useState(false);

  const audioCtxRef = useRef(null);
  const staticAudioRef = useRef(null);
  const customAudioRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const fileRef = useRef(null);
  const arenaRef = useRef(null);
  const hitId = useRef(0);
  const popTimerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const wasHitRef = useRef(false);

  // Preload optional /hit.mp3 from public/ folder
  useEffect(() => {
    const audio = new Audio("/hit.mp3");
    audio.preload = "auto";
    staticAudioRef.current = audio;
  }, []);

  useEffect(() => {
    if (customSoundUrl) {
      const audio = new Audio(customSoundUrl);
      audio.preload = "auto";
      customAudioRef.current = audio;
    } else {
      customAudioRef.current = null;
    }
  }, [customSoundUrl]);

  const playSynthFallback = useCallback((kind = "hit") => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioContext();
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = kind === "start" ? "square" : "sawtooth";
      const start = kind === "start" ? 420 : 140;
      const end = kind === "start" ? 760 : 42;
      osc.frequency.setValueAtTime(start, now);
      osc.frequency.exponentialRampToValueAtTime(end, now + (kind === "start" ? 0.16 : 0.12));
      gain.gain.setValueAtTime(kind === "start" ? 0.12 : 0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch {
      // Ignore if blocked
    }
  }, []);

  const playHitSound = useCallback(() => {
    if (muted) return;
    // 1. Play user's browser-recorded sound if saved
    if (customAudioRef.current) {
      customAudioRef.current.currentTime = 0;
      customAudioRef.current.play().catch(() => playSynthFallback("hit"));
      return;
    }
    // 2. Otherwise try /hit.mp3 from public/ folder, fallback to synth
    if (staticAudioRef.current) {
      staticAudioRef.current.currentTime = 0;
      staticAudioRef.current.play().catch(() => playSynthFallback("hit"));
      return;
    }
    playSynthFallback("hit");
  }, [muted, playSynthFallback]);

  const clearPopTimers = useCallback(() => {
    window.clearTimeout(popTimerRef.current);
    window.clearTimeout(hideTimerRef.current);
  }, []);

  // Spawn a jump from below the screen
  const scheduleNextPop = useCallback((currentCombo = 0) => {
    clearPopTimers();
    const waitMs = Math.max(260, 720 - currentCombo * 22) + Math.random() * 350;

    popTimerRef.current = window.setTimeout(() => {
      wasHitRef.current = false;
      setTargetX(22 + Math.random() * 56);
      setTaunt(TAUNTS[Math.floor(Math.random() * TAUNTS.length)]);
      setPopState("up");

      // Air time shrinks slightly as combo climbs so timing stays exciting
      const airTimeMs = Math.max(680, 1350 - currentCombo * 30);
      hideTimerRef.current = window.setTimeout(() => {
        if (!wasHitRef.current) {
          setPopState("hidden");
          setCombo(0); // Missed the jump -> combo resets!
          scheduleNextPop(0);
        }
      }, airTimeMs);
    }, waitMs);
  }, [clearPopTimers]);

  const startGame = () => {
    clearPopTimers();
    setScore(0);
    setCombo(0);
    setTimeLeft(ROUND_SECONDS);
    setFloating([]);
    setPopState("hidden");
    setStatus("playing");
    if (!muted) playSynthFallback("start");
    scheduleNextPop(0);
  };

  const endGame = useCallback(() => {
    clearPopTimers();
    setStatus("ended");
    setPopState("hidden");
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
  }, [clearPopTimers]);

  useEffect(() => {
    if (status !== "playing") return;
    if (timeLeft <= 0) {
      endGame();
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft(t => t - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [status, timeLeft, endGame]);

  useEffect(() => () => clearPopTimers(), [clearPopTimers]);

  const punchTarget = (e) => {
    e.stopPropagation();
    if (status !== "playing" || popState !== "up" || wasHitRef.current) return;

    wasHitRef.current = true;
    clearPopTimers();

    const nextCombo = combo + 1;
    const pointsEarned = 1 + Math.floor(nextCombo / 5);
    setScore(s => s + pointsEarned);
    setCombo(nextCombo);
    setPopState("hit");
    setFlash(true);
    setShake(true);
    window.setTimeout(() => setFlash(false), 80);
    window.setTimeout(() => setShake(false), 180);
    playHitSound();

    // Show cartoon fist where player tapped
    if (arenaRef.current) {
      const rect = arenaRef.current.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      setFistPos({
        x: ((clientX - rect.left) / rect.width) * 100,
        y: ((clientY - rect.top) / rect.height) * 100,
        id: Date.now()
      });
      window.setTimeout(() => setFistPos(null), 260);
    }

    const id = ++hitId.current;
    const word = HIT_LINES[Math.floor(Math.random() * HIT_LINES.length)];
    setFloating(items => [
      ...items.slice(-4),
      {
        id,
        word: pointsEarned > 1 ? `${word} +${pointsEarned}` : word,
        left: Math.min(82, Math.max(18, targetX + (-10 + Math.random() * 20))),
        rotate: -20 + Math.random() * 40
      }
    ]);
    window.setTimeout(() => setFloating(items => items.filter(x => x.id !== id)), 650);

    // Slam down below the screen, then spawn the next jump
    hideTimerRef.current = window.setTimeout(() => {
      setPopState("hidden");
      scheduleNextPop(nextCombo);
    }, 220);
  };

  // Record custom hit sound directly on phone mic
  const toggleRecordSound = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result);
          try {
            localStorage.setItem("pyf-custom-sound", dataUrl);
          } catch {
            // If >5MB, keep in session state anyway
          }
          setCustomSoundUrl(dataUrl);
          const preview = new Audio(dataUrl);
          preview.play().catch(() => {});
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      // Auto-stop after 2.5 seconds so it stays a snappy hit sound
      window.setTimeout(() => {
        if (recorder.state === "recording") {
          recorder.stop();
          setIsRecording(false);
        }
      }, 2500);
    } catch {
      alert("Microphone permission denied or unavailable on this browser.");
    }
  };

  const clearCustomSound = () => {
    localStorage.removeItem("pyf-custom-sound");
    setCustomSoundUrl("");
  };

  const uploadPhoto = event => {
    const file = event.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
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
    clearPopTimers();
    setStatus("ready");
    setPopState("hidden");
    setScore(0);
    setCombo(0);
    setTimeLeft(ROUND_SECONDS);
    setFloating([]);
  };

  const timePercent = (timeLeft / ROUND_SECONDS) * 100;

  return (
    <main className={`app-shell ${flash ? "screen-flash" : ""} ${shake ? "cabinet-shake" : ""}`}>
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
        <p className="eyebrow">POP-UP REFLEX BRAWLER</p>
        <h1>PUNCH YOUR <span>FRIEND</span></h1>
        <p className="subtitle">Wait for the jump. Smash before he drops!</p>
      </section>

      <section className="game-layout">
        <aside className="side-panel left-panel">
          <div className="panel-heading"><Trophy size={16} /> HIGH SCORE</div>
          <div className="big-stat">{String(best).padStart(3, "0")}</div>
          <div className="stat-caption">PERSONAL BEST</div>
          <div className="panel-divider" />
          <div className="mini-label">HOW TO PLAY</div>
          <ol className="instructions">
            <li>Watch the bottom edge</li>
            <li>Tap fast when he jumps up</li>
            <li>Don't let him drop untouched</li>
            <li>Stack combos for bonus points</li>
          </ol>
          <div className="pixel-stamp">TIMING<br />IS KEY</div>
        </aside>

        <section className="cabinet">
          <div className="cabinet-top">
            <span>POP-UP MODE</span>
            <span className="cabinet-title">FRIEND FIGHTER</span>
            <span>{customSoundUrl ? "CUSTOM SFX ON" : "ARCADE SFX"}</span>
          </div>
          <div className="hud">
            <div className="hud-block">
              <span className="hud-label">SCORE</span>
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

          <div ref={arenaRef} className={`arena ${status === "playing" ? "is-playing" : ""}`}>
            <div className="arena-grid" />
            <div className="arena-glow" />

            {/* Pop-up character jumping from below the arena floor */}
            <div
              className={`popup-runner state-${status === "ready" ? "preview" : popState}`}
              style={{ left: `${status === "ready" ? 50 : targetX}%` }}
              onClick={punchTarget}
              role="button"
              tabIndex={popState === "up" ? 0 : -1}
              aria-label="Punch jumping friend"
            >
              {status === "playing" && popState === "up" && (
                <div className="taunt-bubble">{taunt}</div>
              )}
              <div className={`target ${popState === "hit" ? "target-smashed" : ""}`}>
                {photo ? <img src={photo} alt="Friend target" /> : <div className="placeholder-face"><span>😎</span><small>YOUR FRIEND</small></div>}
              </div>
              <div className="target-name">{name}</div>
            </div>

            <div className="arena-floor" />

            {fistPos && (
              <div key={fistPos.id} className="punch-fist" style={{ left: `${fistPos.x}%`, top: `${fistPos.y}%` }}>
                👊
              </div>
            )}

            {floating.map(item => (
              <span key={item.id} className="pow" style={{ left: `${item.left}%`, transform: `rotate(${item.rotate}deg)` }}>
                {item.word}
              </span>
            ))}

            {status !== "playing" && (
              <div className="arena-overlay">
                <div className="overlay-card">
                  {status === "ended" ? (
                    <>
                      <span className="overlay-kicker">ROUND COMPLETE</span>
                      <strong>YOU SCORED {score}!</strong>
                      <p>{score >= best && score > 0 ? "NEW HIGH SCORE. UNMATCHED REFLEXES." : "HE DODGED TOO MANY. RUN IT BACK!"}</p>
                    </>
                  ) : (
                    <>
                      <span className="overlay-kicker">READY, PLAYER ONE?</span>
                      <strong>WHACK-A-FRIEND</strong>
                      <p>He pops up from below—smash him before he drops!</p>
                    </>
                  )}
                  <button className="start-button" onClick={e => { e.stopPropagation(); startGame(); }}>
                    {status === "ended" ? "PLAY AGAIN" : "START GAME"} <Zap size={16} />
                  </button>
                </div>
              </div>
            )}

            {status === "playing" && (
              <div className="tap-hint">
                {popState === "up" ? "NOW! SMASH HIM!" : "WAIT FOR THE JUMP..."}
              </div>
            )}
          </div>

          <div className="cabinet-bottom">
            <button className="upload-button" onClick={() => fileRef.current?.click()} disabled={status === "playing"}>
              <Camera size={15} /> PHOTO
            </button>
            <input ref={fileRef} type="file" accept="image/*" onChange={uploadPhoto} hidden />

            <button
              className={`record-button ${isRecording ? "is-recording" : ""}`}
              onClick={toggleRecordSound}
              disabled={status === "playing"}
            >
              {isRecording ? <><Square size={14} /> STOP (2.5s)</> : <><Mic size={15} /> {customSoundUrl ? "RE-RECORD HIT" : "RECORD HIT"}</>}
            </button>

            {customSoundUrl && status !== "playing" && (
              <button className="reset-button" onClick={clearCustomSound} title="Delete recorded sound">
                <Trash2 size={15} />
              </button>
            )}

            <button className="reset-button" onClick={resetGame}>
              <RotateCcw size={15} /> RESET
            </button>
          </div>
          <p className="cabinet-footnote">TAP "RECORD HIT" TO RECORD YOUR OWN PUNCH SOUND ON MIC · OR UPLOAD public/hit.mp3</p>
        </section>

        <aside className="side-panel right-panel">
          <div className="panel-heading"><Zap size={16} /> COMBO METER</div>
          <div className="combo-meter"><div style={{ height: `${Math.min(combo * 10, 100)}%` }} /></div>
          <div className="meter-caption">{combo >= 8 ? "GODLIKE REFLEXES!" : combo >= 4 ? "HEATING UP!" : "DON'T MISS A JUMP"}</div>
          <div className="panel-divider" />
          <div className="mini-label">PRO TIP</div>
          <p className="rules-copy">Every <b>5x combo</b> adds bonus points per punch—and makes him jump faster!</p>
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
        
