(() => {
  const CITY_LENGTH = 16000;
  const GROUND_Y = 0;
  const SWING_DURATION = 0.85;
  const MIN_FLY_Y = -120;

  const BOT_NAMES = ["VenomBot", "MilesAI", "SilkNet", "GhostWeb"];
  const BOT_COLORS = ["#7c4dff", "#00e5a8", "#ff9f1c", "#4fc3f7"];

  class SpidyGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.keys = {};
      this.mouse = { x: 0, y: 0 };
      this.running = false;
      this.paused = false;
      this.ended = false;
      this.lastTs = 0;
      this.camera = { x: 0, y: 0 };
      this.buildings = [];
      this.particles = [];
      this.bots = [];
      this.player = null;
      this.playerName = "Spidy";
      this.score = 0;
      this.distance = 0;
      this.combo = 0;
      this.time = 0;
      this._boundLoop = (t) => this.loop(t);
      this._onKeyDown = (e) => this.onKeyDown(e);
      this._onKeyUp = (e) => this.onKeyUp(e);
      this._onMouseMove = (e) => this.onMouseMove(e);
      this._onMouseDown = (e) => this.onMouseDown(e);
      this._onResize = () => this.resize();
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(window.innerWidth * dpr);
      this.canvas.height = Math.floor(window.innerHeight * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.w = window.innerWidth;
      this.h = window.innerHeight;
    }

    start(playerName = "Spidy") {
      this.playerName = (playerName || "Spidy").slice(0, 16);
      this.resize();
      this.generateCity();
      this.score = 0;
      this.distance = 0;
      this.combo = 0;
      this.time = 0;
      this.ended = false;
      this.paused = false;
      this.particles = [];

      this.player = this.createHero({
        name: this.playerName,
        color: "#e10600",
        suit: "#1a1f2e",
        buildingIndex: 0,
        isBot: false,
      });
      this.snapToBuilding(this.player, 0, true);

      this.bots = BOT_NAMES.map((name, i) =>
        this.createHero({
          name,
          color: BOT_COLORS[i % BOT_COLORS.length],
          suit: "#141824",
          buildingIndex: Math.min(i, 2),
          isBot: true,
          skill: 0.75 + Math.random() * 0.2,
        })
      );
      this.bots.forEach((bot) => this.snapToBuilding(bot, bot.buildingIndex, true));

      this.bind();
      this.running = true;
      this.lastTs = performance.now();
      requestAnimationFrame(this._boundLoop);
      this.emitHud();
    }

    stop() {
      this.running = false;
      this.unbind();
    }

    bind() {
      window.addEventListener("keydown", this._onKeyDown);
      window.addEventListener("keyup", this._onKeyUp);
      this.canvas.addEventListener("mousemove", this._onMouseMove);
      this.canvas.addEventListener("mousedown", this._onMouseDown);
      window.addEventListener("resize", this._onResize);
    }

    unbind() {
      window.removeEventListener("keydown", this._onKeyDown);
      window.removeEventListener("keyup", this._onKeyUp);
      this.canvas.removeEventListener("mousemove", this._onMouseMove);
      this.canvas.removeEventListener("mousedown", this._onMouseDown);
      window.removeEventListener("resize", this._onResize);
    }

    createHero(opts) {
      return {
        name: opts.name,
        color: opts.color,
        suit: opts.suit,
        x: 0,
        y: 0,
        radius: 14,
        isBot: !!opts.isBot,
        skill: opts.skill || 1,
        buildingIndex: opts.buildingIndex || 0,
        web: null,
        swing: null,
        facing: 1,
        alive: true,
        distance: 0,
        score: 0,
        nextShot: 0.6 + Math.random() * 0.8,
        trail: [],
      };
    }

    generateCity() {
      this.buildings = [];
      let x = 80;
      while (x < CITY_LENGTH + 800) {
        const width = 90 + Math.random() * 80;
        const height = 260 + Math.random() * 340;
        const gap = 110 + Math.random() * 90;
        this.buildings.push({
          x,
          y: -height,
          w: width,
          h: height,
          windows: Math.max(2, Math.floor(width / 22)),
          floors: Math.max(3, Math.floor(height / 28)),
          shade: 0.75 + Math.random() * 0.25,
        });
        x += width + gap;
      }
    }

    roofPoint(index, side = 0.55) {
      const b = this.buildings[Math.max(0, Math.min(this.buildings.length - 1, index))];
      return {
        x: b.x + b.w * side,
        y: b.y - 18,
        building: b,
      };
    }

    snapToBuilding(hero, index, withWeb = false) {
      const i = Math.max(0, Math.min(this.buildings.length - 1, index));
      const p = this.roofPoint(i, 0.45 + Math.random() * 0.15);
      hero.buildingIndex = i;
      hero.x = p.x;
      hero.y = p.y;
      hero.swing = null;
      if (withWeb) {
        const next = this.roofPoint(Math.min(i + 1, this.buildings.length - 1), 0.5);
        hero.web = { ax: next.x, ay: next.y, length: Math.hypot(next.x - hero.x, next.y - hero.y) };
      } else {
        hero.web = null;
      }
    }

    onKeyDown(e) {
      this.keys[e.code] = true;
      if (e.code === "Space") {
        e.preventDefault();
        this.swingToNext(this.player);
      }
      if (e.code === "Escape") {
        window.dispatchEvent(new CustomEvent("spidy:toggle-pause"));
      }
    }

    onKeyUp(e) {
      this.keys[e.code] = false;
    }

    onMouseMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
    }

    onMouseDown(e) {
      if (e.button !== 0) return;
      this.swingToNext(this.player);
    }

    /** Space / click: throw net to next building and fly forward like Spider-Man */
    swingToNext(hero) {
      if (!hero || !hero.alive || this.paused || this.ended) return;
      if (hero.swing) return; // already mid-flight

      const from = hero.buildingIndex;
      const to = Math.min(from + 1, this.buildings.length - 1);
      if (to === from) {
        if (!hero.isBot) this.win();
        return;
      }

      const start = { x: hero.x, y: hero.y };
      const anchor = this.roofPoint(to, 0.5);
      // Land near the far side of the next roof, still airborne above it
      const end = {
        x: anchor.building.x + anchor.building.w * 0.72,
        y: anchor.building.y - 18,
      };

      hero.web = { ax: anchor.x, ay: anchor.y, length: Math.hypot(anchor.x - start.x, anchor.y - start.y) };
      hero.swing = {
        t: 0,
        dur: SWING_DURATION / (hero.isBot ? hero.skill : 1),
        start,
        end,
        ax: anchor.x,
        ay: anchor.y,
        toIndex: to,
      };
      hero.facing = 1;
      hero.buildingIndex = to;

      if (!hero.isBot) {
        this.combo += 1;
        this.score += 25 + this.combo * 8;
        this.burst(anchor.x, anchor.y, hero.color, 10);
      } else {
        hero.score += 18;
      }
    }

    burst(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 60 + Math.random() * 180;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life: 0.35 + Math.random() * 0.35,
          max: 0.7,
          color,
          size: 2 + Math.random() * 2,
        });
      }
    }

    updateHero(hero, dt) {
      if (!hero.alive) return;

      if (hero.swing) {
        hero.swing.t += dt;
        const u = Math.min(1, hero.swing.t / hero.swing.dur);
        // Ease: accelerate through the swing arc
        const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;

        const { start, end, ax, ay } = hero.swing;
        // Circular-ish swing: interpolate angle around web anchor
        const a0 = Math.atan2(start.y - ay, start.x - ax);
        const a1 = Math.atan2(end.y - ay, end.x - ax);
        // Always swing forward (increasing x) under the anchor
        let angle = a0 + (a1 - a0) * ease;
        const r0 = Math.hypot(start.x - ax, start.y - ay);
        const r1 = Math.hypot(end.x - ax, end.y - ay);
        const r = r0 + (r1 - r0) * ease;

        hero.x = ax + Math.cos(angle) * r;
        hero.y = ay + Math.sin(angle) * r;

        // Never drop below safe sky height
        if (hero.y > MIN_FLY_Y) hero.y = MIN_FLY_Y;

        hero.web = { ax, ay, length: r };

        if (u >= 1) {
          hero.x = end.x;
          hero.y = Math.min(end.y, MIN_FLY_Y);
          hero.swing = null;
          // Keep a web aimed at the next building so he always looks attached
          const peek = Math.min(hero.buildingIndex + 1, this.buildings.length - 1);
          const next = this.roofPoint(peek, 0.5);
          hero.web = { ax: next.x, ay: next.y, length: Math.hypot(next.x - hero.x, next.y - hero.y) };

          if (!hero.isBot && hero.buildingIndex >= this.buildings.length - 2) {
            this.win();
          }
        }
      } else {
        // Idle on rooftop / air perch — slight bob, never falls
        const roof = this.roofPoint(hero.buildingIndex, 0.55);
        hero.x += (roof.x - hero.x) * Math.min(1, 4 * dt);
        const bob = Math.sin(this.time * 4 + hero.buildingIndex) * 4;
        hero.y = Math.min(roof.y + bob, MIN_FLY_Y);
        if (!hero.web) {
          const peek = Math.min(hero.buildingIndex + 1, this.buildings.length - 1);
          const next = this.roofPoint(peek, 0.5);
          hero.web = { ax: next.x, ay: next.y, length: Math.hypot(next.x - hero.x, next.y - hero.y) };
        }
      }

      hero.distance = Math.max(hero.distance, hero.x / 10);
      hero.trail.push({ x: hero.x, y: hero.y });
      if (hero.trail.length > 16) hero.trail.shift();
    }

    updateBots(dt) {
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        bot.nextShot -= dt;
        if (!bot.swing && bot.nextShot <= 0) {
          this.swingToNext(bot);
          bot.nextShot = (0.55 + Math.random() * 0.55) / bot.skill;
        }
      }
    }

    updateParticles(dt) {
      for (const p of this.particles) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      this.particles = this.particles.filter((p) => p.life > 0);
    }

    updateCamera(dt) {
      const targetX = this.player.x - this.w * 0.35;
      const targetY = this.player.y - this.h * 0.48;
      this.camera.x += (targetX - this.camera.x) * Math.min(1, 6 * dt);
      this.camera.y += (targetY - this.camera.y) * Math.min(1, 6 * dt);
      this.camera.y = Math.min(this.camera.y, -80);
    }

    win() {
      if (this.ended) return;
      this.ended = true;
      this.score += 1000 + Math.floor(this.distance);
      this.emitGameOver(true);
    }

    emitHud() {
      window.dispatchEvent(
        new CustomEvent("spidy:hud", {
          detail: this.getStandings(),
        })
      );
    }

    emitGameOver(won) {
      window.dispatchEvent(
        new CustomEvent("spidy:gameover", {
          detail: { won, ...this.getStandings() },
        })
      );
    }

    getStandings() {
      const all = [this.player, ...this.bots]
        .filter(Boolean)
        .map((h) => ({
          name: h.name,
          distance: Math.floor(h.distance),
          score: Math.floor(h.isBot ? h.score + h.distance : this.score + h.distance),
          isBot: h.isBot,
          alive: h.alive,
          color: h.color,
        }))
        .sort((a, b) => b.distance - a.distance || b.score - a.score);

      return {
        playerName: this.playerName,
        score: Math.floor(this.score + this.distance),
        distance: Math.floor(this.distance),
        combo: this.combo,
        standings: all,
      };
    }

    loop(ts) {
      if (!this.running) return;
      const dt = Math.min(0.033, (ts - this.lastTs) / 1000);
      this.lastTs = ts;

      if (!this.paused && !this.ended) {
        this.time += dt;
        this.updateBots(dt);
        this.updateHero(this.player, dt);
        for (const bot of this.bots) this.updateHero(bot, dt);
        this.updateParticles(dt);
        this.updateCamera(dt);
        this.distance = this.player.distance;
        if (this.player.alive) this.score += dt * 10;
        this.emitHud();
      }

      this.draw();
      requestAnimationFrame(this._boundLoop);
    }

    setPaused(p) {
      this.paused = p;
    }

    draw() {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      ctx.clearRect(0, 0, w, h);

      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#152238");
      g.addColorStop(0.55, "#243b63");
      g.addColorStop(1, "#6b3a2a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      this.drawStars();
      this.drawSun();

      ctx.save();
      ctx.translate(-this.camera.x, -this.camera.y);
      this.drawFarCity();
      this.drawBuildings();
      this.drawGround();
      for (const bot of this.bots) this.drawHero(bot);
      this.drawHero(this.player);
      this.drawParticles();
      ctx.restore();

      if (this.player.alive && !this.ended && !this.player.swing) {
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.font = "600 16px Oswald, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Press SPACE — throw net & fly to the next building", w / 2, h - 28);
      }
    }

    drawStars() {
      const ctx = this.ctx;
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      for (let i = 0; i < 60; i++) {
        const x = ((i * 97) % this.w) + ((this.camera.x * 0.02) % 40);
        const y = (i * 53) % (this.h * 0.55);
        ctx.fillRect(x, y, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
      }
    }

    drawSun() {
      const ctx = this.ctx;
      const x = this.w * 0.78 - this.camera.x * 0.01;
      const y = this.h * 0.22;
      const grad = ctx.createRadialGradient(x, y, 10, x, y, 120);
      grad.addColorStop(0, "rgba(255, 200, 120, 0.85)");
      grad.addColorStop(1, "rgba(255, 120, 60, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, 120, 0, Math.PI * 2);
      ctx.fill();
    }

    drawFarCity() {
      const ctx = this.ctx;
      ctx.fillStyle = "rgba(20, 28, 48, 0.85)";
      const base = GROUND_Y - 40;
      for (let i = 0; i < 40; i++) {
        const x = i * 180 - ((this.camera.x * 0.25) % 180);
        const bh = 80 + ((i * 47) % 160);
        ctx.fillRect(x, base - bh, 70, bh);
      }
    }

    drawBuildings() {
      const ctx = this.ctx;
      const viewL = this.camera.x - 100;
      const viewR = this.camera.x + this.w + 100;

      for (const b of this.buildings) {
        if (b.x + b.w < viewL || b.x > viewR) continue;
        const shade = b.shade;
        ctx.fillStyle = `rgb(${28 * shade}, ${36 * shade}, ${58 * shade})`;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.fillRect(b.x, b.y, 4, b.h);
        ctx.fillStyle = "rgba(225, 6, 0, 0.28)";
        ctx.fillRect(b.x, b.y, b.w, 6);

        const padX = 8;
        const padY = 14;
        const cellW = (b.w - padX * 2) / b.windows;
        const cellH = (b.h - padY * 2) / b.floors;
        for (let fy = 0; fy < b.floors; fy++) {
          for (let wx = 0; wx < b.windows; wx++) {
            const lit = ((fy * 13 + wx * 7 + Math.floor(b.x)) % 5) !== 0;
            ctx.fillStyle = lit
              ? `rgba(255, 214, 120, ${0.25 + (fy % 3) * 0.1})`
              : "rgba(10, 14, 24, 0.65)";
            ctx.fillRect(
              b.x + padX + wx * cellW + 3,
              b.y + padY + fy * cellH + 3,
              Math.max(4, cellW - 6),
              Math.max(4, cellH - 6)
            );
          }
        }
      }
    }

    drawGround() {
      const ctx = this.ctx;
      ctx.fillStyle = "#0a0d14";
      ctx.fillRect(this.camera.x - 50, GROUND_Y, this.w + 100, 400);
      ctx.fillStyle = "rgba(225, 6, 0, 0.35)";
      ctx.fillRect(this.camera.x - 50, GROUND_Y, this.w + 100, 3);

      const last = this.buildings[this.buildings.length - 1];
      const finishX = last ? last.x + last.w : CITY_LENGTH;
      ctx.strokeStyle = "rgba(255, 215, 100, 0.8)";
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(finishX, GROUND_Y - 600);
      ctx.lineTo(finishX, GROUND_Y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#f5d76e";
      ctx.font = "700 22px Oswald, sans-serif";
      ctx.fillText("FINISH", finishX + 12, GROUND_Y - 560);
    }

    drawHero(hero) {
      if (!hero) return;
      const ctx = this.ctx;

      for (let i = 0; i < hero.trail.length; i++) {
        const t = hero.trail[i];
        const a = (i / hero.trail.length) * 0.35;
        ctx.fillStyle = hero.isBot
          ? `rgba(120,180,255,${a})`
          : `rgba(225,6,0,${a})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      if (hero.web) {
        ctx.strokeStyle = hero.isBot
          ? "rgba(200,220,255,0.75)"
          : "rgba(240,245,255,0.95)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(hero.x, hero.y);
        ctx.lineTo(hero.web.ax, hero.web.ay);
        ctx.stroke();
        ctx.fillStyle = hero.color;
        ctx.beginPath();
        ctx.arc(hero.web.ax, hero.web.ay, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(hero.x, hero.y);
      ctx.scale(hero.facing, 1);

      ctx.fillStyle = hero.color;
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.quadraticCurveTo(-18, 10, -14, 22);
      ctx.quadraticCurveTo(-4, 12, 2, 8);
      ctx.fill();

      ctx.fillStyle = hero.suit;
      ctx.beginPath();
      ctx.ellipse(0, 2, 10, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = hero.color;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(5, 2);
      ctx.lineTo(0, 8);
      ctx.lineTo(-5, 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = hero.color;
      ctx.beginPath();
      ctx.arc(0, -12, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f4f7ff";
      ctx.beginPath();
      ctx.ellipse(-3, -12, 2.2, 2.8, -0.2, 0, Math.PI * 2);
      ctx.ellipse(3, -12, 2.2, 2.8, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.font = "600 12px Oswald, sans-serif";
      const label = hero.isBot ? hero.name : "YOU";
      const tw = ctx.measureText(label).width;
      ctx.fillRect(hero.x - tw / 2 - 6, hero.y - 38, tw + 12, 16);
      ctx.fillStyle = hero.color;
      ctx.textAlign = "center";
      ctx.fillText(label, hero.x, hero.y - 26);
    }

    drawParticles() {
      const ctx = this.ctx;
      for (const p of this.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  window.SpidyGame = SpidyGame;
})();
