import React, { useState, useRef } from 'react';
import { Bot, X, Play, CheckCircle2, Camera } from 'lucide-react';
import { GLOBAL_ROOM } from '../constants';

export default function DarshAssistantBot({
  role,
  isBotOpen,
  setIsBotOpen,
  botTab = 'buddy',
  setBotTab,
  customMsg,
  setCustomMsg,
  socketRef,
  schedMsg,
  setSchedMsg,
  schedTime1,
  setSchedTime1,
  schedTime2,
  setSchedTime2,
  handleScheduleAlertSubmit,
  handleTriggerBuddyTest,
  buddyIntervalMinutes,
  setBuddyIntervalMinutes
}) {
  const [buddyType, setBuddyType] = useState('water');
  const [buddyGender, setBuddyGender] = useState(() => {
    const saved = localStorage.getItem('stealth_buddy_gender');
    return ['video_girl', 'custom_girl', 'custom_boy'].includes(saved) ? saved : 'video_girl';
  });
  const [buddyWalkSpeed, setBuddyWalkSpeed] = useState(() => {
    return localStorage.getItem('stealth_buddy_speed') || 'slow';
  });
  const [buddyCustomText, setBuddyCustomText] = useState("It's time to drink water! 💧");
  const [buddySongInput, setBuddySongInput] = useState('');
  const [scheduledSuccessMsg, setScheduledSuccessMsg] = useState('');
  const [customImages, setCustomImages] = useState(() => {
    try {
      return {
        girl: localStorage.getItem('stealth_buddy_custom_girl_img') || '',
        boy: localStorage.getItem('stealth_buddy_custom_boy_img') || ''
      };
    } catch (e) {
      return { girl: '', boy: '' };
    }
  });

  const girlImgInputRef = useRef(null);
  const boyImgInputRef = useRef(null);

  const handleSelectGender = (g) => {
    setBuddyGender(g);
    try { localStorage.setItem('stealth_buddy_gender', g); } catch (e) {}
  };

  const handleSelectSpeed = (s) => {
    setBuddyWalkSpeed(s);
    try { localStorage.setItem('stealth_buddy_speed', s); } catch (e) {}
  };

  const handleCustomImageUpload = (which, e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxH = 520;
        let w = img.width;
        let h = img.height;
        if (h > maxH) {
          w = Math.round((w * maxH) / h);
          h = maxH;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        // Preserve PNG alpha if user uploads transparent cutout!
        const isPng = file.type === 'image/png';
        const compressed = isPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88);
        setCustomImages(prev => {
          const next = { ...prev, [which]: compressed };
          try {
            localStorage.setItem(
              which === 'girl' ? 'stealth_buddy_custom_girl_img' : 'stealth_buddy_custom_boy_img',
              compressed
            );
          } catch (err) {}
          return next;
        });
        handleSelectGender(which === 'girl' ? 'custom_girl' : 'custom_boy');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    if (e.target) e.target.value = '';
  };

  if (role !== 'parent') return null;

  const presets = [
    { type: 'water', emoji: '💧', title: 'Water', msg: "It's time to drink water! 💧" },
    { type: 'medicine', emoji: '💊', title: 'Medicine', msg: "Time for your medicine & vitamins! 💊" },
    { type: 'stretch', emoji: '🧘', title: 'Stretch', msg: '5-minute break! Stretch & relax 🌸' },
    { type: 'love', emoji: '💖', title: 'Sweet', msg: 'You are doing amazing! Keep smiling 💕' }
  ];

  const handleSelectPreset = (p) => {
    setBuddyType(p.type);
    setBuddyCustomText(p.msg);
  };

  const handleStartInterval = (mins) => {
    if (setBuddyIntervalMinutes) {
      setBuddyIntervalMinutes(mins);
      setScheduledSuccessMsg(mins ? `⏰ ${mins}m` : '⏹️');
      setTimeout(() => setScheduledSuccessMsg(''), 2000);
    }
  };

  return (
    <div className="absolute bottom-16 right-4 sm:bottom-6 sm:right-6 z-40">
      <button
        type="button"
        onClick={() => setIsBotOpen(!isBotOpen)}
        className="bg-[#212121] hover:bg-[#2c2c2c] border border-[#333] p-3.5 rounded-full shadow-2xl text-emerald-400 cursor-pointer active:scale-90 transition-transform relative group"
        title="🤖"
      >
        <Bot size={20} />
        {buddyIntervalMinutes > 0 && (
          <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-500 rounded-full animate-ping" />
        )}
      </button>

      {isBotOpen && (
        <div className="absolute bottom-14 right-0 w-72 max-w-[90vw] bg-[#121212]/95 backdrop-blur-xl border border-[#2a2a2a] rounded-2xl p-3 shadow-2xl space-y-2.5 font-sans animate-in zoom-in-95 duration-150">
          {/* COMPACT ICON TABS */}
          <div className="flex justify-between items-center pb-1.5 border-b border-[#222]">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setBotTab('buddy')}
                title="Reminder Buddy"
                className={`px-2.5 py-1 rounded-lg text-sm cursor-pointer transition-colors ${
                  botTab === 'buddy' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'text-gray-400 hover:bg-white/5'
                }`}
              >
                🎬
              </button>
              <button
                type="button"
                onClick={() => setBotTab('instant')}
                title="Instant Bubble"
                className={`px-2.5 py-1 rounded-lg text-sm cursor-pointer transition-colors ${
                  botTab === 'instant' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-gray-400 hover:bg-white/5'
                }`}
              >
                ⚡
              </button>
              <button
                type="button"
                onClick={() => setBotTab('schedule')}
                title="Schedule Alarm"
                className={`px-2.5 py-1 rounded-lg text-sm cursor-pointer transition-colors ${
                  botTab === 'schedule' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'text-gray-400 hover:bg-white/5'
                }`}
              >
                ⏰
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsBotOpen(false)}
              className="text-gray-400 hover:text-white p-1 cursor-pointer"
              title="Close"
            >
              <X size={15} />
            </button>
          </div>

          {/* HIDDEN IMAGE PICKERS FOR USER'S CUSTOM GIRL / BOY ART */}
          <input
            ref={girlImgInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleCustomImageUpload('girl', e)}
          />
          <input
            ref={boyImgInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleCustomImageUpload('boy', e)}
          />

          {/* TAB 1: ULTRA-CLEAN EMOJI-SIGN BUDDY PANEL */}
          {botTab === 'buddy' && (
            <div className="space-y-2.5 text-left">
              {/* CHARACTER ROW: 🎬 Video Girl | 👧 Custom Girl Image | 👦 Custom Boy Image */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectGender('video_girl')}
                  title="Video Girl (Same to Same with Audio)"
                  className={`py-2 rounded-xl border text-lg flex items-center justify-center gap-0.5 cursor-pointer transition-all ${
                    buddyGender === 'video_girl'
                      ? 'bg-cyan-500/25 border-cyan-400 shadow ring-1 ring-cyan-400'
                      : 'bg-[#1a1a1a] border-[#2a2a2a] hover:bg-[#222]'
                  }`}
                >
                  <span>🎬</span>
                  <span>👧</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (!customImages.girl) {
                        girlImgInputRef.current && girlImgInputRef.current.click();
                      } else {
                        handleSelectGender('custom_girl');
                      }
                    }}
                    title="Girl (Upload / Select Your Image)"
                    className={`w-full py-2 rounded-xl border text-lg flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      buddyGender === 'custom_girl'
                        ? 'bg-pink-500/25 border-pink-400 shadow ring-1 ring-pink-400'
                        : 'bg-[#1a1a1a] border-[#2a2a2a] hover:bg-[#222]'
                    }`}
                  >
                    {customImages.girl ? (
                      <img src={customImages.girl} alt="" className="w-6 h-6 rounded-md object-cover" />
                    ) : (
                      <span>👧</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      girlImgInputRef.current && girlImgInputRef.current.click();
                    }}
                    title="Upload Girl Image"
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-pink-600 hover:bg-pink-500 text-white flex items-center justify-center shadow cursor-pointer"
                  >
                    <Camera size={10} />
                  </button>
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (!customImages.boy) {
                        boyImgInputRef.current && boyImgInputRef.current.click();
                      } else {
                        handleSelectGender('custom_boy');
                      }
                    }}
                    title="Boy (Upload / Select Your Image)"
                    className={`w-full py-2 rounded-xl border text-lg flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      buddyGender === 'custom_boy'
                        ? 'bg-blue-500/25 border-blue-400 shadow ring-1 ring-blue-400'
                        : 'bg-[#1a1a1a] border-[#2a2a2a] hover:bg-[#222]'
                    }`}
                  >
                    {customImages.boy ? (
                      <img src={customImages.boy} alt="" className="w-6 h-6 rounded-md object-cover" />
                    ) : (
                      <span>👦</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      boyImgInputRef.current && boyImgInputRef.current.click();
                    }}
                    title="Upload Boy Image"
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shadow cursor-pointer"
                  >
                    <Camera size={10} />
                  </button>
                </div>
              </div>

              {/* WALK PACE ROW (FOR CUSTOM IMAGES) + EMOJI PRESETS */}
              <div className="grid grid-cols-6 gap-1.5">
                {presets.map((p) => (
                  <button
                    key={p.type}
                    type="button"
                    onClick={() => handleSelectPreset(p)}
                    title={p.title}
                    className={`py-1.5 rounded-xl border text-base flex items-center justify-center cursor-pointer transition-all ${
                      buddyType === p.type
                        ? 'bg-emerald-500/25 border-emerald-400'
                        : 'bg-[#1a1a1a] border-[#2a2a2a] hover:bg-[#222]'
                    }`}
                  >
                    {p.emoji}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleSelectSpeed('slow')}
                  title="Slow Walk"
                  className={`py-1.5 rounded-xl border text-base flex items-center justify-center cursor-pointer transition-all ${
                    buddyWalkSpeed === 'slow'
                      ? 'bg-amber-500/25 border-amber-400'
                      : 'bg-[#1a1a1a] border-[#2a2a2a] hover:bg-[#222]'
                  }`}
                >
                  🐢
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectSpeed('normal')}
                  title="Fast Walk"
                  className={`py-1.5 rounded-xl border text-base flex items-center justify-center cursor-pointer transition-all ${
                    buddyWalkSpeed === 'normal'
                      ? 'bg-cyan-500/25 border-cyan-400'
                      : 'bg-[#1a1a1a] border-[#2a2a2a] hover:bg-[#222]'
                  }`}
                >
                  ⚡
                </button>
              </div>

              {/* COMPACT MESSAGE INPUT (HIDDEN FOR VIDEO_GIRL SINCE VIDEO HAS ITS OWN DIALOG, SHOWN FOR CUSTOM) */}
              {buddyGender !== 'video_girl' && (
                <input
                  type="text"
                  value={buddyCustomText}
                  onChange={(e) => setBuddyCustomText(e.target.value)}
                  placeholder="💬..."
                  className="w-full bg-[#1a1a1a] text-xs px-2.5 py-2 rounded-xl outline-none border border-[#2c2c2c] text-white focus:border-emerald-500/50"
                />
              )}

              {/* INTERVAL TIMER PILLS */}
              <div className="flex items-center gap-1">
                {[15, 30, 60, 120].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handleStartInterval(buddyIntervalMinutes === mins ? 0 : mins)}
                    className={`flex-1 text-[11px] py-1.5 rounded-lg border font-mono font-bold transition-all cursor-pointer ${
                      buddyIntervalMinutes === mins
                        ? 'bg-emerald-500 text-black border-emerald-400'
                        : 'bg-[#1a1a1a] text-gray-300 border-[#2c2c2c] hover:bg-[#252525]'
                    }`}
                  >
                    {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                  </button>
                ))}
                {buddyIntervalMinutes > 0 && (
                  <button
                    type="button"
                    onClick={() => handleStartInterval(0)}
                    className="text-xs px-2 py-1.5 bg-rose-500/20 text-rose-300 border border-rose-500/40 rounded-lg hover:bg-rose-500/30 cursor-pointer"
                    title="Stop"
                  >
                    ⏹️
                  </button>
                )}
              </div>
              {scheduledSuccessMsg && (
                <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 size={12} /> {scheduledSuccessMsg}
                </p>
              )}

              {/* OPTIONAL SONG INPUT FOR CUSTOM IMAGE MODE */}
              {buddyGender !== 'video_girl' && (
                <input
                  type="text"
                  value={buddySongInput}
                  onChange={(e) => setBuddySongInput(e.target.value)}
                  placeholder="🎵 URL..."
                  className="w-full bg-[#1a1a1a] text-xs px-2.5 py-1.5 rounded-xl outline-none border border-[#2c2c2c] text-white focus:border-cyan-500/50"
                />
              )}

              {/* COMPACT PLAY / TEST BUTTON */}
              <button
                type="button"
                onClick={() => {
                  if (handleTriggerBuddyTest) {
                    handleTriggerBuddyTest(buddyCustomText, buddyType, buddySongInput, buddyGender, buddyWalkSpeed, customImages);
                    setIsBotOpen(false);
                  }
                }}
                title="Play Reminder"
                className="w-full bg-gradient-to-r from-cyan-600 to-teal-500 hover:from-cyan-500 hover:to-teal-400 text-white font-bold text-sm py-2.5 rounded-xl cursor-pointer shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <Play size={15} fill="currentColor" />
                <span>{buddyGender === 'video_girl' ? '🎬 👧' : buddyGender === 'custom_girl' ? '👧' : '👦'}</span>
              </button>
            </div>
          )}

          {/* TAB 2: INSTANT ALERT */}
          {botTab === 'instant' && (
            <div className="space-y-2.5">
              <textarea
                rows={3}
                value={customMsg}
                onChange={(e) => setCustomMsg(e.target.value)}
                placeholder="💬..."
                className="w-full bg-[#1e1e1e] text-xs p-2.5 rounded-lg outline-none border border-[#333] text-white resize-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (customMsg && socketRef.current) {
                    socketRef.current.emit('send_assistant_alert', { room: GLOBAL_ROOM, text: customMsg });
                    setCustomMsg('');
                    setIsBotOpen(false);
                  }
                }}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs py-2 rounded-lg font-medium cursor-pointer transition-colors"
              >
                ⚡
              </button>
            </div>
          )}

          {/* TAB 3: SCHEDULE ALERT */}
          {botTab === 'schedule' && (
            <form onSubmit={handleScheduleAlertSubmit} className="space-y-2 text-xs text-left">
              <textarea
                rows={2}
                required
                value={schedMsg}
                onChange={(e) => setSchedMsg(e.target.value)}
                placeholder="💬..."
                className="w-full bg-[#1e1e1e] text-xs p-2 rounded-lg outline-none border border-[#333] text-white resize-none"
              />
              <input
                type="datetime-local"
                required
                value={schedTime1}
                onChange={(e) => setSchedTime1(e.target.value)}
                className="w-full bg-[#1e1e1e] border border-[#333] text-white p-2 rounded text-xs outline-none"
              />
              <input
                type="datetime-local"
                value={schedTime2}
                onChange={(e) => setSchedTime2(e.target.value)}
                className="w-full bg-[#1e1e1e] border border-[#333] text-white p-2 rounded text-xs outline-none"
              />
              <button
                type="submit"
                className="w-full bg-amber-600 hover:bg-amber-500 text-black font-bold text-sm py-2 rounded-lg cursor-pointer"
              >
                ⏰
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
