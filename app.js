(() => {
  "use strict";

  const STORAGE_KEY = "pomodoro-focus-state-v1";
  const DEFAULT_MINUTES = Object.freeze({ focus: 25, short: 5, long: 15 });
  const MODE_INFO = Object.freeze({
    focus: { label: "专注时间", active: "专注中 · 保持节奏" },
    short: { label: "短休息", active: "休息中 · 放松一下" },
    long: { label: "长休息", active: "休息中 · 好好恢复" },
  });
  const CYCLE_LENGTH = 4;
  const MAX_MINUTES = 180;
  const RADIUS = 106;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

  const elements = {};
  let state;
  let toastTimeoutId;
  let lastSavedBucket;

  function init() {
    elements.body = document.body;
    elements.time = document.getElementById("time");
    elements.modeLabel = document.getElementById("mode-label");
    elements.statusText = document.getElementById("status-text");
    elements.progress = document.getElementById("dial-progress");
    elements.toggle = document.getElementById("toggle");
    elements.toggleText = document.getElementById("toggle-text");
    elements.toggleIcon = document.getElementById("toggle-icon");
    elements.reset = document.getElementById("reset");
    elements.modeButtons = Array.from(document.querySelectorAll(".mode-button"));
    elements.settings = document.getElementById("settings");
    elements.settingsForm = document.getElementById("settings-form");
    elements.formError = document.getElementById("form-error");
    fields();
    elements.todayDate = document.getElementById("today-date");
    elements.focusCount = document.getElementById("focus-count");
    elements.focusMinutes = document.getElementById("today-focus-minutes");
    elements.cycleNote = document.getElementById("cycle-note");
    elements.restoreDefaults = document.getElementById("restore-defaults");
    elements.toast = document.getElementById("toast");

    const loaded = readState();
    state = loaded.state;

    bindEvents();
    renderAll();
    if (loaded.message) announce(loaded.message);

    setInterval(tick, 250);
    saveState();
  }

  function fields() {
    elements.minutes = {
      focus: document.getElementById("focus-minutes"),
      short: document.getElementById("short-minutes"),
      long: document.getElementById("long-minutes"),
    };
  }

  function bindEvents() {
    elements.modeButtons.forEach((button) => {
      button.addEventListener("click", () => switchMode(button.dataset.mode));
    });

    elements.toggle.addEventListener("click", toggleTimer);
    elements.reset.addEventListener("click", resetTimer);

    elements.settings.addEventListener("toggle", () => {
      if (elements.settings.open) {
        syncSettingsInputs();
        elements.formError.textContent = "";
      }
    });

    elements.settingsForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const minutes = {
        focus: toInteger(elements.minutes.focus.value, NaN),
        short: toInteger(elements.minutes.short.value, NaN),
        long: toInteger(elements.minutes.long.value, NaN),
      };

      if (Object.values(minutes).some((value) => !Number.isInteger(value) || value < 1 || value > MAX_MINUTES)) {
        elements.formError.textContent = `请输入 1 到 ${MAX_MINUTES} 之间的整数分钟。`;
        return;
      }

      elements.formError.textContent = "";
      applySettings(minutes);
      elements.settings.open = false;
      announce(state.running ? "时长已保存，将在下一次计时生效" : "时长已更新");
    });

    elements.restoreDefaults.addEventListener("click", () => {
      syncSettingsInputs(DEFAULT_MINUTES);
      applySettings({ ...DEFAULT_MINUTES });
      elements.settings.open = false;
      announce("已恢复默认时长");
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") tick();
      saveState();
    });

    window.addEventListener("pagehide", saveState);
  }

  function createInitialState() {
    const settings = { ...DEFAULT_MINUTES };
    const duration = settings.focus * 60;
    return {
      settings,
      mode: "focus",
      remaining: duration,
      plannedSeconds: duration,
      running: false,
      endsAt: null,
      cycle: 0,
      stats: { date: todayKey(), completed: 0, seconds: 0 },
    };
  }

  function readState() {
    let raw;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      return { state: createInitialState(), message: null };
    }

    if (!raw) return { state: createInitialState(), message: null };

    try {
      const saved = JSON.parse(raw);
      const settings = normalizeSettings(saved.settings);
      const mode = MODE_INFO[saved.mode] ? saved.mode : "focus";
      const defaultDuration = settings[mode] * 60;
      const plannedSeconds = clamp(toInteger(saved.plannedSeconds, defaultDuration), 60, MAX_MINUTES * 60);
      const savedStats = saved.stats && typeof saved.stats === "object" ? saved.stats : {};
      const stats = {
        date: /^\d{4}-\d{2}-\d{2}$/.test(savedStats.date) ? savedStats.date : todayKey(),
        completed: Math.max(0, toInteger(savedStats.completed, 0)),
        seconds: Math.max(0, toInteger(savedStats.seconds, 0)),
      };
      ensureToday(stats);

      const current = {
        settings,
        mode,
        remaining: clamp(toInteger(saved.remaining, plannedSeconds), 0, plannedSeconds),
        plannedSeconds,
        running: false,
        endsAt: null,
        cycle: Math.max(0, toInteger(saved.cycle, 0)),
        stats,
      };

      if (saved.running === true && Number.isFinite(saved.endsAt)) {
        current.endsAt = saved.endsAt;
        const left = getRemaining(current);
        if (left <= 0) return { state: current, message: advanceMode(current) };
        current.remaining = left;
        current.running = true;
      }

      return { state: current, message: null };
    } catch {
      return { state: createInitialState(), message: null };
    }
  }

  function saveState() {
    if (!state) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          settings: state.settings,
          mode: state.mode,
          remaining: getRemaining(state),
          plannedSeconds: state.plannedSeconds,
          running: state.running,
          endsAt: state.endsAt,
          cycle: state.cycle,
          stats: state.stats,
        })
      );
    } catch {
      // Storage may be unavailable in private or restricted browsing contexts.
    }
  }

  function normalizeSettings(input) {
    const result = { ...DEFAULT_MINUTES };
    if (!input || typeof input !== "object") return result;
    Object.keys(result).forEach((mode) => {
      result[mode] = clamp(toInteger(input[mode], result[mode]), 1, MAX_MINUTES);
    });
    return result;
  }

  function switchMode(mode) {
    if (!MODE_INFO[mode] || mode === state.mode) return;
    state.mode = mode;
    state.running = false;
    state.endsAt = null;
    state.plannedSeconds = state.settings[mode] * 60;
    state.remaining = state.plannedSeconds;
    persistAndRender();
  }

  function toggleTimer() {
    if (state.running) {
      state.remaining = getRemaining(state);
      state.running = false;
      state.endsAt = null;
    } else {
      if (state.remaining <= 0) state.remaining = state.plannedSeconds;
      state.endsAt = Date.now() + state.remaining * 1000;
      state.running = true;
    }
    persistAndRender();
  }

  function resetTimer() {
    state.running = false;
    state.endsAt = null;
    state.plannedSeconds = state.settings[state.mode] * 60;
    state.remaining = state.plannedSeconds;
    persistAndRender();
    announce("计时已重置");
  }

  function applySettings(minutes) {
    state.settings = { ...minutes };
    if (!state.running) {
      state.plannedSeconds = state.settings[state.mode] * 60;
      state.remaining = state.plannedSeconds;
    }
    persistAndRender();
  }

  function tick() {
    if (!state) return;

    if (state.stats.date !== todayKey()) {
      ensureToday(state.stats);
      saveState();
      renderStats();
    }

    if (!state.running) return;

    const left = getRemaining(state);
    if (left <= 0) {
      const message = advanceMode(state);
      persistAndRender();
      announce(message);
      return;
    }

    state.remaining = left;
    renderTimer();

    const bucket = Math.floor(Date.now() / 5000);
    if (bucket !== lastSavedBucket) {
      lastSavedBucket = bucket;
      saveState();
    }
  }

  function advanceMode(current) {
    ensureToday(current.stats);
    let message;

    if (current.mode === "focus") {
      current.stats.completed += 1;
      current.stats.seconds += current.plannedSeconds;
      current.cycle += 1;
      const nextMode = current.cycle % CYCLE_LENGTH === 0 ? "long" : "short";
      message = nextMode === "long" ? "完成 4 个番茄，来一次长休息吧" : "专注完成，休息一下吧";
      current.mode = nextMode;
    } else {
      current.mode = "focus";
      message = "休息结束，开始新的专注吧";
    }

    current.running = false;
    current.endsAt = null;
    current.plannedSeconds = current.settings[current.mode] * 60;
    current.remaining = current.plannedSeconds;
    return message;
  }

  function getRemaining(current) {
    if (!current.running || !Number.isFinite(current.endsAt)) {
      return Math.max(0, current.remaining);
    }
    return Math.max(0, Math.ceil((current.endsAt - Date.now()) / 1000));
  }

  function renderAll() {
    renderMode();
    renderTimer();
    renderStats();
    syncSettingsInputs();
  }

  function renderMode() {
    elements.body.dataset.mode = state.mode;
    elements.modeLabel.textContent = MODE_INFO[state.mode].label;
    elements.modeButtons.forEach((button) => {
      const active = button.dataset.mode === state.mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function renderTimer() {
    const remaining = getRemaining(state);
    const ratio = clamp(remaining / Math.max(1, state.plannedSeconds), 0, 1);
    const paused = !state.running && remaining < state.plannedSeconds;

    elements.time.textContent = formatTime(remaining);
    elements.statusText.textContent = state.running
      ? MODE_INFO[state.mode].active
      : paused
        ? "已暂停"
        : "准备开始";
    elements.toggleText.textContent = state.running ? "暂停" : paused ? "继续" : "开始";
    elements.toggleIcon.textContent = state.running ? "Ⅱ" : "▶";
    elements.toggle.setAttribute("aria-label", state.running ? "暂停计时" : paused ? "继续计时" : "开始计时");
    elements.progress.style.strokeDasharray = String(CIRCUMFERENCE);
    elements.progress.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - ratio));
    document.title = state.running
      ? `${formatTime(remaining)} · ${MODE_INFO[state.mode].label}`
      : "番茄专注";
  }

  function renderStats() {
    ensureToday(state.stats);
    elements.todayDate.textContent = new Intl.DateTimeFormat("zh-CN", {
      month: "long",
      day: "numeric",
      weekday: "short",
    }).format(new Date());
    elements.focusCount.textContent = String(state.stats.completed);
    elements.focusMinutes.textContent = String(Math.round(state.stats.seconds / 60));

    const leftInCycle = CYCLE_LENGTH - (state.cycle % CYCLE_LENGTH);
    elements.cycleNote.textContent = `再完成 ${leftInCycle} 个番茄进入长休息`;
  }

  function syncSettingsInputs(source) {
    const values = source || state.settings;
    Object.keys(elements.minutes).forEach((mode) => {
      elements.minutes[mode].value = String(values[mode]);
    });
  }

  function persistAndRender() {
    saveState();
    renderMode();
    renderTimer();
    renderStats();
  }

  function announce(message) {
    window.clearTimeout(toastTimeoutId);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimeoutId = window.setTimeout(() => {
      elements.toast.classList.remove("is-visible");
    }, 3200);
  }

  function ensureToday(stats) {
    const today = todayKey();
    if (stats.date !== today) {
      stats.date = today;
      stats.completed = 0;
      stats.seconds = 0;
    }
  }

  function todayKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function toInteger(value, fallback) {
    if (value === null || value === undefined || value === "") return fallback;
    const number = Number(value);
    return Number.isFinite(number) ? Math.trunc(number) : fallback;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
