import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Droplets, Clock, Pill } from 'lucide-react';

export default function AnimatedScreenBuddy({
  isActive,
  role = 'parent',
  reminderType = 'water', // 'water' | 'medicine'
  customMessage = '',
  onDismiss,
  onSnooze
}) {
  // stages: 'entering' -> 'waiting_input' -> 'confirming' -> 'exiting' -> 'closed'
  const [stage, setStage] = useState('closed');
  const [cloudVisible, setCloudVisible] = useState(false);
  const [showSnoozeOptions, setShowSnoozeOptions] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const scratchCanvasRef = useRef(null);
  const rafRef = useRef(null);
  const phaseRef = useRef('closed');
  const spokenRef = useRef(false);

  const isMedicine = reminderType === 'medicine';
  const isAdmin = role === 'parent' || role === 'admin';

  // Realistic synthesized water pour + gulp sound when user clicks Drink Water
  const playWaterDrinkSound = useCallback(() => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;

      // Filtered noise burst for crisp water splash / pour
      const bufferSize = Math.floor(ctx.sampleRate * 0.45);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(650, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.35);
      filter.Q.setValueAtTime(3.2, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.01, now);
      nGain.gain.linearRampToValueAtTime(0.16, now + 0.06);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

      whiteNoise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      whiteNoise.start(now);

      // Gentle double water-bubble glug tones
      [340, 480, 620].forEach((freq, idx) => {
        const t = now + 0.08 + idx * 0.14;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.72, t);
        osc.frequency.exponentialRampToValueAtTime(freq, t + 0.09);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.12);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.13);
      });

      setTimeout(() => { try { ctx.close(); } catch (e) {} }, 900);
    } catch (e) {}
  }, []);

  // Gentle tablet confirmation chime
  const playMedicineDoneSound = useCallback(() => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;
      [659.25, 880].forEach((f, idx) => {
        const t = now + idx * 0.09;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.22);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
      setTimeout(() => { try { ctx.close(); } catch (e) {} }, 600);
    } catch (e) {}
  }, []);

  // Speak medicine / custom prompt using browser speech synthesis
  const speakPrompt = useCallback((textToSpeak) => {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(textToSpeak);
      const voices = window.speechSynthesis.getVoices() || [];
      const femaleVoice = voices.find(v =>
        /female|zira|heera|neerja|samantha|google.*india|en-in/i.test(v.name + ' ' + v.lang)
      );
      if (femaleVoice) utter.voice = femaleVoice;
      utter.rate = 0.98;
      utter.pitch = 1.1;
      window.speechSynthesis.speak(utter);
    } catch (e) {}
  }, []);

  // Flood-fill pure black studio background ONLY (max RGB < 13) seeded from top & left edges
  // Keeps her black outfit, black hair, and white cloud 100% intact!
  const renderKeyedVideoFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

    const targetW = 640;
    const targetH = Math.max(180, Math.round((targetW * video.videoHeight) / video.videoWidth));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    if (!scratchCanvasRef.current) {
      scratchCanvasRef.current = document.createElement('canvas');
    }
    const scratch = scratchCanvasRef.current;
    if (scratch.width !== targetW || scratch.height !== targetH) {
      scratch.width = targetW;
      scratch.height = targetH;
    }

    const sCtx = scratch.getContext('2d', { willReadFrequently: true });
    const dCtx = canvas.getContext('2d');
    if (!sCtx || !dCtx) return;

    sCtx.drawImage(video, 0, 0, targetW, targetH);
    const frame = sCtx.getImageData(0, 0, targetW, targetH);
    const data = frame.data;
    const total = targetW * targetH;

    const bgMask = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    // Strict pure black threshold so black fabric (typically 15-40 RGB) is never touched
    const isStudioBlack = (idx) => {
      const p = idx * 4;
      return data[p] < 13 && data[p + 1] < 13 && data[p + 2] < 13;
    };

    const enqueue = (idx) => {
      if (bgMask[idx] === 0 && isStudioBlack(idx)) {
        bgMask[idx] = 1;
        queue[tail++] = idx;
      }
    };

    // Seed from top row (always pure black) and left column (safe clear background)
    for (let x = 0; x < targetW; x++) {
      enqueue(x);
    }
    for (let y = 0; y < targetH; y++) {
      enqueue(y * targetW);
    }
    // Seed upper-right border only down to mid-height when subject is not clipping
    for (let y = 0; y < Math.floor(targetH * 0.55); y++) {
      enqueue(y * targetW + (targetW - 1));
    }

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % targetW;
      const y = (idx - x) / targetW;

      if (x > 0) enqueue(idx - 1);
      if (x < targetW - 1) enqueue(idx + 1);
      if (y > 0) enqueue(idx - targetW);
      if (y < targetH - 1) enqueue(idx + targetW);
    }

    const hideWatermark = video.currentTime > 1.3 && video.currentTime < 7.8;
    const wmX = Math.floor(targetW * 0.90);
    const wmY = Math.floor(targetH * 0.80);

    for (let i = 0; i < total; i++) {
      const p = i * 4;
      if (bgMask[i] === 1) {
        data[p + 3] = 0;
        continue;
      }

      if (hideWatermark) {
        const x = i % targetW;
        const y = (i - x) / targetW;
        if (x >= wmX && y >= wmY) {
          data[p + 3] = 0;
          continue;
        }
      }

      // Soft 1px feather along background edges
      const x = i % targetW;
      const y = (i - x) / targetW;
      const nearBg =
        (x > 0 && bgMask[i - 1] === 1) ||
        (x < targetW - 1 && bgMask[i + 1] === 1) ||
        (y > 0 && bgMask[i - targetW] === 1) ||
        (y < targetH - 1 && bgMask[i + targetW] === 1);
      if (nearBg) {
        const mx = Math.max(data[p], data[p + 1], data[p + 2]);
        if (mx < 34) {
          data[p + 3] = Math.max(0, Math.min(255, Math.round((mx - 10) * 10)));
        }
      }
    }

    dCtx.putImageData(frame, 0, 0);
  }, []);

  useEffect(() => {
    if (!isActive) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (videoRef.current) {
        try {
          videoRef.current.pause();
          videoRef.current.currentTime = 0;
        } catch (e) {}
      }
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
      phaseRef.current = 'closed';
      setStage('closed');
      setCloudVisible(false);
      setShowSnoozeOptions(false);
      spokenRef.current = false;
      return;
    }

    const video = videoRef.current;
    if (!video) return;

    phaseRef.current = 'entering';
    spokenRef.current = false;
    setStage('entering');
    setCloudVisible(false);
    setShowSnoozeOptions(false);
    video.currentTime = 0;
    video.muted = false;

    const startPlayback = async () => {
      try {
        await video.play();
      } catch (err) {
        video.muted = true;
        try { await video.play(); } catch (e) {}
      }
    };
    startPlayback();

    const loop = () => {
      if (phaseRef.current === 'closed') return;
      renderKeyedVideoFrame();

      if (phaseRef.current === 'entering' && video.currentTime >= 2.05) {
        setCloudVisible((prev) => (prev ? prev : true));
      }

      // For Medicine/Tablet mode: keep footsteps (0-2.05s), duck water voice at 2.1s & speak Tablet message
      if (isMedicine && phaseRef.current === 'entering') {
        if (video.currentTime >= 2.05 && !spokenRef.current) {
          spokenRef.current = true;
          video.muted = true;
          const spoken = customMessage?.trim()
            ? customMessage.trim()
            : 'Hi! It is time to take your tablet and medicine!';
          speakPrompt(spoken);
        }
      }

      if (phaseRef.current === 'entering' && video.currentTime >= 4.45) {
        video.pause();
        phaseRef.current = 'waiting_input';
        setStage('waiting_input');
      }

      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      try { video.pause(); } catch (e) {}
      try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) {}
    };
  }, [isActive, isMedicine, customMessage, renderKeyedVideoFrame, speakPrompt]);

  const handleDrinkOrDone = () => {
    const video = videoRef.current;
    if (isMedicine) {
      playMedicineDoneSound();
    } else {
      playWaterDrinkSound();
    }

    if (video) {
      phaseRef.current = 'confirming';
      setStage('confirming');
      setCloudVisible(false);
      setShowSnoozeOptions(false);
      try {
        video.muted = isMedicine; // keep footsteps clean without water voice if medicine
        video.currentTime = isMedicine ? 6.95 : 5.42;
        video.play().catch(() => {});
      } catch (e) {
        if (onDismiss) onDismiss();
      }
    } else if (onDismiss) {
      onDismiss();
    }
  };

  const triggerSnoozeExit = (mins = 10) => {
    const video = videoRef.current;
    setCloudVisible(false);
    setShowSnoozeOptions(false);
    if (video) {
      phaseRef.current = 'exiting';
      setStage('exiting');
      try {
        video.muted = false;
        video.currentTime = 6.95;
        video.dataset.snoozeMins = String(mins);
        video.play().catch(() => {});
      } catch (e) {
        if (onSnooze) onSnooze(mins);
        else if (onDismiss) onDismiss();
      }
    } else {
      if (onSnooze) onSnooze(mins);
      else if (onDismiss) onDismiss();
    }
  };

  const handleSnoozeClick = () => {
    if (isAdmin) {
      setShowSnoozeOptions((prev) => !prev);
    } else {
      triggerSnoozeExit(10);
    }
  };

  if (!isActive && stage === 'closed') return null;

  const showCustomOverlayCloud = isMedicine || Boolean(customMessage && customMessage.trim());
  const cloudDisplayText = customMessage?.trim()
    ? customMessage.trim()
    : isMedicine
      ? "It's time to take your tablet!"
      : "It's time to drink water!";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-start overflow-hidden select-none pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          phaseRef.current = 'closed';
          setStage('closed');
          if (onDismiss) onDismiss();
        }
      }}
    >
      <video
        ref={videoRef}
        src="/buddy_girl_video.mp4"
        playsInline
        preload="auto"
        className="hidden"
        onEnded={() => {
          const wasSnooze = phaseRef.current === 'exiting';
          const snoozeMins = Number(videoRef.current?.dataset?.snoozeMins || 10);
          phaseRef.current = 'closed';
          setStage('closed');
          if (wasSnooze && onSnooze) onSnooze(snoozeMins);
          else if (onDismiss) onDismiss();
        }}
      />

      {/* Left-anchored Girl Stage */}
      <div className="relative pointer-events-auto w-[96vw] max-w-[700px] aspect-video flex items-end justify-start">
        <canvas
          ref={canvasRef}
          className="w-full h-full object-contain object-left-bottom drop-shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
        />

        {/* CUSTOM TEXT OR TABLET/MEDICINE OVERLAY ON THE CLOUD WHEN APPLICABLE */}
        {(stage === 'waiting_input' || (stage === 'entering' && cloudVisible)) && showCustomOverlayCloud && (
          <div className="absolute left-[46%] top-[27%] w-[44%] min-h-[34%] bg-white rounded-[28px] shadow-md px-3 py-2.5 flex flex-col items-center justify-center text-center gap-2 z-30 border border-slate-100 animate-in zoom-in-95 duration-150">
            <div className="text-xl leading-none">
              {isMedicine ? <Pill className="w-6 h-6 text-rose-500 mx-auto" /> : '💧'}
            </div>
            <p className="text-[11px] sm:text-sm font-extrabold text-slate-900 leading-snug">
              {cloudDisplayText}
            </p>
            {stage === 'waiting_input' && (
              <div className="flex items-center justify-center gap-1.5 w-full">
                <button
                  type="button"
                  onClick={handleDrinkOrDone}
                  className="bg-sky-500 hover:bg-sky-600 text-white font-bold text-[10px] sm:text-xs px-2.5 py-1.5 rounded-full shadow cursor-pointer active:scale-95 transition-all"
                >
                  {isMedicine ? 'Took tablet' : 'I drank water'}
                </button>
                <button
                  type="button"
                  onClick={handleSnoozeClick}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[10px] sm:text-xs px-2.5 py-1.5 rounded-full cursor-pointer active:scale-95 transition-all"
                >
                  Snooze
                </button>
              </div>
            )}
          </div>
        )}

        {/* Transparent Interactive Hotspots aligned directly over Video Cloud's "I drank water" & "Snooze" buttons */}
        {stage === 'waiting_input' && !showCustomOverlayCloud && (
          <>
            <button
              type="button"
              onClick={handleDrinkOrDone}
              aria-label="I drank water"
              title="I drank water"
              className="absolute left-[54%] top-[47%] w-[18%] h-[16%] rounded-full cursor-pointer hover:bg-cyan-400/15 active:scale-95 transition-all z-40"
            />
            <button
              type="button"
              onClick={handleSnoozeClick}
              aria-label="Snooze"
              title="Snooze"
              className="absolute left-[72%] top-[47%] w-[16%] h-[16%] rounded-full cursor-pointer hover:bg-slate-400/20 active:scale-95 transition-all z-40"
            />
          </>
        )}

        {/* Crisp Interactive Action Pills + Admin-Only 1m / 2m / 5m Snooze Options */}
        {stage === 'waiting_input' && (
          <div className="absolute bottom-3 left-[46%] flex flex-col items-center gap-2 z-50">
            {showSnoozeOptions && isAdmin && (
              <div className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-full px-2.5 py-1.5 shadow-xl flex items-center gap-1.5 animate-in zoom-in-95 duration-150">
                {[1, 2, 5].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => triggerSnoozeExit(m)}
                    className="bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-[11px] px-2.5 py-1 rounded-full cursor-pointer active:scale-95 transition-all"
                  >
                    {m}m
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDrinkOrDone}
                className="bg-cyan-500 hover:bg-cyan-400 text-white font-bold text-xs px-3.5 py-2 rounded-full shadow-lg flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                {isMedicine ? <Pill size={13} /> : <Droplets size={13} />}
                <span>{isMedicine ? 'Took tablet' : 'I drank water'}</span>
              </button>
              <button
                type="button"
                onClick={handleSnoozeClick}
                className="bg-white/95 hover:bg-white text-slate-900 font-bold text-xs px-3 py-2 rounded-full shadow-lg flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
              >
                <Clock size={13} />
                <span>Snooze</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
