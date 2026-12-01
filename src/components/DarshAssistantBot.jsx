import React, { useState, useEffect, useRef } from 'react';
import { Bot, X, Play, Clock } from 'lucide-react';
import { GLOBAL_ROOM } from '../constants';

export default function DarshAssistantBot({
  role,
  isBotOpen,
  setIsBotOpen,
  botTab = 'instant',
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
  const [reminderType, setReminderType] = useState('water'); // 'water' | 'medicine'
  const [buddyCustomText, setBuddyCustomText] = useState('');
  const containerRef = useRef(null);

  // Close popup when clicking outside on empty screen area
  useEffect(() => {
    if (!isBotOpen) return;
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsBotOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [isBotOpen, setIsBotOpen]);

  // Keep valid 2-tab selection ('instant' | 'schedule')
  useEffect(() => {
    if (isBotOpen && botTab !== 'instant' && botTab !== 'schedule' && setBotTab) {
      setBotTab('instant');
    }
  }, [isBotOpen, botTab, setBotTab]);

  if (role !== 'parent') return null;

  const activeTab = botTab === 'schedule' ? 'schedule' : 'instant';

  const handleInstantTrigger = () => {
    if (handleTriggerBuddyTest) {
      const msg = buddyCustomText.trim();
      handleTriggerBuddyTest(msg, reminderType);
      setIsBotOpen(false);
    } else if (customMsg && socketRef.current) {
      socketRef.current.emit('send_assistant_alert', { room: GLOBAL_ROOM, text: customMsg });
      setCustomMsg('');
      setIsBotOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="absolute bottom-16 right-4 sm:bottom-6 sm:right-6 z-40">
      <button
        type="button"
        onClick={() => setIsBotOpen(!isBotOpen)}
        className="bg-[#212121] hover:bg-[#2c2c2c] border border-[#333] p-3.5 rounded-full shadow-2xl text-emerald-400 cursor-pointer active:scale-90 transition-transform relative group"
        title="Reminder"
      >
        <Bot size={20} />
        {buddyIntervalMinutes > 0 && (
          <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-500 rounded-full animate-ping" />
        )}
      </button>

      {isBotOpen && (
        <div className="absolute bottom-14 right-0 w-72 max-w-[90vw] bg-[#121212]/95 backdrop-blur-xl border border-[#2a2a2a] rounded-2xl p-3 shadow-2xl space-y-2.5 font-sans animate-in zoom-in-95 duration-150">
          {/* ONLY 2 MAIN TABS: INSTANT & SCHEDULE */}
          <div className="flex justify-between items-center pb-1.5 border-b border-[#222]">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setBotTab && setBotTab('instant')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors flex items-center gap-1 ${
                  activeTab === 'instant'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span>⚡</span>
                <span>Instant</span>
              </button>
              <button
                type="button"
                onClick={() => setBotTab && setBotTab('schedule')}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors flex items-center gap-1 ${
                  activeTab === 'schedule'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-gray-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span>⏰</span>
                <span>Schedule</span>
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

          {/* 1. INSTANT TAB */}
          {activeTab === 'instant' && (
            <div className="space-y-2.5">
              {/* Water or Tablet / Medicine */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReminderType('water')}
                  title="Water Reminder"
                  className={`py-2 rounded-xl border text-lg flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    reminderType === 'water'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow'
                      : 'bg-[#1a1a1a] border-[#2a2a2a] text-gray-400 hover:bg-[#222]'
                  }`}
                >
                  <span>💧</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReminderType('medicine')}
                  title="Tablet / Medicine Reminder"
                  className={`py-2 rounded-xl border text-lg flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    reminderType === 'medicine'
                      ? 'bg-pink-500/20 border-pink-400 text-pink-300 shadow'
                      : 'bg-[#1a1a1a] border-[#2a2a2a] text-gray-400 hover:bg-[#222]'
                  }`}
                >
                  <span>💊</span>
                </button>
              </div>

              {/* Optional Custom Message Input */}
              <input
                type="text"
                value={buddyCustomText}
                onChange={(e) => setBuddyCustomText(e.target.value)}
                placeholder={reminderType === 'medicine' ? 'Optional tablet note...' : 'Optional message...'}
                className="w-full bg-[#1a1a1a] text-xs px-3 py-2 rounded-xl outline-none border border-[#2c2c2c] text-white focus:border-emerald-500/50"
              />

              <button
                type="button"
                onClick={handleInstantTrigger}
                className="w-full bg-gradient-to-r from-cyan-600 to-teal-500 hover:from-cyan-500 hover:to-teal-400 text-white font-bold text-xs py-2.5 rounded-xl cursor-pointer shadow-lg active:scale-95 transition-all flex items-center justify-center gap-1.5"
              >
                <Play size={14} fill="currentColor" />
                <span>{reminderType === 'medicine' ? '💊' : '💧'}</span>
              </button>
            </div>
          )}

          {/* 2. SCHEDULE TAB */}
          {activeTab === 'schedule' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (handleScheduleAlertSubmit) {
                  handleScheduleAlertSubmit(e, {
                    reminderType,
                    customMessage: (schedMsg || buddyCustomText || '').trim()
                  });
                }
              }}
              className="space-y-2.5 text-xs text-left"
            >
              {/* Water or Tablet / Medicine */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReminderType('water')}
                  title="Water Reminder"
                  className={`py-1.5 rounded-xl border text-base flex items-center justify-center cursor-pointer transition-all ${
                    reminderType === 'water'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                      : 'bg-[#1a1a1a] border-[#2a2a2a] text-gray-400 hover:bg-[#222]'
                  }`}
                >
                  <span>💧</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReminderType('medicine')}
                  title="Tablet / Medicine Reminder"
                  className={`py-1.5 rounded-xl border text-base flex items-center justify-center cursor-pointer transition-all ${
                    reminderType === 'medicine'
                      ? 'bg-pink-500/20 border-pink-400 text-pink-300'
                      : 'bg-[#1a1a1a] border-[#2a2a2a] text-gray-400 hover:bg-[#222]'
                  }`}
                >
                  <span>💊</span>
                </button>
              </div>

              {/* Optional Text Input */}
              <input
                type="text"
                value={schedMsg || buddyCustomText}
                onChange={(e) => {
                  setSchedMsg && setSchedMsg(e.target.value);
                  setBuddyCustomText(e.target.value);
                }}
                placeholder="Optional message..."
                className="w-full bg-[#1a1a1a] text-xs px-3 py-2 rounded-xl outline-none border border-[#2c2c2c] text-white focus:border-amber-500/50"
              />

              {/* Quick Snooze / Repeat Interval: 1m | 2m | 5m (Broadcast to Both Sides) */}
              <div className="flex items-center gap-1.5">
                {[1, 2, 5].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      const nextMins = buddyIntervalMinutes === mins ? 0 : mins;
                      if (setBuddyIntervalMinutes) {
                        setBuddyIntervalMinutes(nextMins);
                      }
                      if (socketRef && socketRef.current) {
                        socketRef.current.emit('buddy_reminder_schedule', {
                          room: GLOBAL_ROOM,
                          intervalMinutes: nextMins,
                          reminderType,
                          customMessage: (schedMsg || buddyCustomText || '').trim(),
                          senderRole: 'parent'
                        });
                      }
                      if (nextMins > 0 && handleTriggerBuddyTest) {
                        handleTriggerBuddyTest((schedMsg || buddyCustomText || '').trim(), reminderType);
                        setIsBotOpen(false);
                      }
                    }}
                    className={`flex-1 py-1.5 rounded-lg border font-mono text-[11px] font-bold cursor-pointer transition-all ${
                      buddyIntervalMinutes === mins
                        ? 'bg-amber-500 text-black border-amber-400'
                        : 'bg-[#1a1a1a] text-gray-300 border-[#2c2c2c] hover:bg-[#252525]'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
                {buddyIntervalMinutes > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBuddyIntervalMinutes && setBuddyIntervalMinutes(0);
                      if (socketRef && socketRef.current) {
                        socketRef.current.emit('buddy_reminder_schedule', {
                          room: GLOBAL_ROOM,
                          intervalMinutes: 0,
                          reminderType,
                          senderRole: 'parent'
                        });
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[11px] font-bold cursor-pointer"
                    title="Stop"
                  >
                    ⏹️
                  </button>
                )}
              </div>

              {/* Time Slots */}
              <div className="space-y-1.5">
                <input
                  type="datetime-local"
                  value={schedTime1}
                  onChange={(e) => setSchedTime1(e.target.value)}
                  className="w-full bg-[#1a1a1a] border border-[#2c2c2c] text-white px-2.5 py-1.5 rounded-xl text-[11px] outline-none"
                />
                <input
                  type="datetime-local"
                  value={schedTime2}
                  onChange={(e) => setSchedTime2(e.target.value)}
                  className="w-full bg-[#1a1a1a] border border-[#2c2c2c] text-white px-2.5 py-1.5 rounded-xl text-[11px] outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs py-2 rounded-xl cursor-pointer flex items-center justify-center gap-1.5 shadow"
              >
                <Clock size={14} />
                <span>⏰</span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
