const clueButtons = document.querySelectorAll(".sudoku-number");
const clueOverlay = document.querySelector("#clue-overlay");

const analyticsConsent = document.querySelector("#analytics-consent");
const privacySettings = document.querySelector("#privacy-settings");
const analyticsConsentKey = "site-analytics-consent";
const analyticsDoNotTrack =
  navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
const analyticsConfig = window.SUDOKU_LEADERBOARD_CONFIG;
const analyticsReady =
  analyticsConfig?.visitorAnalyticsEnabled === true &&
  Boolean(analyticsConfig.url && analyticsConfig.publishableKey);
if (privacySettings && !analyticsReady) privacySettings.hidden = true;
let analyticsActive = false;
let analyticsSessionId = "";
let analyticsStartedAt = 0;
let analyticsMaxScroll = 0;
let analyticsResumeClicked = false;
let analyticsInterval = null;

const currentScrollPercent = () => {
  const scrollableHeight =
    document.documentElement.scrollHeight - window.innerHeight;
  if (scrollableHeight <= 0) return 100;
  return Math.min(
    100,
    Math.round((window.scrollY / scrollableHeight) * 100),
  );
};

const sendVisitorAnalytics = (keepalive = false) => {
  if (!analyticsActive || !analyticsConfig?.url || !analyticsConfig?.publishableKey) return;

  analyticsMaxScroll = Math.max(analyticsMaxScroll, currentScrollPercent());
  fetch(`${analyticsConfig.url.replace(/\/$/, "")}/functions/v1/visitor-analytics`, {
    method: "POST",
    headers: {
      apikey: analyticsConfig.publishableKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      session_id: analyticsSessionId,
      duration_seconds: Math.floor((Date.now() - analyticsStartedAt) / 1000),
      max_scroll_percent: analyticsMaxScroll,
      resume_downloaded: analyticsResumeClicked,
    }),
    keepalive,
  }).catch((error) => {
    console.error("Could not save opted-in visitor analytics:", error);
  });
};

const startVisitorAnalytics = () => {
  if (!analyticsReady || analyticsActive) return;

  try {
    analyticsSessionId = window.sessionStorage.getItem("visitor-analytics-session") || "";
    if (!analyticsSessionId) {
      analyticsSessionId = crypto.randomUUID();
      window.sessionStorage.setItem("visitor-analytics-session", analyticsSessionId);
    }
  } catch {
    analyticsSessionId = crypto.randomUUID();
  }
  analyticsStartedAt = Date.now();
  analyticsMaxScroll = currentScrollPercent();
  analyticsActive = true;
  sendVisitorAnalytics();
  analyticsInterval = window.setInterval(() => sendVisitorAnalytics(), 15000);
};

const stopVisitorAnalytics = () => {
  if (!analyticsActive) return;
  sendVisitorAnalytics(true);
  analyticsActive = false;
  window.clearInterval(analyticsInterval);
};

if (analyticsConsent && privacySettings && analyticsReady) {
  let storedConsent = "";
  try {
    storedConsent = window.localStorage.getItem(analyticsConsentKey) || "";
  } catch {
    storedConsent = "";
  }

  if (!analyticsDoNotTrack && storedConsent === "accepted") {
    startVisitorAnalytics();
  } else if (!analyticsDoNotTrack && !storedConsent) {
    analyticsConsent.hidden = false;
  }

  document.querySelector("#analytics-accept").addEventListener("click", () => {
    try {
      window.localStorage.setItem(analyticsConsentKey, "accepted");
    } catch (error) {
      console.error("Could not save visitor analytics consent:", error);
    }
    analyticsConsent.hidden = true;
    startVisitorAnalytics();
  });

  document.querySelector("#analytics-decline").addEventListener("click", () => {
    try {
      window.localStorage.setItem(analyticsConsentKey, "declined");
    } catch (error) {
      console.error("Could not save visitor analytics preference:", error);
    }
    stopVisitorAnalytics();
    analyticsConsent.hidden = true;
  });

  privacySettings.addEventListener("click", () => {
    if (analyticsDoNotTrack) return;
    analyticsConsent.hidden = false;
  });

  document.addEventListener("scroll", () => {
    if (analyticsActive) {
      analyticsMaxScroll = Math.max(analyticsMaxScroll, currentScrollPercent());
    }
  }, { passive: true });

  document.querySelectorAll("a[download]").forEach((link) => {
    link.addEventListener("click", () => {
      if (!analyticsActive || !link.href.toLowerCase().includes("resume")) return;
      analyticsResumeClicked = true;
      sendVisitorAnalytics();
    });
  });

  window.addEventListener("pagehide", () => {
    sendVisitorAnalytics(true);
    window.clearInterval(analyticsInterval);
  });
}

if (clueOverlay) {
  const dialogTitle = document.querySelector("#clue-dialog-title");
  const dialogCopy = document.querySelector("#clue-dialog-copy");
  const closeButton = clueOverlay.querySelector(".clue-dialog-close");
  let activeClue = null;

  const closeClue = () => {
    if (!activeClue) return;
    const previousClue = activeClue;
    previousClue.setAttribute("aria-expanded", "false");
    activeClue = null;
    clueOverlay.hidden = true;
    document.body.classList.remove("dialog-open");
    previousClue.focus();
  };

  clueButtons.forEach((button) => {
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", clueOverlay.id);
    button.addEventListener("click", () => {
      activeClue?.setAttribute("aria-expanded", "false");
      activeClue = button;
      button.setAttribute("aria-expanded", "true");
      dialogTitle.textContent = button.getAttribute("aria-label").split(",").slice(1).join(",").trim();
      dialogCopy.textContent = button.dataset.tooltip;
      clueOverlay.hidden = false;
      document.body.classList.add("dialog-open");
      closeButton.focus();
    });
  });

  closeButton.addEventListener("click", closeClue);
  clueOverlay.addEventListener("click", (event) => {
    if (event.target === clueOverlay) closeClue();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !clueOverlay.hidden) closeClue();
  });
}

const dailyGrid = document.querySelector("#daily-grid");

if (dailyGrid) {
  const basePuzzle = [
    "530070000",
    "600195000",
    "098000060",
    "800060003",
    "400803001",
    "700020006",
    "060000280",
    "000419005",
    "000080079",
  ];
  const baseSolution = [
    "534678912",
    "672195348",
    "198342567",
    "859761423",
    "426853791",
    "713924856",
    "961537284",
    "287419635",
    "345286179",
  ];

  const date = new Date();
  const getWeekId = (value) => {
    const thursday = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
    thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7));
    const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
    const week = 1 + Math.round((thursday - firstThursday) / 604800000);
    return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
  };
  const weekId = getWeekId(date);
  const weekStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7));
  const weekStartKey = `${weekStart.getUTCFullYear()}-${String(weekStart.getUTCMonth() + 1).padStart(2, "0")}-${String(weekStart.getUTCDate()).padStart(2, "0")}`;
  const nextWeek = new Date(weekStart);
  nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
  window.setTimeout(() => window.location.reload(), nextWeek.getTime() - date.getTime() + 1000);
  const dateSeed = Array.from(weekId).reduce(
    (hash, character) => Math.imul(hash ^ character.charCodeAt(0), 16777619),
    2166136261,
  ) >>> 0;
  let randomSeed = dateSeed || 1;

  const random = () => {
    randomSeed ^= randomSeed << 13;
    randomSeed ^= randomSeed >>> 17;
    randomSeed ^= randomSeed << 5;
    return (randomSeed >>> 0) / 4294967296;
  };

  const shuffle = (values) => {
    const result = [...values];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
    }
    return result;
  };

  const shuffledGroups = () =>
    shuffle([0, 1, 2]).flatMap((group) =>
      shuffle([0, 1, 2]).map((offset) => group * 3 + offset),
    );

  const rowOrder = shuffledGroups();
  const columnOrder = shuffledGroups();
  const digitOrder = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const transpose = random() >= 0.5;
  const transformGrid = (source) =>
    Array.from({ length: 9 }, (_, row) =>
      Array.from({ length: 9 }, (_, column) => {
        const sourceRow = transpose ? columnOrder[column] : rowOrder[row];
        const sourceColumn = transpose ? rowOrder[row] : columnOrder[column];
        const value = Number(source[sourceRow][sourceColumn]);
        return value === 0 ? 0 : digitOrder[value - 1];
      }),
    );

  const puzzle = transformGrid(basePuzzle);
  const solution = transformGrid(baseSolution);
  const cells = [];

  for (let row = 0; row < 9; row += 1) {
    const rowElement = document.createElement("div");
    rowElement.className = "daily-row";
    rowElement.setAttribute("role", "row");

    for (let column = 0; column < 9; column += 1) {
      const index = row * 9 + column;
      const button = document.createElement("button");
      const given = puzzle[row][column] !== 0;
      button.className = given ? "daily-cell is-given" : "daily-cell";
      button.type = "button";
      button.setAttribute("role", "gridcell");
      button.setAttribute("aria-label", `Row ${row + 1}, column ${column + 1}${given ? `, given ${puzzle[row][column]}` : ", empty"}`);
      button.setAttribute("aria-selected", "false");
      button.dataset.index = String(index);
      if (given) {
        button.textContent = String(puzzle[row][column]);
        button.disabled = true;
      }
      rowElement.append(button);
      cells.push(button);
    }

    dailyGrid.append(rowElement);
  }

  const errorsDisplay = document.querySelector("#daily-errors");
  const timeDisplay = document.querySelector("#daily-time");
  const statusDisplay = document.querySelector("#daily-status");
  const notesToggle = document.querySelector("#notes-toggle");
  const identityForm = document.querySelector("#leaderboard-identity");
  const dailyUsername = document.querySelector("#daily-username");
  const identityStatus = document.querySelector("#identity-status");
  const leaderboardForm = document.querySelector("#leaderboard-form");
  const leaderboardStatus = document.querySelector("#leaderboard-status");
  const leaderboardList = document.querySelector("#leaderboard-list");
  const leaderboardWeek = document.querySelector("#leaderboard-week");
  const entries = puzzle.flat();
  const notes = Array.from({ length: 81 }, () => new Set());
  const progressStorageKey = `sudoku-progress-${weekId}`;
  let errors = 0;
  let selectedIndex = null;
  let startedAt = null;
  let elapsedSeconds = 0;
  let timer = null;
  let solved = false;
  let notesMode = false;
  let completedSeconds = 0;
  let currentUsername = "";

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  };

  const getElapsedSeconds = () =>
    elapsedSeconds + (startedAt ? Math.floor((Date.now() - startedAt) / 1000) : 0);

  const saveProgress = () => {
    try {
      window.localStorage.setItem(
        progressStorageKey,
        JSON.stringify({
          weekId,
          username: currentUsername,
          entries,
          notes: notes.map((cellNotes) => [...cellNotes]),
          errors,
          elapsedSeconds: getElapsedSeconds(),
        }),
      );
    } catch {
      identityStatus.textContent = "Browser storage is unavailable. Progress may not survive a refresh.";
    }
  };

  try {
    const saved = window.localStorage.getItem(progressStorageKey);
    if (saved) {
      const progress = JSON.parse(saved);
      const validName =
        progress.username === "" ||
        (typeof progress.username === "string" &&
          progress.username.trim().length >= 2 &&
          progress.username.trim().length <= 20 &&
          !/[\u0000-\u001f\u007f]/.test(progress.username));
      const validEntries =
        Array.isArray(progress.entries) &&
        progress.entries.length === 81 &&
        progress.entries.every(
          (value, index) =>
            Number.isInteger(value) &&
            value >= 0 &&
            value <= 9 &&
            (entries[index] === 0 || value === entries[index]),
        );
      const validNotes =
        Array.isArray(progress.notes) &&
        progress.notes.length === 81 &&
        progress.notes.every(
          (cellNotes, index) =>
            Array.isArray(cellNotes) &&
            (entries[index] === 0 || cellNotes.length === 0) &&
            cellNotes.every((value) => Number.isInteger(value) && value >= 1 && value <= 9),
        );

      if (
        progress.weekId === weekId &&
        validName &&
        validEntries &&
        validNotes &&
        Number.isInteger(progress.errors) &&
        progress.errors >= 0 &&
        Number.isInteger(progress.elapsedSeconds) &&
        progress.elapsedSeconds >= 0
      ) {
        currentUsername = typeof progress.username === "string" ? progress.username.trim() : "";
        dailyUsername.value = currentUsername;
        entries.splice(0, entries.length, ...progress.entries);
        progress.notes.forEach((cellNotes, index) => {
          cellNotes.forEach((value) => notes[index].add(value));
        });
        errors = progress.errors;
        elapsedSeconds = progress.elapsedSeconds;
        errorsDisplay.textContent = String(errors);
        timeDisplay.textContent = formatTime(elapsedSeconds);
        identityStatus.textContent = currentUsername
          ? `Username saved for this week's leaderboard.`
          : "Progress restored. Save a username if you'd like to join the leaderboard.";
      } else {
        identityStatus.textContent = "Saved progress couldn't be restored. You can still start a fresh puzzle.";
      }
    }
  } catch {
    identityStatus.textContent = "Browser storage is unavailable. Progress may not survive a refresh.";
  }

  leaderboardWeek.textContent = weekId;
  const leaderboardConfig = window.SUDOKU_LEADERBOARD_CONFIG;
  const supabaseReady =
    leaderboardConfig?.url &&
    leaderboardConfig?.publishableKey &&
    !leaderboardConfig.url.includes("YOUR_PROJECT");

  const supabaseRequest = async (functionName, body) => {
    const response = await fetch(
      `${leaderboardConfig.url.replace(/\/$/, "")}/rest/v1/rpc/${functionName}`,
      {
        method: "POST",
        headers: {
          apikey: leaderboardConfig.publishableKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );

    if (!response.ok) {
      const responseBody = await response.json().catch(() => null);
      throw new Error(responseBody?.message || `Leaderboard request failed (${response.status}).`);
    }

    return response.json();
  };

  const loadLeaderboard = async () => {
    if (!supabaseReady) {
      leaderboardStatus.textContent = "To enable shared scores, add your Supabase URL and publishable key in supabase-config.js, then run supabase/leaderboard.sql.";
      return;
    }

    leaderboardStatus.textContent = "Loading this week's scores…";
    try {
      const scores = await supabaseRequest("get_weekly_sudoku_leaderboard", {
        p_week_id: weekId,
      });
      leaderboardList.replaceChildren();

      if (!scores.length) {
        leaderboardStatus.textContent = "No scores yet this week. Be the first!";
        return;
      }

      scores.forEach((score) => {
        const item = document.createElement("li");
        const rank = document.createElement("span");
        const name = document.createElement("span");
        const time = document.createElement("strong");
        const scoreErrors = document.createElement("span");
        rank.className = "leaderboard-rank";
        name.className = "leaderboard-player";
        time.className = "leaderboard-time";
        scoreErrors.className = "leaderboard-errors";
        rank.textContent = String(score.player_rank);
        name.textContent = score.player_name;
        time.textContent = formatTime(score.elapsed_seconds);
        scoreErrors.textContent = `${score.errors} ${score.errors === 1 ? "error" : "errors"}`;
        item.append(rank, name, time, scoreErrors);
        leaderboardList.append(item);
      });
      leaderboardStatus.textContent = "";
    } catch (error) {
      leaderboardStatus.textContent = `Couldn't load scores: ${error.message}`;
    }
  };

  void loadLeaderboard();

  const updateTimer = () => {
    if (startedAt) {
      timeDisplay.textContent = formatTime(getElapsedSeconds());
      saveProgress();
    }
  };

  const startTimer = () => {
    if (solved || startedAt) return;
    startedAt = Date.now();
    timer = window.setInterval(updateTimer, 1000);
  };

  const selectCell = (index) => {
    cells.forEach((cell) => {
      cell.classList.remove("is-selected");
      cell.setAttribute("aria-selected", "false");
    });
    selectedIndex = index;
    cells[index].classList.add("is-selected");
    cells[index].setAttribute("aria-selected", "true");
  };

  const finishIfSolved = () => {
    if (entries.every((value, index) => value === solution[Math.floor(index / 9)][index % 9])) {
      solved = true;
      window.clearInterval(timer);
      completedSeconds = Math.max(1, getElapsedSeconds());
      elapsedSeconds = completedSeconds;
      startedAt = null;
      timeDisplay.textContent = formatTime(elapsedSeconds);
      statusDisplay.textContent = `Solved in ${timeDisplay.textContent}!`;
      leaderboardForm.hidden = false;
      leaderboardStatus.textContent = currentUsername
        ? "Submit your score to the weekly leaderboard."
        : "Save a username above the number pad to submit your score.";
      dailyGrid.setAttribute("aria-label", "This week's Sudoku puzzle, solved");
      saveProgress();
      return true;
    }
    return false;
  };

  const renderCell = (index) => {
    const cell = cells[index];
    const value = entries[index];
    cell.replaceChildren();

    if (value) {
      cell.textContent = String(value);
      return;
    }

    if (notes[index].size) {
      const noteGrid = document.createElement("span");
      noteGrid.className = "daily-notes-grid";
      noteGrid.setAttribute("aria-hidden", "true");
      for (let digit = 1; digit <= 9; digit += 1) {
        const note = document.createElement("span");
        note.textContent = notes[index].has(digit) ? String(digit) : "";
        noteGrid.append(note);
      }
      cell.append(noteGrid);
    }
  };

  const updateCellLabel = (index) => {
    const row = Math.floor(index / 9) + 1;
    const column = index % 9 + 1;
    const value = entries[index];
    const cellNotes = [...notes[index]].sort((a, b) => a - b);
    const content = value
      ? `${value}${value === solution[row - 1][column - 1] ? "" : ", incorrect"}`
      : cellNotes.length
        ? `notes ${cellNotes.join(", ")}`
        : "empty";
    cells[index].setAttribute("aria-label", `Row ${row}, column ${column}, ${content}`);
  };

  cells.forEach((cell, index) => {
    if (cell.disabled) return;
    renderCell(index);
    updateCellLabel(index);
    cell.classList.toggle(
      "is-error",
      entries[index] !== 0 && entries[index] !== solution[Math.floor(index / 9)][index % 9],
    );
  });

  solved = entries.every((value, index) => value === solution[Math.floor(index / 9)][index % 9]);
  if (solved) {
    completedSeconds = Math.max(1, elapsedSeconds);
    statusDisplay.textContent = `Solved in ${timeDisplay.textContent}!`;
    leaderboardForm.hidden = false;
    leaderboardStatus.textContent = currentUsername
      ? "Submit your score to the weekly leaderboard."
      : "Save a username above the number pad to submit your score.";
    dailyGrid.setAttribute("aria-label", "This week's Sudoku puzzle, solved");
  }

  const enterNote = (value) => {
    if (solved) return;
    if (selectedIndex === null || cells[selectedIndex].disabled) {
      statusDisplay.textContent = "Select an empty square first.";
      return;
    }
    if (entries[selectedIndex]) {
      statusDisplay.textContent = "Clear this square before adding notes.";
      return;
    }

    startTimer();
    if (notes[selectedIndex].has(value)) notes[selectedIndex].delete(value);
    else notes[selectedIndex].add(value);
    renderCell(selectedIndex);
    updateCellLabel(selectedIndex);
    statusDisplay.textContent = `Note ${value} ${notes[selectedIndex].has(value) ? "added" : "removed"}.`;
    saveProgress();
  };

  const enterValue = (value) => {
    if (solved) return;
    if (selectedIndex === null || cells[selectedIndex].disabled) {
      statusDisplay.textContent = "Select an empty square first.";
      return;
    }

    if (notesMode) {
      enterNote(value);
      return;
    }

    const previousValue = entries[selectedIndex];
    startTimer();
    entries[selectedIndex] = value;
    notes[selectedIndex].clear();
    renderCell(selectedIndex);
    cells[selectedIndex].classList.toggle("is-error", value !== solution[Math.floor(selectedIndex / 9)][selectedIndex % 9]);
    updateCellLabel(selectedIndex);

    if (value !== solution[Math.floor(selectedIndex / 9)][selectedIndex % 9] && previousValue !== value) {
      errors += 1;
      errorsDisplay.textContent = String(errors);
      statusDisplay.textContent = "Not quite. Try another number.";
    } else {
      statusDisplay.textContent = "";
    }

    if (!finishIfSolved()) saveProgress();
  };

  const clearValue = () => {
    if (solved) return;
    if (selectedIndex === null || cells[selectedIndex].disabled) return;
    entries[selectedIndex] = 0;
    notes[selectedIndex].clear();
    renderCell(selectedIndex);
    cells[selectedIndex].classList.remove("is-error");
    updateCellLabel(selectedIndex);
    statusDisplay.textContent = "Square cleared.";
    saveProgress();
  };

  identityForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const username = dailyUsername.value.trim();
    if (username.length < 2 || username.length > 20 || /[\u0000-\u001f\u007f]/.test(username)) {
      identityStatus.textContent = "Enter a username between 2 and 20 characters.";
      return;
    }

    currentUsername = username;
    identityStatus.textContent = "Username saved in this browser for this week.";
    saveProgress();
    if (solved) {
      leaderboardStatus.textContent = "Submit your score to the weekly leaderboard.";
    }
  });

  notesToggle.addEventListener("click", () => {
    notesMode = !notesMode;
    notesToggle.setAttribute("aria-pressed", String(notesMode));
    notesToggle.textContent = notesMode ? "✎ Notes on" : "✎ Notes off";
    statusDisplay.textContent = notesMode
      ? "Notes mode on. Choose numbers to add or remove pencil marks."
      : "Notes mode off. Chosen numbers fill the square.";
  });

  cells.forEach((cell, index) => {
    cell.addEventListener("click", () => {
      if (cell.disabled) {
        selectedIndex = null;
        cells.forEach((item) => {
          item.classList.remove("is-selected");
          item.setAttribute("aria-selected", "false");
        });
        return;
      }
      selectCell(index);
    });
    cell.addEventListener("focus", () => {
      if (!cell.disabled) selectCell(index);
    });
  });

  document.querySelectorAll("[data-entry]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.entry === "clear") clearValue();
      else enterValue(Number(button.dataset.entry));
    });
  });

  dailyGrid.addEventListener("keydown", (event) => {
    if (selectedIndex === null) return;
    if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      enterValue(Number(event.key));
    } else if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      clearValue();
    } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      const row = Math.floor(selectedIndex / 9);
      const column = selectedIndex % 9;
      const rowDelta = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
      const columnDelta = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      for (let distance = 1; distance <= 9; distance += 1) {
        const nextRow = (row + rowDelta * distance + 9) % 9;
        const nextColumn = (column + columnDelta * distance + 9) % 9;
        const nextIndex = nextRow * 9 + nextColumn;
        if (!cells[nextIndex].disabled) {
          selectCell(nextIndex);
          cells[nextIndex].focus();
          break;
        }
      }
    }
  });

  document.querySelector("#daily-reset").addEventListener("click", () => {
    window.clearInterval(timer);
    puzzle.flat().forEach((value, index) => {
      entries[index] = value;
    });
    errors = 0;
    selectedIndex = null;
    startedAt = null;
    timer = null;
    solved = false;
    errorsDisplay.textContent = "0";
    timeDisplay.textContent = "00:00";
    statusDisplay.textContent = "Ready when you are.";
    dailyGrid.setAttribute("aria-label", "This week's Sudoku puzzle");
    cells.forEach((cell, index) => {
      cell.classList.remove("is-selected", "is-error");
      cell.setAttribute("aria-selected", "false");
      if (!cell.disabled) {
        notes[index].clear();
        renderCell(index);
        updateCellLabel(index);
      }
    });
    notesMode = false;
    notesToggle.setAttribute("aria-pressed", "false");
    notesToggle.textContent = "✎ Notes off";
    completedSeconds = 0;
    leaderboardForm.hidden = true;
    statusDisplay.textContent = "Puzzle restarted.";
    saveProgress();
  });

  leaderboardForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const playerName = currentUsername;

    if (!supabaseReady) {
      leaderboardStatus.textContent = "To enable shared scores, add your Supabase URL and publishable key in supabase-config.js, then run supabase/leaderboard.sql.";
      return;
    }
    if (!solved || !playerName) {
      leaderboardStatus.textContent = playerName
        ? "Solve this week's puzzle before submitting."
        : "Save a username above the number pad before submitting.";
      return;
    }

    const submitButton = leaderboardForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    leaderboardStatus.textContent = "Submitting your score…";
    try {
      const result = await supabaseRequest("submit_weekly_sudoku_score", {
        p_player_name: playerName,
        p_elapsed_seconds: completedSeconds,
        p_errors: errors,
        p_puzzle_date: weekStartKey,
      });
      await loadLeaderboard();
      leaderboardStatus.textContent = result.length
        ? "Your score is on this week's board!"
        : "Your existing weekly score is already better. The board is up to date.";
    } catch (error) {
      leaderboardStatus.textContent = `Couldn't submit your score: ${error.message}`;
    } finally {
      submitButton.disabled = false;
    }
  });

  document.querySelector("#daily-date").textContent = `Week of ${new Intl.DateTimeFormat("en-SG", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${weekStartKey}T00:00:00Z`))}`;
}
