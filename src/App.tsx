import { useState, useEffect, useCallback, useRef } from 'react';

// Types
type TimerMode = 'focus' | 'shortBreak' | 'longBreak';

interface TimerSettings {
  focus: number;
  shortBreak: number;
  longBreak: number;
}

interface DailyStats {
  date: string;
  focusSessions: number;
  totalFocusMinutes: number;
}

// Constants
const DEFAULT_SETTINGS: TimerSettings = {
  focus: 25,
  shortBreak: 5,
  longBreak: 15,
};

const MODE_LABELS: Record<TimerMode, string> = {
  focus: '专注',
  shortBreak: '短休息',
  longBreak: '长休息',
};

const MODE_COLORS: Record<TimerMode, { bg: string; ring: string; text: string; btn: string; btnHover: string }> = {
  focus: {
    bg: 'from-rose-50 to-orange-50',
    ring: 'stroke-rose-500',
    text: 'text-rose-600',
    btn: 'bg-rose-500 hover:bg-rose-600',
    btnHover: 'hover:bg-rose-100 text-rose-600',
  },
  shortBreak: {
    bg: 'from-emerald-50 to-teal-50',
    ring: 'stroke-emerald-500',
    text: 'text-emerald-600',
    btn: 'bg-emerald-500 hover:bg-emerald-600',
    btnHover: 'hover:bg-emerald-100 text-emerald-600',
  },
  longBreak: {
    bg: 'from-blue-50 to-indigo-50',
    ring: 'stroke-blue-500',
    text: 'text-blue-600',
    btn: 'bg-blue-500 hover:bg-blue-600',
    btnHover: 'hover:bg-blue-100 text-blue-600',
  },
};

// Helper functions
function getTodayKey(): string {
  return new Date().toISOString().split('T')[0];
}

function loadSettings(): TimerSettings {
  try {
    const saved = localStorage.getItem('pomodoro-settings');
    if (saved) return JSON.parse(saved);
  } catch {}
  return DEFAULT_SETTINGS;
}

function saveSettings(settings: TimerSettings): void {
  localStorage.setItem('pomodoro-settings', JSON.stringify(settings));
}

function loadTodayStats(): DailyStats {
  try {
    const saved = localStorage.getItem('pomodoro-stats');
    if (saved) {
      const stats: DailyStats[] = JSON.parse(saved);
      const today = stats.find(s => s.date === getTodayKey());
      if (today) return today;
    }
  } catch {}
  return { date: getTodayKey(), focusSessions: 0, totalFocusMinutes: 0 };
}

function saveStats(stats: DailyStats): void {
  try {
    const saved = localStorage.getItem('pomodoro-stats');
    let allStats: DailyStats[] = saved ? JSON.parse(saved) : [];
    const existingIndex = allStats.findIndex(s => s.date === stats.date);
    if (existingIndex >= 0) {
      allStats[existingIndex] = stats;
    } else {
      allStats.push(stats);
    }
    // Keep only last 30 days
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    allStats = allStats.filter(s => new Date(s.date) >= cutoff);
    localStorage.setItem('pomodoro-stats', JSON.stringify(allStats));
  } catch {}
}

// Components
function CircularProgress({ progress, mode }: { progress: number; mode: TimerMode }) {
  const radius = 120;
  const stroke = 8;
  const normalizedRadius = radius - stroke / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - progress * circumference;

  return (
    <svg width={radius * 2} height={radius * 2} className="transform -rotate-90">
      <circle
        stroke="currentColor"
        className="text-gray-200"
        fill="transparent"
        strokeWidth={stroke}
        r={normalizedRadius}
        cx={radius}
        cy={radius}
      />
      <circle
        className={`${MODE_COLORS[mode].ring} transition-all duration-1000`}
        fill="transparent"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${circumference} ${circumference}`}
        strokeDashoffset={strokeDashoffset}
        r={normalizedRadius}
        cx={radius}
        cy={radius}
      />
    </svg>
  );
}

function SettingsPanel({
  settings,
  onSave,
  onClose,
}: {
  settings: TimerSettings;
  onSave: (s: TimerSettings) => void;
  onClose: () => void;
}) {
  const [local, setLocal] = useState<TimerSettings>(settings);

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">⚙️ 自定义时长（分钟）</h3>

        <div className="space-y-4">
          <div>
            <label className="text-sm text-gray-600 mb-1 block">专注时长</label>
            <input
              type="number"
              min={1}
              max={120}
              value={local.focus}
              onChange={e => setLocal({ ...local, focus: Math.max(1, Math.min(120, Number(e.target.value))) })}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-300"
            />
          </div>
          <div>
            <label className="text-sm text-gray-600 mb-1 block">短休息时长</label>
            <input
              type="number"
              min={1}
              max={60}
              value={local.shortBreak}
              onChange={e => setLocal({ ...local, shortBreak: Math.max(1, Math.min(60, Number(e.target.value))) })}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-300"
            />
          </div>
          <div>
            <label className="text-sm text-gray-600 mb-1 block">长休息时长</label>
            <input
              type="number"
              min={1}
              max={60}
              value={local.longBreak}
              onChange={e => setLocal({ ...local, longBreak: Math.max(1, Math.min(60, Number(e.target.value))) })}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors"
          >
            取消
          </button>
          <button
            onClick={() => {
              onSave(local);
              onClose();
            }}
            className="flex-1 px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-900 transition-colors"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}

// Main App
export default function App() {
  const [mode, setMode] = useState<TimerMode>('focus');
  const [settings, setSettings] = useState<TimerSettings>(loadSettings);
  const [timeLeft, setTimeLeft] = useState(settings.focus * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [todayStats, setTodayStats] = useState<DailyStats>(loadTodayStats);
  const intervalRef = useRef<number | null>(null);
  const completedPomodoros = useRef(0);

  const totalSeconds = settings[mode] * 60;
  const progress = 1 - timeLeft / totalSeconds;

  // Timer logic
  useEffect(() => {
    if (isRunning && timeLeft > 0) {
      intervalRef.current = window.setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && isRunning) {
      // Timer completed
      setIsRunning(false);
      if (mode === 'focus') {
        completedPomodoros.current += 1;
        const newStats: DailyStats = {
          date: getTodayKey(),
          focusSessions: todayStats.focusSessions + 1,
          totalFocusMinutes: todayStats.totalFocusMinutes + settings.focus,
        };
        setTodayStats(newStats);
        saveStats(newStats);

        // Auto switch to break
        if (completedPomodoros.current % 4 === 0) {
          setMode('longBreak');
          setTimeLeft(settings.longBreak * 60);
        } else {
          setMode('shortBreak');
          setTimeLeft(settings.shortBreak * 60);
        }
      } else {
        // Break completed, switch back to focus
        setMode('focus');
        setTimeLeft(settings.focus * 60);
      }

      // Play notification sound
      try {
        const audioCtx = new AudioContext();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        oscillator.frequency.value = 800;
        oscillator.type = 'sine';
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
        oscillator.start(audioCtx.currentTime);
        oscillator.stop(audioCtx.currentTime + 0.5);
      } catch {}
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRunning, timeLeft, mode, settings, todayStats]);

  // Update document title
  useEffect(() => {
    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;
    document.title = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')} - ${MODE_LABELS[mode]}`;
  }, [timeLeft, mode]);

  const handleStart = useCallback(() => {
    setIsRunning(true);
  }, []);

  const handlePause = useCallback(() => {
    setIsRunning(false);
  }, []);

  const handleReset = useCallback(() => {
    setIsRunning(false);
    setTimeLeft(settings[mode] * 60);
  }, [settings, mode]);

  const handleModeChange = useCallback((newMode: TimerMode) => {
    setIsRunning(false);
    setMode(newMode);
    setTimeLeft(settings[newMode] * 60);
  }, [settings]);

  const handleSaveSettings = useCallback((newSettings: TimerSettings) => {
    setSettings(newSettings);
    saveSettings(newSettings);
    setTimeLeft(newSettings[mode] * 60);
    setIsRunning(false);
  }, [mode]);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const colors = MODE_COLORS[mode];

  return (
    <div className={`min-h-screen bg-gradient-to-br ${colors.bg} transition-colors duration-700 flex flex-col`}>
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 max-w-md mx-auto w-full">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2 justify-center">
            🍅 番茄专注
          </h1>
          <p className="text-sm text-gray-500 mt-1">保持专注，高效工作</p>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-1 bg-white/60 backdrop-blur rounded-full p-1 mb-8 shadow-sm">
          {(Object.keys(MODE_LABELS) as TimerMode[]).map(m => (
            <button
              key={m}
              onClick={() => handleModeChange(m)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                mode === m
                  ? `${colors.btn} text-white shadow-sm`
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        {/* Timer Circle */}
        <div className="relative mb-8">
          <CircularProgress progress={progress} mode={mode} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-5xl font-mono font-bold ${colors.text} tracking-wider`}>
              {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
            </span>
            <span className="text-sm text-gray-400 mt-2">{MODE_LABELS[mode]}模式</span>
          </div>
        </div>

        {/* Control Buttons */}
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={handleReset}
            className={`w-12 h-12 rounded-full flex items-center justify-center ${colors.btnHover} transition-colors`}
            title="重置"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            onClick={isRunning ? handlePause : handleStart}
            className={`w-16 h-16 rounded-full flex items-center justify-center ${colors.btn} text-white shadow-lg transition-all transform hover:scale-105 active:scale-95`}
          >
            {isRunning ? (
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="6,3 20,12 6,21" />
              </svg>
            )}
          </button>

          <button
            onClick={() => setShowSettings(true)}
            className={`w-12 h-12 rounded-full flex items-center justify-center ${colors.btnHover} transition-colors`}
            title="设置"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
        </div>

        {/* Today's Stats */}
        <div className="w-full bg-white/60 backdrop-blur rounded-2xl p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">📊 今日统计</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center">
              <div className={`text-3xl font-bold ${colors.text}`}>{todayStats.focusSessions}</div>
              <div className="text-xs text-gray-500 mt-1">完成番茄数</div>
            </div>
            <div className="text-center">
              <div className={`text-3xl font-bold ${colors.text}`}>{todayStats.totalFocusMinutes}</div>
              <div className="text-xs text-gray-500 mt-1">专注分钟数</div>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
            <span>已完成 {completedPomodoros.current % 4}/4 个番茄进入长休息</span>
            <span>🔥 {completedPomodoros.current} 个番茄</span>
          </div>
        </div>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <SettingsPanel
          settings={settings}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
