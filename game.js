from pathlib import Path

code = r'''(() => {
  "use strict";

  const TOTAL = 50;
  const players = Array(TOTAL).fill(null);
  const videoIds = Array(TOTAL).fill(null);
  const states = Array(TOTAL).fill("Empty");

  let apiReady = false;
  let autoPlayRequested = false;
  let allMuted = true;

  function byId(id) {
    return document.getElementById(id);
  }

  function setStatus(message) {
    const el = byId("status");
    if (el) el.textContent = message;
  }

  function updateStats() {
    const playing = states.filter(s => s === "Playing").length;
    const loaded = videoIds.filter(Boolean).length;
    if (byId("playingCount")) byId("playingCount").textContent = playing;
    if (byId("loadedCount")) byId("loadedCount").textContent = loaded;
  }

  function setCardStatus(index, value) {
    states[index] = value;
    const el = byId(`status-${index}`);
    if (el) el.textContent = value;
    updateStats();
  }

  function extractVideoId(rawUrl) {
    try {
      const url = new URL(rawUrl.trim());
      const host = url.hostname.toLowerCase().replace(/^www\./, "");
      let id = "";

      if (host === "youtu.be") {
        id = url.pathname.split("/").filter(Boolean)[0] || "";
      } else if (
        host === "youtube.com" ||
        host === "m.youtube.com" ||
        host === "music.youtube.com"
      ) {
        if (url.pathname === "/watch") {
          id = url.searchParams.get("v") || "";
        } else {
          const parts = url.pathname.split("/").filter(Boolean);
          if (["shorts", "embed", "live"].includes(parts[0])) {
            id = parts[1] || "";
          }
        }
      }

      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    } catch (_) {
      return null;
    }
  }

  function createCards() {
    const grid = byId("videoGrid");
    if (!grid) {
      console.error("Shorts Player: #videoGrid was not found. Check index.html.");
      setStatus("Error: videoGrid element not found. Check index.html.");
      return;
    }

    grid.innerHTML = "";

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
          <div class="yt-player-placeholder" id="yt-player-${i}">
            <div class="placeholder-message">Paste a video URL</div>
          </div>
        </div>
        <div class="card-controls">
          <button class="primary" type="button" data-action="play" data-index="${i}">Play</button>
          <button type="button" data-action="pause" data-index="${i}">Pause</button>
          <button type="button" data-action="mute" data-index="${i}">Mute</button>
        </div>
      `;
      fragment.appendChild(card);
    }

    grid.appendChild(fragment);
    updateStats();
  }

  function loadYouTubeAPI() {
    if (window.YT && window.YT.Player) {
      apiReady = true;
      createAllPendingPlayers();
      return;
    }

    // Preserve any callback installed by another script.
    const previousCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      if (typeof previousCallback === "function") {
        try { previousCallback(); } catch (error) {
          console.warn("Previous YouTube callback failed:", error);
        }
      }
      apiReady = true;
      createAllPendingPlayers();
      setStatus("YouTube player API ready. Paste links and press Load Videos.");
    };

    // Load the API only if index.html has not already loaded it.
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        setStatus("Could not load YouTube API. Check your internet connection or content blockers.");
      };
      document.head.appendChild(script);
    }
  }

  function createPlayer(index) {
    if (!apiReady || !videoIds[index] || players[index]) return;

    const targetId = `yt-player-${index}`;
    const target = byId(targetId);
    if (!target) {
      setCardStatus(index, "Player area missing");
      return;
    }

    target.innerHTML = "";

    try {
      // The IFrame API expects the element's ID, not the DOM element.
      players[index] = new YT.Player(targetId, {
        width: "100%",
        height: "100%",
        videoId: videoIds[index],
        playerVars: {
          autoplay: autoPlayRequested ? 1 : 0,
          controls: 1,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1
        },
        events: {
          onReady: event => {
            event.target.mute();
            setCardStatus(index, "Ready");
            if (autoPlayRequested) event.target.playVideo();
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
            const errors = {
              2: "Invalid video ID",
              5: "HTML5 playback error",
              100: "Video unavailable",
              101: "Embedding disabled",
              150: "Embedding disabled"
            };
            setCardStatus(index, errors[event.data] || `YouTube error ${event.data}`);
          }
        }
      });
      setCardStatus(index, "Loading");
    } catch (error) {
      console.error("Could not create YouTube player:", error);
      setCardStatus(index, "Player error");
    }
  }

  function createAllPendingPlayers() {
    videoIds.forEach((id, index) => {
      if (id && !players[index]) createPlayer(index);
    });
  }

  function resetSlot(index) {
    if (players[index]) {
      try { players[index].destroy(); } catch (_) {}
    }
    players[index] = null;
    videoIds[index] = null;
    setCardStatus(index, "Empty");

    const playerBox = byId(`player-${index}`);
    if (playerBox) {
      playerBox.innerHTML = `
        <div class="yt-player-placeholder" id="yt-player-${index}">
          <div class="placeholder-message">Paste a video URL</div>
        </div>
      `;
    }
  }

  function loadVideos() {
    const input = byId("videoUrls");
    if (!input) {
      setStatus("Error: videoUrls input not found. Check index.html.");
      return;
    }

    const urls = input.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);

    if (!urls.length) {
      setStatus("Paste one or more YouTube Shorts links first.");
      return;
    }
    if (urls.length > TOTAL) {
      setStatus("You can load up to 50 URLs at a time.");
      return;
    }

    autoPlayRequested = false;
    for (let i = 0; i < TOTAL; i++) resetSlot(i);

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
    });

    updateStats();
    if (valid === 0) {
      setStatus("No valid YouTube URLs found. Check the links.");
      return;
    }

    setStatus(`${valid} valid video(s) found; ${invalid} invalid. Creating players...`);
    if (apiReady) createAllPendingPlayers();
    else setStatus(`${valid} valid video(s) found. Waiting for YouTube API...`);
  }

  function playOne(index) {
    if (!players[index]) {
      setStatus(`Video ${index + 1} is not ready. Load the URLs first.`);
      return;
    }
    try {
      players[index].mute();
      players[index].playVideo();
    } catch (_) {
      setStatus(`Could not start video ${index + 1}.`);
    }
  }

  function pauseOne(index) {
    if (players[index]) players[index].pauseVideo();
  }

  function muteOne(index) {
    if (players[index]) players[index].mute();
  }

  function playAll() {
    autoPlayRequested = true;
    if (!apiReady) {
      setStatus("YouTube API is still loading. Please wait and try again.");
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

    setStatus(`${count} player(s) received a muted play request. Browser/YouTube restrictions may block some.`);
  }

  function pauseAll() {
    autoPlayRequested = false;
    players.forEach(player => {
      if (player) player.pauseVideo();
    });
    setStatus("Pause command sent to loaded players.");
  }

  function toggleMuteAll() {
    allMuted = !allMuted;
    players.forEach(player => {
      if (!player) return;
      if (allMuted) player.mute();
      else player.unMute();
    });

    const button = byId("muteBtn");
    if (button) button.textContent = allMuted ? "Mute All" : "Unmute All";
    setStatus(allMuted ? "All loaded players muted." : "Unmute requested.");
  }

  function bindControls() {
    const loadBtn = byId("loadBtn");
    const autoBtn = byId("autoBtn");
    const pauseBtn = byId("pauseBtn");
    const muteBtn = byId("muteBtn");

    if (loadBtn) loadBtn.addEventListener("click", loadVideos);
    if (autoBtn) autoBtn.addEventListener("click", playAll);
    if (pauseBtn) pauseBtn.addEventListener("click", pauseAll);
    if (muteBtn) muteBtn.addEventListener("click", toggleMuteAll);

    const grid = byId("videoGrid");
    if (grid) {
      grid.addEventListener("click", event => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const index = Number(button.dataset.index);
        if (!Number.isInteger(index) || index < 0 || index >= TOTAL) return;

        if (button.dataset.action === "play") playOne(index);
        if (button.dataset.action === "pause") pauseOne(index);
        if (button.dataset.action === "mute") muteOne(index);
      });
    }
  }

  function init() {
    createCards();
    bindControls();
    loadYouTubeAPI();
    setStatus("50 video slots ready. Paste Shorts links, one per line, then press Load Videos.");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
'''
path = Path("/mnt/data/game.js")
path.write_text(code, encoding="utf-8")
print(f"Updated {path} ({path.stat().st_size} bytes)")
