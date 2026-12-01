import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Droplets, Clock, Volume2, VolumeX } from 'lucide-react';

export default function AnimatedScreenBuddy({
  isActive,
  onDismiss,
  onSnooze,
  gender = 'video_girl', // 'video_girl' | 'custom_girl' | 'custom_boy' | 'girl' | 'boy'
  walkSpeed = 'slow', // 'slow' | 'normal'
  recipientName = 'Dora',
  customSongUrl = null,
  customMessage = "It's time to drink water! 💧",
  customImages = { girl: '', boy: '' },
  initialLiters = 1.5,
  targetLiters = 2.75
}) {
  const isVideoGirl = gender === 'video_girl';

  // Custom/SVG stages: 'walking_in' -> 'waiting_input' -> 'post_drink' -> 'declined' -> 'walking_out' -> 'closed'
  // Video stages: 'entering' -> 'waiting_input' -> 'confirming' -> 'exiting' -> 'closed'
  const [stage, setStage] = useState('closed');
  const [liters, setLiters] = useState(initialLiters);
  const [isMuted, setIsMuted] = useState(false);
  const [dialogStatus, setDialogStatus] = useState('prompt'); // 'prompt' | 'success' | 'later'

  const isSlowWalk = walkSpeed === 'slow';
  const walkDuration = isSlowWalk ? 5200 : 2600;
  const walkCadence = isSlowWalk ? '0.85s' : '0.55s';
  const exitDuration = isSlowWalk ? 4800 : 2400;

  const musicEngineRef = useRef(null);
  const customAudioRef = useRef(null);
  const autoExitTimerRef = useRef(null);

  // Video chroma-key refs
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const scratchCanvasRef = useRef(null);
  const rafRef = useRef(null);
  const videoPhaseRef = useRef('closed');

  const uploadedImg =
    gender === 'custom_girl'
      ? customImages?.girl
      : gender === 'custom_boy'
        ? customImages?.boy
        : '';

  // Remove outer black background connected to top/left/right borders while preserving black outfit & white cloud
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

    const isBlackBg = (idx) => {
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      return r < 26 && g < 26 && b < 26;
    };

    const enqueue = (idx) => {
      if (bgMask[idx] === 0 && isBlackBg(idx)) {
        bgMask[idx] = 1;
        queue[tail++] = idx;
      }
    };

    // Seed from top edge (y=0), left edge (x=0), and right edge (x=targetW-1)
    for (let x = 0; x < targetW; x++) {
      enqueue(x);
    }
    for (let y = 0; y < targetH; y++) {
      enqueue(y * targetW);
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

      // Soft anti-alias 1px halo against removed background
      const x = i % targetW;
      const y = (i - x) / targetW;
      const nearBg =
        (x > 0 && bgMask[i - 1] === 1) ||
        (x < targetW - 1 && bgMask[i + 1] === 1) ||
        (y > 0 && bgMask[i - targetW] === 1) ||
        (y < targetH - 1 && bgMask[i + targetW] === 1);
      if (nearBg) {
        const mx = Math.max(data[p], data[p + 1], data[p + 2]);
        if (mx < 48) {
          data[p + 3] = Math.max(0, Math.min(255, Math.round((mx - 14) * 7.5)));
        }
      }
    }

    dCtx.putImageData(frame, 0, 0);
  }, []);

  // Upbeat background song synthesizer (for custom image / fallback modes)
  const startBackgroundMusic = () => {
    if (isMuted || isVideoGirl) return;

    if (customSongUrl) {
      try {
        if (!customAudioRef.current) {
          customAudioRef.current = new Audio(customSongUrl);
          customAudioRef.current.loop = true;
        }
        customAudioRef.current.currentTime = 0;
        customAudioRef.current.play().catch(() => {});
        return;
      } catch (e) {}
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      let isRunning = true;
      let step = 0;
      const bpm = 124;
      const stepInterval = (60 / bpm) / 4;
      const bassFreqs = [146.83, 146.83, 174.61, 196.00, 146.83, 220.00, 196.00, 164.81];

      const tick = () => {
        if (!isRunning || ctx.state === 'closed') return;
        const now = ctx.currentTime;
        if (step % 4 === 0) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.setValueAtTime(140, now);
          osc.frequency.exponentialRampToValueAtTime(32, now + 0.14);
          gain.gain.setValueAtTime(0.35, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.15);
        }
        if (step % 2 === 0) {
          const noteFreq = bassFreqs[(step / 2) % bassFreqs.length];
          const bassOsc = ctx.createOscillator();
          const bassGain = ctx.createGain();
          bassOsc.type = 'triangle';
          bassOsc.frequency.setValueAtTime(noteFreq, now);
          bassGain.gain.setValueAtTime(0.14, now);
          bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          bassOsc.connect(bassGain);
          bassGain.connect(ctx.destination);
          bassOsc.start(now);
          bassOsc.stop(now + 0.16);
        }
        step = (step + 1) % 16;
        musicEngineRef.current.timer = setTimeout(tick, stepInterval * 1000);
      };

      musicEngineRef.current = {
        ctx,
        stop: () => {
          isRunning = false;
          clearTimeout(musicEngineRef.current?.timer);
          try { ctx.close(); } catch (e) {}
        }
      };
      tick();
    } catch (e) {}
  };

  const stopMusic = () => {
    if (musicEngineRef.current?.stop) {
      musicEngineRef.current.stop();
      musicEngineRef.current = null;
    }
    if (customAudioRef.current) {
      try {
        customAudioRef.current.pause();
        customAudioRef.current.currentTime = 0;
      } catch (e) {}
    }
  };

  // Lifecycle for Video Girl (Same-to-Same MP4 with real audio + black background removed)
  useEffect(() => {
    if (!isActive || !isVideoGirl) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (videoRef.current) {
        try {
          videoRef.current.pause();
          videoRef.current.currentTime = 0;
        } catch (e) {}
      }
      if (!isActive) {
        videoPhaseRef.current = 'closed';
        setStage('closed');
      }
      return;
    }

    const video = videoRef.current;
    if (!video) return;

    videoPhaseRef.current = 'entering';
    setStage('entering');
    setDialogStatus('prompt');
    video.currentTime = 0;
    video.muted = isMuted;

    const startPlayback = async () => {
      try {
        await video.play();
      } catch (err) {
        // Fallback if autoplay without user gesture is blocked
        video.muted = true;
        setIsMuted(true);
        try { await video.play(); } catch (e) {}
      }
    };
    startPlayback();

    const loop = () => {
      if (videoPhaseRef.current === 'closed') return;
      renderKeyedVideoFrame();
      if (videoPhaseRef.current === 'entering' && video.currentTime >= 4.45) {
        video.pause();
        videoPhaseRef.current = 'waiting_input';
        setStage('waiting_input');
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      try { video.pause(); } catch (e) {}
    };
  }, [isActive, isVideoGirl, renderKeyedVideoFrame]);

  // Sync mute state on video element
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Lifecycle for Custom Image / SVG Mode
  useEffect(() => {
    if (!isActive || isVideoGirl) {
      if (!isActive && !isVideoGirl) {
        stopMusic();
        setStage('closed');
      }
      return;
    }

    setStage('walking_in');
    setDialogStatus('prompt');
    startBackgroundMusic();

    const enterTimer = setTimeout(() => {
      setStage('waiting_input');
    }, walkDuration);

    return () => {
      clearTimeout(enterTimer);
      clearTimeout(autoExitTimerRef.current);
      stopMusic();
    };
  }, [isActive, isVideoGirl, walkDuration]);

  const handleDrinkNow = () => {
    if (isVideoGirl && videoRef.current) {
      videoPhaseRef.current = 'confirming';
      setStage('confirming');
      setDialogStatus('success');
      setLiters((prev) => +(prev + 0.25).toFixed(2));
      try {
        videoRef.current.currentTime = 5.42;
        videoRef.current.muted = isMuted;
        videoRef.current.play().catch(() => {});
      } catch (e) {}
      return;
    }

    setLiters((prev) => +(prev + 0.25).toFixed(2));
    setDialogStatus('success');
    setStage('post_drink');
    autoExitTimerRef.current = setTimeout(() => {
      handleWalkOut();
    }, 3000);
  };

  const handleDoLater = () => {
    if (isVideoGirl && videoRef.current) {
      videoPhaseRef.current = 'exiting';
      setStage('exiting');
      setDialogStatus('later');
      try {
        videoRef.current.currentTime = 6.95;
        videoRef.current.muted = isMuted;
        videoRef.current.play().catch(() => {});
      } catch (e) {
        if (onSnooze) onSnooze(10);
        else if (onDismiss) onDismiss();
      }
      return;
    }

    setDialogStatus('later');
    setStage('declined');
    autoExitTimerRef.current = setTimeout(() => {
      handleWalkOut(true);
    }, 2000);
  };

  const handleWalkOut = (wasSnooze = false) => {
    if (isVideoGirl) {
      if (videoRef.current) {
        try { videoRef.current.pause(); } catch (e) {}
      }
      videoPhaseRef.current = 'closed';
      setStage('closed');
      if (wasSnooze && onSnooze) onSnooze(10);
      else if (onDismiss) onDismiss();
      return;
    }

    setStage('walking_out');
    setTimeout(() => {
      stopMusic();
      setStage('closed');
      if (wasSnooze && onSnooze) onSnooze(10);
      else if (onDismiss) onDismiss();
    }, exitDuration);
  };

  if (!isActive && stage === 'closed') return null;

  const percentProgress = Math.min(100, Math.round((liters / targetLiters) * 100));

  // RENDER 1: EXACT UPLOADED VIDEO GIRL WITH BLACK BACKGROUND REMOVED + REAL AUDIO
  if (isVideoGirl) {
    return (
      <div className="fixed inset-0 pointer-events-none z-50 flex items-end justify-end sm:justify-center overflow-hidden select-none">
        {/* Hidden Video Source (Audio plays directly from video element!) */}
        <video
          ref={videoRef}
          src="/buddy_girl_video.mp4"
          playsInline
          preload="auto"
          className="hidden"
          onEnded={() => {
            const wasSnooze = videoPhaseRef.current === 'exiting';
            videoPhaseRef.current = 'closed';
            setStage('closed');
            if (wasSnooze && onSnooze) onSnooze(10);
            else if (onDismiss) onDismiss();
          }}
        />

        {/* Transparent Canvas Stage */}
        <div className="relative pointer-events-auto w-full max-w-[680px] aspect-video flex items-end justify-center">
          <canvas
            ref={canvasRef}
            className="w-full h-full object-contain drop-shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
          />

          {/* Top-right tiny Mute & Close controls */}
          <div className="absolute top-3 right-3 flex items-center gap-1.5 z-50">
            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              className="p-2 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white backdrop-blur-md cursor-pointer transition-all shadow-lg"
              title={isMuted ? '🔊' : '🔇'}
            >
              {isMuted ? <VolumeX size={15} className="text-rose-400" /> : <Volume2 size={15} className="text-cyan-400" />}
            </button>
            <button
              type="button"
              onClick={() => handleWalkOut(false)}
              className="p-2 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white backdrop-blur-md cursor-pointer transition-all shadow-lg"
              title="✕"
            >
              <X size={15} />
            </button>
          </div>

          {/* Clickable Hotspots aligned right over the Cloud's "I drank water" & "Snooze" buttons */}
          {stage === 'waiting_input' && (
            <>
              <button
                type="button"
                onClick={handleDrinkNow}
                aria-label="I drank water"
                title="I drank water"
                className="absolute left-[54%] top-[47%] w-[18%] h-[16%] rounded-full cursor-pointer hover:bg-cyan-400/15 active:scale-95 transition-all z-40"
              />
              <button
                type="button"
                onClick={handleDoLater}
                aria-label="Snooze"
                title="Snooze"
                className="absolute left-[72%] top-[47%] w-[16%] h-[16%] rounded-full cursor-pointer hover:bg-white/20 active:scale-95 transition-all z-40"
              />
              {/* Compact backup interactive pills at bottom-right for effortless mobile tap */}
              <div className="absolute bottom-3 right-3 flex items-center gap-2 z-50">
                <button
                  type="button"
                  onClick={handleDrinkNow}
                  className="bg-cyan-500 hover:bg-cyan-400 text-white font-bold text-xs px-3.5 py-2 rounded-full shadow-lg flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                >
                  <Droplets size={13} />
                  <span>I drank water</span>
                </button>
                <button
                  type="button"
                  onClick={handleDoLater}
                  className="bg-white/90 hover:bg-white text-slate-900 font-bold text-xs px-3 py-2 rounded-full shadow-lg flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                >
                  <Clock size={13} />
                  <span>Snooze</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // RENDER 2: CUSTOM USER-UPLOADED GIRL/BOY IMAGE (OR CLEAN FALLBACK) WALKING FROM RIGHT EDGE
  return (
    <div className="fixed inset-0 pointer-events-none z-50 flex flex-col justify-end items-center overflow-hidden font-sans select-none pb-2 sm:pb-6">
      <style>{`
        @keyframes customStepBob {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          25% { transform: translateY(-7px) rotate(-1.5deg); }
          50% { transform: translateY(0px) rotate(0deg); }
          75% { transform: translateY(-7px) rotate(1.5deg); }
        }
        @keyframes celebrateHop {
          0%, 100% { transform: translateY(0) scale(1); }
          50% { transform: translateY(-10px) scale(1.03); }
        }
        .animate-custom-walk {
          animation: customStepBob ${walkCadence} infinite ease-in-out;
        }
        .animate-custom-celebrate {
          animation: celebrateHop 0.48s infinite ease-in-out;
        }
      `}</style>

      {/* CLEAN WHITE CLOUD DIALOG */}
      {(stage === 'waiting_input' || stage === 'post_drink' || stage === 'declined') && (
        <div className="pointer-events-auto mb-3 w-80 max-w-[92vw] bg-white text-slate-900 rounded-[28px] p-4 shadow-[0_16px_45px_rgba(0,0,0,0.45)] animate-in zoom-in-95 duration-200 text-center relative space-y-3 z-50">
          <div className="flex justify-end gap-1 absolute top-2.5 right-3">
            <button
              type="button"
              onClick={() => {
                if (isMuted) {
                  setIsMuted(false);
                  startBackgroundMusic();
                } else {
                  setIsMuted(true);
                  stopMusic();
                }
              }}
              className="p-1 rounded-full text-slate-400 hover:text-slate-800 cursor-pointer"
              title="🔊"
            >
              {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} className="text-sky-500" />}
            </button>
            <button
              type="button"
              onClick={() => handleWalkOut(false)}
              className="p-1 rounded-full text-slate-400 hover:text-slate-800 cursor-pointer"
              title="✕"
            >
              <X size={14} />
            </button>
          </div>

          {dialogStatus === 'prompt' && (
            <>
              <div className="text-2xl">💧</div>
              <h3 className="text-base font-extrabold text-slate-900 px-4">
                {customMessage || "It's time to drink water!"}
              </h3>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDrinkNow}
                  className="bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs px-4 py-2 rounded-full shadow cursor-pointer active:scale-95 transition-all"
                >
                  I drank water
                </button>
                <button
                  type="button"
                  onClick={handleDoLater}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs px-4 py-2 rounded-full cursor-pointer active:scale-95 transition-all"
                >
                  Snooze
                </button>
              </div>
            </>
          )}

          {dialogStatus === 'success' && (
            <div className="py-1 space-y-1.5">
              <div className="text-2xl">✅</div>
              <p className="text-sm font-bold text-emerald-700">
                Great! {liters}L / {targetLiters}L ({percentProgress}%)
              </p>
            </div>
          )}

          {dialogStatus === 'later' && (
            <div className="py-1 space-y-1">
              <div className="text-2xl">⏰</div>
              <p className="text-xs font-bold text-slate-600">
                Reminding {recipientName} in 10m...
              </p>
            </div>
          )}
        </div>
      )}

      {/* CHARACTER WALKING FROM RIGHT EDGE */}
      <div
        className="pointer-events-auto relative flex flex-col items-center cursor-pointer"
        style={{
          transform: stage === 'walking_in'
            ? 'translateX(calc(50vw + 260px))'
            : stage === 'walking_out'
              ? 'translateX(calc(50vw + 280px))'
              : 'translateX(0px)',
          transition: stage === 'walking_in'
            ? `transform ${walkDuration}ms cubic-bezier(0.22, 0.85, 0.38, 1)`
            : stage === 'walking_out'
              ? `transform ${exitDuration}ms cubic-bezier(0.35, 0, 0.75, 0.15), opacity ${exitDuration}ms`
              : 'transform 0.35s ease-out',
          opacity: stage === 'walking_out' ? 0.35 : 1
        }}
        onClick={() => {
          if (stage === 'waiting_input') handleDrinkNow();
        }}
      >
        {uploadedImg ? (
          <img
            src={uploadedImg}
            alt="Reminder Character"
            className={`max-h-[240px] w-auto object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.75)] ${
              stage === 'walking_in' || stage === 'walking_out'
                ? 'animate-custom-walk'
                : stage === 'post_drink'
                  ? 'animate-custom-celebrate'
                  : ''
            }`}
          />
        ) : (
          <div
            className={`w-28 h-28 rounded-full bg-white/10 backdrop-blur-xl border border-white/25 flex items-center justify-center text-6xl shadow-2xl ${
              stage === 'walking_in' || stage === 'walking_out' ? 'animate-custom-walk' : ''
            }`}
          >
            {gender.includes('boy') ? '👦' : '👧'}
          </div>
        )}
      </div>
    </div>
  );
}
