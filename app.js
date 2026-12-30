const audio = document.querySelector("#audio");
const searchInput = document.querySelector("#searchInput");
const trackList = document.querySelector("#trackList");
const progress = document.querySelector("#progress");
const favorites = new Map(JSON.parse(localStorage.getItem("volna-favorites") || "[]").map((track) => [track.trackId, track]));
let tracks = [];
let currentIndex = -1;
let toastTimer;

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2400);
}

function formatTime(seconds) {
  const safeSeconds = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function artworkUrl(track, size = 300) {
  return (track.artworkUrl100 || "").replace("100x100bb", `${size}x${size}bb`);
}

function saveFavorites() {
  localStorage.setItem("volna-favorites", JSON.stringify([...favorites.values()]));
}

function setLiked(track, liked) {
  if (liked) favorites.set(track.trackId, track);
  else favorites.delete(track.trackId);
  saveFavorites();
  renderTracks();
  syncLikeButtons();
}

function syncLikeButtons() {
  const track = tracks[currentIndex];
  const liked = Boolean(track && favorites.has(track.trackId));
  document.querySelector("#playerLike").classList.toggle("liked", liked);
  document.querySelector("#playerLike").textContent = liked ? "♥" : "♡";
  document.querySelector("#heroLike").classList.toggle("liked", liked);
  document.querySelector("#heroLike").textContent = liked ? "♥" : "♡";
}

function updateHero(track) {
  document.querySelector("#heroTitle").textContent = track.trackName;
  document.querySelector("#heroArtist").textContent = `${track.artistName} · ${track.collectionName || "Сингл"}`;
  const heroArtwork = document.querySelector("#heroArtwork");
  heroArtwork.src = artworkUrl(track, 600);
  heroArtwork.alt = `Обложка: ${track.trackName}`;
  heroArtwork.hidden = false;
  document.querySelector("#heroPlay").onclick = () => playTrack(track.trackId);
  document.querySelector("#heroLike").onclick = () => setLiked(track, !favorites.has(track.trackId));
  syncLikeButtons();
}

function renderTracks() {
  const visible = document.querySelector(".nav-link.active")?.dataset.view === "favorites"
    ? [...favorites.values()]
    : tracks;
  if (!visible.length) {
    trackList.innerHTML = `<div class="empty-state">${tracks.length ? "Пока нет избранных треков — нажми ♡ рядом с понравившимся." : "Ничего не найдено. Попробуй другой запрос."}</div>`;
    return;
  }
  trackList.innerHTML = visible.map((track) => {
    const index = tracks.findIndex((item) => item.trackId === track.trackId);
    const playing = index === currentIndex && !audio.paused;
    const liked = favorites.has(track.trackId);
    return `<article class="track-row${playing ? " playing" : ""}" data-track-id="${track.trackId}">
      <div class="track-cell track-main"><div class="track-cover"><img src="${artworkUrl(track)}" alt="" loading="lazy" /><span class="track-cover-play">${playing ? "Ⅱ" : "▶"}</span></div><div class="track-copy"><div class="track-title">${escapeHtml(track.trackName)}</div><div class="track-artist">${escapeHtml(track.artistName)}</div></div></div>
      <div class="track-cell track-album">${escapeHtml(track.collectionName || "Сингл")}</div>
      <div class="track-cell track-duration">${formatTime(Math.min(track.trackTimeMillis || 30000, 30000) / 1000)}</div>
      <div class="track-cell track-actions"><button class="track-like${liked ? " liked" : ""}" aria-label="${liked ? "Убрать из избранного" : "В избранное"}" data-action="like">${liked ? "♥" : "♡"}</button><button class="track-more" aria-label="Воспроизвести" data-action="play">···</button></div>
    </article>`;
  }).join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

async function searchTracks(term = "indie pop") {
  audio.pause();
  audio.removeAttribute("src");
  currentIndex = -1;
  const requestId = String(Date.now());
  trackList.dataset.request = requestId;
  trackList.innerHTML = '<div class="loading-state"><span class="loading-spinner"></span>Подбираем музыку для тебя...</div>';
  try {
    const url = new URL("https://itunes.apple.com/search");
    url.search = new URLSearchParams({ term, entity: "song", limit: "12", media: "music" });
    const response = await fetch(url);
    if (!response.ok) throw new Error(`iTunes Search returned ${response.status}`);
    const data = await response.json();
    if (trackList.dataset.request !== requestId) return;
    tracks = data.results.filter((track) => track.previewUrl && track.trackId);
    if (!tracks.length) {
      trackList.innerHTML = '<div class="empty-state">Не нашли треки с превью. Попробуй другой запрос.</div>';
      updatePlayer();
      return;
    }
    document.querySelector("#listHeading").innerHTML = `${escapeHtml(term === "indie pop" ? "На твоей волне" : `Результаты: ${term}`)} <span>✳</span>`;
    renderTracks();
    updateHero(tracks[0]);
    updatePlayer();
  } catch (error) {
    console.error("Could not load music search results.", error);
    if (trackList.dataset.request === requestId) {
      trackList.innerHTML = '<div class="empty-state">Не удалось загрузить музыку. Проверь подключение и попробуй ещё раз.</div>';
      document.querySelector("#heroTitle").textContent = "Музыка ждёт";
      document.querySelector("#heroArtist").textContent = "Подключись к интернету, чтобы искать треки";
      document.querySelector("#heroArtwork").hidden = true;
      document.querySelector("#playerArtwork").hidden = true;
    }
  }
}

function updatePlayer() {
  const track = tracks[currentIndex];
  if (!track) return;
  document.querySelector("#playerTitle").textContent = track.trackName;
  document.querySelector("#playerArtist").textContent = track.artistName;
  document.querySelector("#playerArtwork").src = artworkUrl(track);
  document.querySelector("#playerArtwork").alt = `Обложка: ${track.trackName}`;
  document.querySelector("#playerArtwork").hidden = false;
  document.querySelector("#mainPlay").textContent = audio.paused ? "▶" : "Ⅱ";
  document.querySelector("#mainPlay").setAttribute("aria-label", audio.paused ? "Воспроизвести" : "Приостановить");
  document.querySelector("#duration").textContent = formatTime(Math.min(audio.duration || 30, 30));
  syncLikeButtons();
  renderTracks();
}

async function playTrack(trackId) {
  const index = tracks.findIndex((track) => track.trackId === trackId);
  if (index < 0) return;
  if (currentIndex === index && !audio.paused) {
    audio.pause();
    updatePlayer();
    return;
  }
  currentIndex = index;
  audio.src = tracks[index].previewUrl;
  audio.volume = Number(document.querySelector("#volume").value);
  try {
    await audio.play();
    updatePlayer();
  } catch (error) {
    console.error("Could not play track preview.", error);
    showToast("Не удалось воспроизвести превью. Попробуй другой трек.");
    updatePlayer();
  }
}

function playAdjacent(direction) {
  if (!tracks.length) return;
  const nextIndex = currentIndex < 0 ? 0 : (currentIndex + direction + tracks.length) % tracks.length;
  playTrack(tracks[nextIndex].trackId);
}

document.querySelector("#dateLabel").textContent = new Intl.DateTimeFormat("ru-RU", {
  weekday: "long",
  day: "numeric",
  month: "long",
}).format(new Date()).toLocaleUpperCase("ru-RU");

trackList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  const row = event.target.closest(".track-row");
  if (!row) return;
  const track = tracks.find((item) => item.trackId === Number(row.dataset.trackId));
  if (!track) return;
  if (button?.dataset.action === "like") setLiked(track, !favorites.has(track.trackId));
  else playTrack(track.trackId);
});

document.querySelector("#mainPlay").addEventListener("click", () => {
  if (currentIndex < 0 && tracks.length) playTrack(tracks[0].trackId);
  else if (audio.paused && audio.src) audio.play().then(updatePlayer).catch((error) => {
    console.error("Could not resume track preview.", error);
    showToast("Не удалось возобновить воспроизведение.");
  });
  else { audio.pause(); updatePlayer(); }
});
document.querySelector("#previousButton").addEventListener("click", () => playAdjacent(-1));
document.querySelector("#nextButton").addEventListener("click", () => playAdjacent(1));
document.querySelector("#heroPlay").addEventListener("click", () => {
  if (tracks[0]) playTrack(tracks[0].trackId);
});
document.querySelector("#playerLike").addEventListener("click", () => {
  const track = tracks[currentIndex];
  if (track) setLiked(track, !favorites.has(track.trackId));
});
document.querySelector("#progress").addEventListener("input", () => {
  if (audio.src) audio.currentTime = Number(progress.value);
});
document.querySelector("#volume").addEventListener("input", (event) => { audio.volume = Number(event.target.value); });
audio.addEventListener("timeupdate", () => {
  progress.max = Math.min(audio.duration || 30, 30);
  progress.value = Math.min(audio.currentTime, 30);
  document.querySelector("#currentTime").textContent = formatTime(audio.currentTime);
});
audio.addEventListener("play", updatePlayer);
audio.addEventListener("pause", updatePlayer);
audio.addEventListener("ended", () => {
  if (document.querySelector("#repeatButton").classList.contains("active")) playTrack(tracks[currentIndex].trackId);
  else if (currentIndex < tracks.length - 1) playAdjacent(1);
  else updatePlayer();
});
document.querySelector("#refreshButton").addEventListener("click", () => searchTracks(searchInput.value.trim() || "indie pop"));
searchInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    document.querySelectorAll(".nav-link").forEach((link) => link.classList.remove("active"));
    document.querySelector('[data-view="search"]').classList.add("active");
    searchTracks(searchInput.value.trim() || "indie pop");
  }
});
document.querySelectorAll(".pick-card").forEach((button) => button.addEventListener("click", () => {
  searchInput.value = button.dataset.query;
  searchTracks(button.dataset.query);
}));
document.querySelectorAll(".nav-link").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll(".nav-link").forEach((link) => link.classList.remove("active"));
  button.classList.add("active");
  if (button.dataset.view === "favorites") {
    document.querySelector("#listHeading").innerHTML = 'Твоя музыка <span>♡</span>';
    renderTracks();
  } else if (button.dataset.view === "home") {
    searchInput.value = "";
    searchTracks("indie pop");
  } else searchInput.focus();
}));
document.querySelector("#shuffleButton").addEventListener("click", (event) => {
  event.currentTarget.classList.toggle("active");
  if (tracks.length) playTrack(tracks[Math.floor(Math.random() * tracks.length)].trackId);
});
document.querySelector("#repeatButton").addEventListener("click", (event) => event.currentTarget.classList.toggle("active"));
document.querySelector(".plus-button").addEventListener("click", () => showToast("Плейлисты скоро появятся."));
document.querySelector(".upgrade-button").addEventListener("click", () => showToast("Подписка Plus скоро появится."));
document.querySelector(".queue-button").addEventListener("click", () => showToast("В очереди — треки из этого списка."));
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    searchInput.focus();
  }
  if (event.code === "Space" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    document.querySelector("#mainPlay").click();
  }
});

searchTracks();
