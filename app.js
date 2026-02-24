(() => {
  'use strict';

  // ===== Configuration =====
  const MODES = {
    work:       { duration: 25 * 60, label: 'FOCUS TIME',  title: 'Focus' },
    shortBreak: { duration:  5 * 60, label: 'SHORT BREAK', title: 'Short Break' },
    longBreak:  { duration: 15 * 60, label: 'LONG BREAK',  title: 'Long Break' },
  };

  const SESSIONS_BEFORE_LONG_BREAK = 4;
  const CIRCUMFERENCE = 2 * Math.PI * 120; // matches SVG circle r=120

  // ===== State =====
  let currentMode = 'work';
  let timeRemaining = MODES.work.duration;
  let totalTime = MODES.work.duration;
  let isRunning = false;
  let intervalId = null;
  let completedSessions = 0;

  // ===== DOM References =====
  const timerTime     = document.getElementById('timer-time');
  const timerLabel    = document.getElementById('timer-label');
  const progressCircle = document.getElementById('progress-circle');
  const btnStart      = document.getElementById('btn-start');
  const btnReset      = document.getElementById('btn-reset');
  const btnSkip       = document.getElementById('btn-skip');
  const modeTabs      = document.getElementById('mode-tabs');
  const sessionDots   = document.getElementById('session-dots');
  const timerContainer = document.getElementById('timer-container');
  const iconPlay      = btnStart.querySelector('.icon-play');
  const iconPause     = btnStart.querySelector('.icon-pause');

  // ===== Utility =====
  function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  function setProgress(fraction) {
    // fraction: 1 = full, 0 = empty
    const offset = CIRCUMFERENCE * (1 - fraction);
    progressCircle.style.strokeDasharray = CIRCUMFERENCE;
    progressCircle.style.strokeDashoffset = offset;
  }

  // ===== Render =====
  function render() {
    timerTime.textContent = formatTime(timeRemaining);
    timerLabel.textContent = MODES[currentMode].label;

    const fraction = timeRemaining / totalTime;
    setProgress(fraction);

    // Update page title
    document.title = `${formatTime(timeRemaining)} — ${MODES[currentMode].title}`;

    // Play / Pause icon
    if (isRunning) {
      iconPlay.style.display = 'none';
      iconPause.style.display = 'block';
    } else {
      iconPlay.style.display = 'block';
      iconPause.style.display = 'none';
    }

    // Active tab
    modeTabs.querySelectorAll('.mode-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.mode === currentMode);
    });

    // Body class for color theming
    document.body.className = `mode-${currentMode}`;

    // Session dots
    const dots = sessionDots.querySelectorAll('.session-dot');
    dots.forEach((dot, i) => {
      dot.classList.remove('completed', 'active');
      if (i < completedSessions) {
        dot.classList.add('completed');
      } else if (i === completedSessions && currentMode === 'work') {
        dot.classList.add('active');
      }
    });
  }

  // ===== Timer Control =====
  function startTimer() {
    if (isRunning) return;
    isRunning = true;
    intervalId = setInterval(tick, 1000);
    render();
  }

  function pauseTimer() {
    isRunning = false;
    clearInterval(intervalId);
    intervalId = null;
    render();
  }

  function resetTimer() {
    pauseTimer();
    timeRemaining = MODES[currentMode].duration;
    totalTime = MODES[currentMode].duration;
    render();
  }

  function tick() {
    if (timeRemaining <= 0) {
      onTimerComplete();
      return;
    }
    timeRemaining--;
    render();
  }

  function switchMode(mode, autoStart = false) {
    pauseTimer();
    currentMode = mode;
    timeRemaining = MODES[mode].duration;
    totalTime = MODES[mode].duration;
    render();
    if (autoStart) {
      startTimer();
    }
  }

  function onTimerComplete() {
    pauseTimer();
    playAlarmSound();

    // Animate the ring
    timerContainer.classList.add('complete');
    setTimeout(() => timerContainer.classList.remove('complete'), 700);

    // Notification
    if (Notification.permission === 'granted') {
      const body = currentMode === 'work'
        ? 'Great work! Time for a break.'
        : 'Break is over. Let\'s focus!';
      new Notification('Pomodoro Timer', { body, icon: '🍅' });
    }

    // Advance state
    if (currentMode === 'work') {
      completedSessions++;
      if (completedSessions >= SESSIONS_BEFORE_LONG_BREAK) {
        completedSessions = 0;
        switchMode('longBreak');
      } else {
        switchMode('shortBreak');
      }
    } else {
      switchMode('work');
    }
  }

  function skipSession() {
    onTimerComplete();
  }

  // ===== Audio (Web Audio API) =====
  function playAlarmSound() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();

      // Play three ascending tones
      [0, 200, 400].forEach((delay, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = 'sine';
        osc.frequency.value = 520 + i * 120;

        const startTime = ctx.currentTime + delay / 1000;
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.3, startTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);

        osc.start(startTime);
        osc.stop(startTime + 0.5);
      });
    } catch (e) {
      console.warn('Audio not available', e);
    }
  }

  // ===== Event Listeners =====
  btnStart.addEventListener('click', () => {
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  });

  btnReset.addEventListener('click', resetTimer);
  btnSkip.addEventListener('click', skipSession);

  modeTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.mode-tab');
    if (!tab) return;
    switchMode(tab.dataset.mode);
  });

  // Request notification permission on first interaction
  document.addEventListener('click', () => {
    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, { once: true });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return; // don't capture while typing

    switch (e.code) {
      case 'Space':
        e.preventDefault();
        isRunning ? pauseTimer() : startTimer();
        break;
      case 'KeyR':
        resetTimer();
        break;
      case 'KeyS':
        skipSession();
        break;
      case 'Digit1':
        switchMode('work');
        break;
      case 'Digit2':
        switchMode('shortBreak');
        break;
      case 'Digit3':
        switchMode('longBreak');
        break;
    }
  });

  // ===== Init =====
  setProgress(1);
  render();
})();
