// web/src/core/polling.js
// Shared visibility-aware polling and animation interval controller.
// Uses a single document visibilitychange listener across all active controllers,
// enforces per-controller single-flight async execution, and runs stale catch-up on resume.

const activeControllers = new Set();
let visibilityListenerAttached = false;
let attachedDocument = null;

function isDocumentHidden() {
  return typeof document !== "undefined" && Boolean(document.hidden);
}

function handleGlobalVisibilityChange() {
  const visible = !isDocumentHidden();
  for (const controller of Array.from(activeControllers)) {
    controller.sync({ fromVisibilityResume: visible });
  }
}

function ensureVisibilityListener() {
  if (typeof document === "undefined" || typeof document.addEventListener !== "function") {
    return;
  }
  if (visibilityListenerAttached && attachedDocument === document) {
    return;
  }
  if (visibilityListenerAttached && attachedDocument && typeof attachedDocument.removeEventListener === "function") {
    attachedDocument.removeEventListener("visibilitychange", handleGlobalVisibilityChange);
  }
  document.addEventListener("visibilitychange", handleGlobalVisibilityChange);
  visibilityListenerAttached = true;
  attachedDocument = document;
}

function maybeDetachVisibilityListener() {
  if (activeControllers.size > 0) return;
  if (visibilityListenerAttached && attachedDocument && typeof attachedDocument.removeEventListener === "function") {
    attachedDocument.removeEventListener("visibilitychange", handleGlobalVisibilityChange);
  }
  visibilityListenerAttached = false;
  attachedDocument = null;
}

/**
 * Creates a visibility-aware, single-flight managed interval controller.
 *
 * @param {Function} callback - Sync or async function to run on each tick.
 * @param {number} intervalMs - Interval duration in milliseconds.
 * @param {Object} [options]
 * @param {() => boolean} [options.shouldRun] - Predicate checked before running/scheduling.
 * @param {boolean} [options.pauseWhenHidden=true] - Pause timer while document.hidden is true.
 * @param {boolean} [options.runOnResumeIfStale=true] - Run once immediately on resume when elapsed >= intervalMs.
 * @param {boolean} [options.runImmediatelyOnResume=false] - Always run once immediately on visibility resume.
 * @param {boolean} [options.immediate=false] - Run once immediately when start() is called.
 * @param {(timerId: any) => void} [options.onTimerChange] - Hook notified when underlying setInterval ID changes.
 * @param {() => number} [options.now] - Clock function (defaults to Date.now) for deterministic tests.
 */
export function createManagedInterval(callback, intervalMs, options = {}) {
  const {
    shouldRun = () => true,
    pauseWhenHidden = true,
    runOnResumeIfStale = true,
    runImmediatelyOnResume = false,
    immediate = false,
    onTimerChange = null,
    now = () => Date.now()
  } = options;

  let active = false;
  let timerId = null;
  let inFlight = false;
  let lastRunAt = 0;

  function notifyTimer(nextId) {
    timerId = nextId;
    if (typeof onTimerChange === "function") {
      onTimerChange(timerId);
    }
  }

  function clearTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      notifyTimer(null);
    }
  }

  function canRun() {
    if (!active) return false;
    if (pauseWhenHidden && isDocumentHidden()) return false;
    try {
      return Boolean(shouldRun());
    } catch {
      return false;
    }
  }

  function invoke() {
    if (!canRun() || inFlight) return null;

    inFlight = true;
    lastRunAt = now();
    try {
      const result = callback();
      if (result && typeof result.then === "function") {
        const settled = Promise.resolve(result).finally(() => {
          inFlight = false;
        });
        // Prevent unhandled rejections from background ticks while keeping caller-visible behavior safe
        settled.catch(() => {});
        return settled;
      }
      inFlight = false;
      return result;
    } catch {
      inFlight = false;
      return null;
    }
  }

  function startTimer() {
    if (timerId !== null) return;
    const id = setInterval(() => {
      if (!canRun()) {
        clearTimer();
        return;
      }
      invoke();
    }, intervalMs);
    notifyTimer(id);
  }

  const controller = {
    start() {
      if (!active) {
        active = true;
        lastRunAt = now();
        activeControllers.add(controller);
        ensureVisibilityListener();
        if (immediate && canRun()) {
          invoke();
        }
      }
      controller.sync();
      return controller;
    },

    stop() {
      active = false;
      clearTimer();
      activeControllers.delete(controller);
      maybeDetachVisibilityListener();
      return controller;
    },

    sync({ fromVisibilityResume = false } = {}) {
      if (!active) {
        clearTimer();
        return controller;
      }

      if (!canRun()) {
        clearTimer();
        return controller;
      }

      if (timerId === null) {
        const elapsed = now() - lastRunAt;
        const isStale = elapsed >= intervalMs;
        if ((fromVisibilityResume && runImmediatelyOnResume) || (runOnResumeIfStale && isStale)) {
          invoke();
        }
        startTimer();
      }
      return controller;
    },

    markRun() {
      lastRunAt = now();
      return controller;
    },

    isActive() {
      return active;
    },

    isRunning() {
      return timerId !== null;
    },

    isInFlight() {
      return inFlight;
    },

    getTimerId() {
      return timerId;
    }
  };

  return controller;
}

export function getActiveControllerCount() {
  return activeControllers.size;
}

export function hasVisibilityListener() {
  return visibilityListenerAttached;
}
