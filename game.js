from pathlib import Path

code = r'''const TOTAL = 50;

const grid = document.getElementById("videoGrid");
const urlInput = document.getElementById("videoUrls");
const statusBox = document.getElementById("status");

const players = Array(TOTAL).fill(null);
const videoIds = Array(TOTAL).fill(null);
const states = Array(TOTAL).fill("Empty");

let apiReady = false;
let muted = true;
let autoPlayRequested = false;

function setStatus(message) {
  statusBox.textContent = message;
}

function extractVideoId(url) {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    let id = "";

    if (host === "youtu.be") {
      id = parsed.pathname.split("/").filter(Boolean)[0] || "";
    } else if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com"
    ) {
      if (parsed.pathname === "/watch") {
        id = parsed.searchParams.get("v") || "";
      } else {
        const parts = parsed.pathname.split("/").filter(Boolean);
        if (["shorts", "embed", "live"].includes(parts[0])) {
          id = parts[1] || "";
        }
      }
    }

    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function updateStats() {
  document.getElementById("playingCount").textContent =
    states.filter(state => state === "Playing").length;

  document.getElementById("loadedCount").textContent =
    players.filter(Boolean).length;
}

function setCardStatus(index, value) {
  states[index] = value;
  const element = document.getElementById(`status-${index}`);
  if (element) element.textContent = value;
  updateStats();
}

function createCards() {
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < TOTAL; i++) {
    const card = document.createElement("div");
    card.className = "video-card";

    card.innerHTML = `
      <div class="video-title">
        <span>Video ${i + 1}</span>
        <span class="video-status" id="status-${i}">Empty</span>
      </div>

      <div class="player" id="player-${i}">
        <div id="yt-player-${i}" class="yt-player-placeholder">
          <div class="placeholder-message">Paste a video URL</div>
        </div>
      </div>

      <div class="card-controls">
        <button class="primary" data-action="play" data-index="${i}">Play</button>
        <button data-action="pause" data-index="${i}">Pause</button>
        <button data-action="mute" data-index="${i}">Mute</button>
      </div>
    `;

    fragment.appendChild(card);
  }

  grid.appendChild(fragment);
}

function createPlayer(index) {
  if (!apiReady || !videoIds[index] || players[index]) return;

  const target = document.getElementById(`yt-player-${index}`);
  if (!target) return;

  target.innerHTML = "";

  players[index] = new YT.Player(target, {
    width: "100%",
    height: "100%",
    videoId: videoIds[index],
    playerVars: {
      autoplay: autoPlayRequested ? 1 : 0,
      controls: 1,
      playsinline: 1,
      rel: 0,
      mute: 1,
      enablejsapi: 1
    },
    events: {
      onReady: event => {
        event.target.mute();
        setCardStatus(index, "Ready");

        if (autoPlayRequested) {
          event.target.playVideo();
        }
      },
      onStateChange: event => {
        if (event.data === YT.PlayerState.PLAYING) {
          setCardStatus(index, "Playing");
        } else if (event.data === YT.PlayerState.PAUSED) {
          setCardStatus(index, "Paused");
        } else if (event.data === YT.PlayerState.ENDED) {
          setCardStatus(index, "Ended");
        } else if (event.data === YT.PlayerState.BUFFERING) {
          setCardStatus(index, "Buffering");
        } else if (event.data === YT.PlayerState.CUED) {
          setCardStatus(index, "Ready");
        }
      },
      onError: event => {
        const messages = {
          2: "Invalid video",
          5: "HTML5 playback error",
          100: "Video unavailable",
          101: "Embedding disabled",
          150: "Embedding disabled"
        };
        setCardStatus(index, messages[event.data] || "Playback error");
      }
    }
  });
}

function resetPlayer(index) {
  if (players[index]) {
    try {
      players[index].destroy();
    } catch (error) {
      console.warn(`Could not destroy player ${index + 1}:`, error);
    }
  }

  players[index] = null;
  videoIds[index] = null;
  setCardStatus(index, "Empty");

  const target = document.getElementById(`player-${index}`);
  if (target) {
    target.innerHTML = `
      <div id="yt-player-${index}" class="yt-player-placeholder">
        <div class="placeholder-message">Paste a video URL</div>
      </div>
    `;
  }
}

function loadVideos() {
  const urls = urlInput.value
    .split(/\r?\n/)
    .map(url => url.trim())
    .filter(Boolean);

  if (!urls.length) {
    setStatus("Please paste at least one YouTube URL.");
    return;
  }

  if (urls.length > TOTAL) {
    setStatus("Maximum limit is 50 video URLs.");
    return;
  }

  autoPlayRequested = false;

  for (let i = 0; i < TOTAL; i++) {
    resetPlayer(i);
  }

  let valid = 0;
  let invalid = 0;

  urls.forEach((url, index) => {
    const id = extractVideoId(url);

    if (!id) {
      invalid++;
      setCardStatus(index, "Invalid URL");
      return;
    }

    videoIds[index] = id;
    valid++;
    setCardStatus(index, "Waiting");
    createPlayer(index);
  });

  if (valid === 0) {
    setStatus("No valid YouTube URLs found. Check your links.");
  } else {
    setStatus(
      `${valid} valid video URL(s) found. ` +
      `${invalid} invalid URL(s). ` +
      (apiReady ? "Players are loading." : "Waiting for YouTube API.")
    );
  }
}

function playVideo(index) {
  const player = players[index];

  if (!player || !videoIds[index]) {
    setStatus(`Video ${index + 1} is not loaded or ready yet.`);
    return;
  }

  player.mute();
  player.playVideo();
}

function pauseVideo(index) {
  if (players[index]) {
    players[index].pauseVideo();
  }
}

function muteVideo(index) {
  if (players[index]) {
    playerSafeMute(players[index]);
  }
}

function playerSafeMute(player) {
  try {
    player.mute();
  } catch (error) {
    console.warn("Mute command failed:", error);
  }
}

function playAll() {
  autoPlayRequested = true;

  if (!apiReady) {
    setStatus("YouTube API is still loading. Try again in a moment.");
    return;
  }

  let count = 0;

  players.forEach(player => {
    if (player) {
      player.mute();
      player.playVideo();
      count++;
    }
  });

  setStatus(
    `${count} player(s) received a muted playback request. ` +
    "Browser and YouTube restrictions may prevent some from playing."
  );
}

function pauseAll() {
  autoPlayRequested = false;

  players.forEach(player => {
    if (player) player.pauseVideo();
  });

  setStatus("Pause command sent to all loaded videos.");
}

function muteAll() {
  muted = !muted;

  players.forEach(player => {
    if (!player) return;

    if (muted) {
      player.mute();
    } else {
      player.unMute();
    }
  });

  document.getElementById("muteBtn").textContent =
    muted ? "Mute All" : "Unmute All";

  setStatus(muted ? "All loaded players muted." : "Unmute requested.");
}

document.getElementById("loadBtn").addEventListener("click", loadVideos);
document.getElementById("autoBtn").addEventListener("click", playAll);
document.getElementById("pauseBtn").addEventListener("click", pauseAll);
document.getElementById("muteBtn").addEventListener("click", muteAll);

grid.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const index = Number(button.dataset.index);
  if (!Number.isInteger(index) || index < 0 || index >= TOTAL) return;

  switch (button.dataset.action) {
    case "play":
      playVideo(index);
      break;
    case "pause":
      pauseVideo(index);
      break;
    case "mute":
      muteVideo(index);
      break;
  }
});

window.onYouTubeIframeAPIReady = function () {
  apiReady = true;

  videoIds.forEach((id, index) => {
    if (id) createPlayer(index);
  });

  setStatus("YouTube API ready. Paste links and select Load Videos.");
};

createCards();
updateStats();
'''
path = Path("/mnt/data/game.js")
path.write_text(code, encoding="utf-8")
print(f"Created: {path} ({path.stat().st_size} bytes)")
