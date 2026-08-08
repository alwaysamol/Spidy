(() => {
  const introScreen = document.getElementById("intro-screen");
  const titleScreen = document.getElementById("title-screen");
  const gameScreen = document.getElementById("game-screen");
  const startBtn = document.getElementById("start-game");
  const canvas = document.getElementById("game-canvas");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const video = document.getElementById("intro-video");

  let game = null;
  let introDone = false;

  function showScreen(screen) {
    [introScreen, titleScreen, gameScreen].forEach((s) =>
      s.classList.remove("active")
    );
    screen.classList.add("active");
  }

  async function exitFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
    } catch (_) {}
  }

  function goToTitle() {
    if (introDone) return;
    introDone = true;
    try {
      video.pause();
    } catch (_) {}
    exitFullscreen();
    showScreen(titleScreen);
    const title = document.getElementById("game-title");
    title.style.animation = "none";
    void title.offsetWidth;
    title.style.animation = "";
  }

  async function startIntroDirect() {
    introDone = false;
    showScreen(introScreen);
    video.volume = 1;
    video.currentTime = 0;

    // Try with sound first (works when browser allows; always after link open attempt)
    video.muted = false;
    try {
      await video.play();
      return;
    } catch (_) {}

    // Browsers often block sound without a gesture — start muted so video begins immediately
    video.muted = true;
    try {
      await video.play();
    } catch (err) {
      console.warn("Intro play failed", err);
      setTimeout(goToTitle, 800);
      return;
    }

    // Unmute as soon as the user interacts anywhere
    const unlockSound = async () => {
      video.muted = false;
      try {
        await video.play();
      } catch (_) {}
      window.removeEventListener("pointerdown", unlockSound);
      window.removeEventListener("keydown", unlockSound);
    };
    window.addEventListener("pointerdown", unlockSound, { once: true });
    window.addEventListener("keydown", unlockSound, { once: true });
  }

  function updateLeaderboard(detail) {
    const board = document.getElementById("leaderboard");
    document.getElementById("hud-player").textContent = detail.playerName;
    document.getElementById("hud-distance").textContent = detail.distance;
    document.getElementById("hud-score").textContent = detail.score;
    board.innerHTML = detail.standings
      .slice(0, 5)
      .map(
        (s, i) => `
        <div class="row-item ${s.isBot ? "bot" : "you"}">
          <span>${i + 1}. ${s.name}</span>
          <span>${s.distance}m</span>
        </div>`
      )
      .join("");
  }

  function startGame() {
    showScreen(gameScreen);
    pauseOverlay.classList.add("d-none");
    gameoverOverlay.classList.add("d-none");
    if (game) game.stop();
    game = new window.SpidyGame(canvas);
    game.start("Spidy");
  }

  function togglePause() {
    if (!game || game.ended) return;
    game.setPaused(!game.paused);
    pauseOverlay.classList.toggle("d-none", !game.paused);
  }

  function showGameOver(detail) {
    pauseOverlay.classList.add("d-none");
    gameoverOverlay.classList.remove("d-none");
    document.getElementById("final-score").textContent = detail.score;
    document.getElementById("final-distance").textContent = detail.distance;
    document.getElementById("final-message").textContent = detail.won
      ? "You cleared the skyline!"
      : "Run finished.";
    document.getElementById("final-standings").innerHTML = detail.standings
      .map(
        (s, i) =>
          `<div class="d-flex justify-content-between ${
            s.isBot ? "" : "text-warning"
          }">
            <span>${i + 1}. ${s.name}</span><span>${s.distance}m · ${
            s.score
          }</span>
          </div>`
      )
      .join("");
  }

  startBtn.addEventListener("click", startGame);
  document.getElementById("pause-btn").addEventListener("click", togglePause);
  document.getElementById("resume-btn").addEventListener("click", togglePause);
  document.getElementById("restart-btn").addEventListener("click", startGame);
  document.getElementById("play-again-btn").addEventListener("click", startGame);
  document.getElementById("quit-btn").addEventListener("click", () => {
    if (game) game.stop();
    showScreen(titleScreen);
  });
  document.getElementById("to-title-btn").addEventListener("click", () => {
    if (game) game.stop();
    showScreen(titleScreen);
  });

  video.addEventListener("ended", goToTitle);
  video.addEventListener("error", () => setTimeout(goToTitle, 600));

  window.addEventListener("spidy:toggle-pause", togglePause);
  window.addEventListener("spidy:hud", (e) => updateLeaderboard(e.detail));
  window.addEventListener("spidy:gameover", (e) => showGameOver(e.detail));

  // Open link → video starts immediately
  startIntroDirect();
})();
