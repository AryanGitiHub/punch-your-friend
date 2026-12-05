import React, { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Mic, Square, Trash2, Share2, RotateCcw } from "lucide-react";
import "./App.css";

const ROUND_SECONDS = 60;
const CALLOUTS = ["BONK!", "BAM!", "OOF!", "POW!", "WHAM!"];

const DIFFICULTIES = {
  Easy: { spawnMs: 1050, maxActive: 2, gravity: 0.22, peakMin: 0.22, peakMax: 0.36 },
  Medium: { spawnMs: 780, maxActive: 3, gravity: 0.28, peakMin: 0.18, peakMax: 0.34 },
  Hard: { spawnMs: 560, maxActive: 4, gravity: 0.35, peakMin: 0.15, peakMax: 0.32 }
};

function App() {
  const [screen, setScreen] = useState("start");
  const [difficulty, setDifficulty] = useState("Medium");
  const [friendName, setFriendName] = useState("YOUR FRIEND");

  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("pyf-best") || 0));
  const [bestCombo, setBestCombo] = useState(0);
  const [taps, setTaps] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [muted, setMuted] = useState(false);

  const [targets, setTargets] = useState([]);
  const [effects, setEffects] = useState([]);

  const [customSoundUrl, setCustomSoundUrl] = useState(() => localStorage.getItem("pyf-custom-sound") || "");
  const [isRecording, setIsRecording] = useState(false);

  const arenaRef = useRef(null);
  const targetsRef = useRef([]);
  const comboRef = useRef(0);
  const lastHitTimeRef = useRef(0);
  const nextIdRef = useRef(1);
  const rafRef = useRef(null);
  const spawnTimerRef = useRef(null);

  const audioCtxRef = useRef(null);
  const staticHitRef = useRef(null);
  const customHitRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
    const audio = new Audio("/hit.mp3");
    audio.preload = "auto";
    staticHitRef.current = audio;
  }, []);

  useEffect(() => {
    if (customSoundUrl) {
      const audio = new Audio(customSoundUrl);
      audio.preload = "auto";
      customHitRef.current = audio;
    } else {
      customHitRef.current = null;
    }
  }, [customSoundUrl]);

  const playBoxingBell = useCallback(() => {
    if (muted) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioContext();
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;

      [880, 1318.5, 1760].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.18 / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.15);
      });
    } catch {
      // Ignore audio block
    }
  }, [muted]);

  const playSynthPunch = useCallback(() => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioContext();
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } catch {
      // Ignore
    }
  }, []);

  const playHitSound = useCallback(() => {
    if (muted) return;
    if (customHitRef.current) {
      customHitRef.current.currentTime = 0;
      customHitRef.current.play().catch(playSynthPunch);
      return;
    }
    if (staticHitRef.current) {
      staticHitRef.current.currentTime = 0;
      staticHitRef.current.play().catch(playSynthPunch);
      return;
    }
    playSynthPunch();
  }, [muted, playSynthPunch]);

  const spawnTarget = useCallback(() => {
    const cfg = DIFFICULTIES[difficulty];
    const activeUnhit = targetsRef.current.filter(t => !t.hit).length;
    if (activeUnhit >= cfg.maxActive) return;

    const arenaWidth = arenaRef.current?.clientWidth || 360;
    const arenaHeight = arenaRef.current?.clientHeight || 640;
    const size = Math.min(122, Math.max(96, arenaWidth * 0.28));

    const startY = arenaHeight + size * 0.5;
    const apexY = arenaHeight * (cfg.peakMin + Math.random() * (cfg.peakMax - cfg.peakMin));
    const travelDistance = Math.max(220, startY - apexY);
    const vy = -Math.sqrt(2 * cfg.gravity * travelDistance);

    const startX = size * 0.75 + Math.random() * (arenaWidth - size * 1.5);
    const centerBias = (arenaWidth / 2 - startX) * 0.01;
    const vx = centerBias + (-1.1 + Math.random() * 2.2);

    targetsRef.current.push({
      id: nextIdRef.current++,
      x: startX,
      y: startY,
      vx,
      vy,
      rot: -8 + Math.random() * 16,
      vRot: -0.9 + Math.random() * 1.8,
      size,
      hit: false
    });
  }, [difficulty]);

  useEffect(() => {
    if (screen !== "playing") return;
    const cfg = DIFFICULTIES[difficulty];

    const step = () => {
      const arenaHeight = arenaRef.current?.clientHeight || 640;
      const arenaWidth = arenaRef.current?.clientWidth || 360;

      targetsRef.current = targetsRef.current
        .map(t => ({
          ...t,
          x: t.x + t.vx,
          y: t.y + t.vy,
          vy: t.vy + (t.hit ? cfg.gravity * 0.8 : cfg.gravity),
          rot: t.rot + t.vRot
        }))
        .filter(t => t.y < arenaHeight + 170 && t.x > -170 && t.x < arenaWidth + 170);

      setTargets([...targetsRef.current]);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    spawnTarget();
    spawnTimerRef.current = window.setInterval(spawnTarget, cfg.spawnMs);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.clearInterval(spawnTimerRef.current);
    };
  }, [screen, difficulty, spawnTarget]);

  useEffect(() => {
    if (screen !== "playing") return;
    if (timeLeft <= 0) {
      playBoxingBell();
      setScreen("ended");
      setScore(curr => {
        setBest(old => {
          const next = Math.max(old, curr);
          localStorage.setItem("pyf-best", String(next));
          return next;
        });
        return curr;
      });
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft(t => t - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [screen, timeLeft, playBoxingBell]);

  const startGame = () => {
    targetsRef.current = [];
    setTargets([]);
    setEffects([]);
    setScore(0);
    setTaps(0);
    setBestCombo(0);
    comboRef.current = 0;
    setTimeLeft(ROUND_SECONDS);
    setScreen("playing");
    playBoxingBell();
  };

  const handleArenaTap = () => {
    if (screen !== "playing") return;
    setTaps(t => t + 1);
    comboRef.current = 0;
  };

  const punchTarget = (e, targetId) => {
    e.stopPropagation();
    if (screen !== "playing") return;

    const target = targetsRef.current.find(t => t.id === targetId);
    if (!target || target.hit) return;

    setTaps(t => t + 1);
    playHitSound();

    const now = Date.now();
    if (now - lastHitTimeRef.current < 1250) {
      comboRef.current += 1;
    } else {
      comboRef.current = 1;
    }
    lastHitTimeRef.current = now;
    setBestCombo(b => Math.max(b, comboRef.current));

    const bonus = comboRef.current >= 3 ? 2 : 1;
    setScore(s => s + bonus);

    const knockDir = target.x < (arenaRef.current?.clientWidth || 360) / 2 ? -1 : 1;
    target.hit = true;
    target.vx = knockDir * (11 + Math.random() * 5);
    target.vy = -5 - Math.random() * 4;
    target.vRot = knockDir * 18;

    const word = CALLOUTS[Math.floor(Math.random() * CALLOUTS.length)];
    const label = bonus > 1 ? `${word} +${bonus}` : word;
    const fxId = nextIdRef.current++;

    setEffects(prev => [
      ...prev.slice(-6),
      {
        id: fxId,
        x: target.x,
        y: target.y,
        label,
        gloveSide: knockDir > 0 ? -28 : 28
      }
    ]);

    window.setTimeout(() => {
      setEffects(prev => prev.filter(fx => fx.id !== fxId));
    }, 620);
  };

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
      recorder.ondataavailable = ev => {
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
            // Keep in state if storage full
          }
          setCustomSoundUrl(dataUrl);
          new Audio(dataUrl).play().catch(() => {});
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      window.setTimeout(() => {
        if (recorder.state === "recording") {
          recorder.stop();
          setIsRecording(false);
        }
      }, 2200);
    } catch {
      alert("Microphone access was blocked. Allow mic permission in Chrome settings to record your hit sound.");
    }
  };

    const shareResult = async () => {
    const accuracy = taps > 0 ? Math.min(100, Math.round((score / taps) * 100)) : 100;
    const text = `I hit ${friendName} ${score} punches on ${difficulty} level in 60 seconds (best combo ${bestCombo}, ${accuracy}% accuracy)! ${window.location.href}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Punch ${friendName}`, text });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return; // User closed share sheet normally
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      alert("Score copied to clipboard! Paste it on WhatsApp or X.");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      alert("Score copied! Paste it on WhatsApp or X.");
    }
  };

  const timeProgress = (timeLeft / ROUND_SECONDS) * 100;

  return (
    <div className="ring-app">
      {screen === "start" && (
        <div className="start-screen">
          <div className="start-avatar-wrap" style={{ cursor: "default" }}>
            <img src="/friend.jpg" alt={friendName} />
          </div>

          <h1 className="start-title">
            PUNCH<br />
            <input
              className="name-inline-input"
              value={friendName}
              onChange={e => setFriendName(e.target.value.toUpperCase())}
              maxLength={18}
              aria-label="Friend name"
            />
          </h1>

          <p className="start-desc">
            You have 60 seconds. Punch {friendName} as they pop up. Quick hits in a row build a combo.
          </p>

          <div className="diff-label">DIFFICULTY</div>
          <div className="diff-row">
            {["Easy", "Medium", "Hard"].map(level => (
              <button
                key={level}
                className={`diff-pill ${difficulty === level ? "active" : ""}`}
                onClick={() => setDifficulty(level)}
              >
                {level}
              </button>
            ))}
          </div>

          <button className="cta-start-btn" onClick={startGame}>
            START
          </button>

          <div className="sound-studio">
            <button
              className={`mic-btn ${isRecording ? "recording" : ""}`}
              onClick={toggleRecordSound}
            >
              {isRecording ? <><Square size={14} /> STOP REC...</> : <><Mic size={14} /> {customSoundUrl ? "RE-RECORD HIT SFX" : "RECORD YOUR HIT SFX"}</>}
            </button>
            {customSoundUrl && (
              <button
                className="del-sfx-btn"
                onClick={() => { localStorage.removeItem("pyf-custom-sound"); setCustomSoundUrl(""); }}
                aria-label="Remove recorded sound"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>

          <div className="start-footer-btns">
            <button className="ghost-btn" onClick={shareResult}>
              <Share2 size={15} /> Share game
            </button>
          </div>
        </div>
      )}

      {screen === "playing" && (
        <div className="arena-screen" ref={arenaRef} onPointerDown={handleArenaTap}>
          <div className="top-hud">
            <div className="hud-box">
              <span>PUNCHES</span>
              <strong>{score}</strong>
            </div>
            <div className="hud-box">
              <span>TIME</span>
              <strong className={timeLeft <= 10 ? "time-low" : ""}>{timeLeft}</strong>
            </div>
          </div>

          <div className="yellow-bar-track">
            <div className="yellow-bar-fill" style={{ width: `${timeProgress}%` }} />
          </div>

          <button
            className="mute-corner-btn"
            onPointerDown={e => { e.stopPropagation(); setMuted(m => !m); }}
            aria-label="Toggle sound"
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          <div className="ring-post left-post"><div className="post-pad blue" /><div className="post-pad white" /><div className="post-pad red" /></div>
          <div className="ring-post right-post"><div className="post-pad red" /><div className="post-pad white" /><div className="post-pad blue" /></div>

          <div className="ring-ropes">
            <div className="rope red" />
            <div className="rope white" />
            <div className="rope blue" />
          </div>

          {targets.map(t => (
            <div
              key={t.id}
              className={`jumper-target ${t.hit ? "is-hit" : ""}`}
              style={{
                width: `${t.size}px`,
                height: `${t.size}px`,
                transform: `translate3d(${t.x - t.size / 2}px, ${t.y - t.size / 2}px, 0) rotate(${t.rot}deg)`
              }}
              onPointerDown={e => punchTarget(e, t.id)}
            >
              <img src="/friend.jpg" alt={friendName} draggable={false} />
            </div>
          ))}

          {effects.map(fx => (
            <div key={fx.id} className="hit-fx-layer" style={{ left: `${fx.x}px`, top: `${fx.y}px` }}>
              <div className="callout-text">{fx.label}</div>
              <div className="boxing-glove" style={{ transform: `translate(${fx.gloveSide}px, 8px) rotate(${fx.gloveSide > 0 ? -20 : 20}deg)` }}>
                🥊
              </div>
              <span className="star s1">★</span>
              <span className="star s2">★</span>
              <span className="star s3">★</span>
            </div>
          ))}
        </div>
      )}

      {screen === "ended" && (
        <div className="start-screen">
          <div className="start-avatar-wrap" style={{ cursor: "default" }}>
            <img src="/friend.jpg" alt={friendName} />
          </div>
          <div className="diff-label">TIME'S UP!</div>
          <h1 className="start-title" style={{ marginBottom: 8 }}>{score} PUNCHES</h1>
          <p className="start-desc">
            Difficulty: <b>{difficulty}</b> · Best Combo: <b>{bestCombo}x</b> · High Score: <b>{best}</b>
          </p>

          <button className="cta-start-btn" onClick={startGame}>
            <RotateCcw size={18} style={{ marginRight: 8, verticalAlign: "middle" }} /> PLAY AGAIN
          </button>

          <div className="start-footer-btns">
            <button className="ghost-btn" onClick={() => setScreen("start")}>
              Change Difficulty / SFX
            </button>
            <button className="ghost-btn" onClick={shareResult}>
              <Share2 size={15} /> Share Score
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
               
