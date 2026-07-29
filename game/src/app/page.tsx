'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

// ==================== TYPES ====================
interface Vec2 {
  x: number;
  y: number;
}

interface Enemy {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  type: 'weak' | 'strong' | 'boss';
  radius: number;
  color: string;
  strokeColor: string;
  spawnDelay: number;
  spawned: boolean;
  flashTimer: number;
  angle: number;
}

interface Bullet {
  id: number;
  x: number;
  y: number;
  targetId: number;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  radius: number;
  color: string;
  trail: Vec2[];
  alive: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  radius: number;
}

interface GameState {
  enemies: Enemy[];
  bullets: Bullet[];
  particles: Particle[];
  towerAngle: number;
  towerHp: number;
  towerMaxHp: number;
  score: number;
  wave: number;
  waveActive: boolean;
  waveComplete: boolean;
  enemiesSpawned: number;
  enemiesKilled: number;
  totalWaveEnemies: number;
  gameOver: boolean;
  paused: boolean;
  shootingCooldown: number;
  waveCountdown: number;
  gold: number;
  towerFireRate: number;
  towerDamage: number;
  towerRange: number;
  bulletSpeed: number;
  autoNextWave: boolean;
  nextWaveTimer: number;
  showUpgrade: boolean;
}

// ==================== WAVE CONFIG ====================
function getWaveConfig(wave: number) {
  const weakCount = 5 * wave;
  const strongCount = Math.max(0, Math.floor((wave - 2) * 1));
  const bossCount = wave >= 5 ? Math.floor((wave - 4) * 1) : 0;
  return { weakCount, strongCount, bossCount };
}

// ==================== GAME COMPONENT ====================
export default function TowerDefenseGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameStateRef = useRef<GameState | null>(null);
  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const enemyIdCounter = useRef(0);
  const bulletIdCounter = useRef(0);
  const [uiState, setUiState] = useState({
    score: 0,
    wave: 0,
    towerHp: 100,
    towerMaxHp: 100,
    gameOver: false,
    paused: false,
    waveActive: false,
    waveComplete: false,
    enemiesLeft: 0,
    gold: 0,
    towerFireRate: 1,
    towerDamage: 1,
    towerRange: 1,
    showUpgrade: false,
    upgradeCostFireRate: 50,
    upgradeCostDamage: 40,
    upgradeCostRange: 30,
  });
  const uiUpdateTimer = useRef(0);

  const createInitialState = useCallback((): GameState => ({
    enemies: [],
    bullets: [],
    particles: [],
    towerAngle: 0,
    towerHp: 100,
    towerMaxHp: 100,
    score: 0,
    wave: 0,
    waveActive: false,
    waveComplete: false,
    enemiesSpawned: 0,
    enemiesKilled: 0,
    totalWaveEnemies: 0,
    gameOver: false,
    paused: false,
    shootingCooldown: 0,
    waveCountdown: 3,
    gold: 0,
    towerFireRate: 1,
    towerDamage: 1,
    towerRange: 1,
    bulletSpeed: 6,
    autoNextWave: true,
    nextWaveTimer: 0,
    showUpgrade: false,
  }), []);

  const spawnWave = useCallback((state: GameState) => {
    state.wave++;
    const config = getWaveConfig(state.wave);
    state.totalWaveEnemies = config.weakCount + config.strongCount + config.bossCount;
    state.enemiesSpawned = 0;
    state.enemiesKilled = 0;
    state.waveActive = true;
    state.waveComplete = false;

    const spawnEnemy = (type: 'weak' | 'strong' | 'boss', delay: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const margin = 60;
      const side = Math.floor(Math.random() * 4);
      let x = 0, y = 0;
      switch (side) {
        case 0: x = Math.random() * w; y = -margin; break;
        case 1: x = w + margin; y = Math.random() * h; break;
        case 2: x = Math.random() * w; y = h + margin; break;
        case 3: x = -margin; y = Math.random() * h; break;
      }

      const configs = {
        weak: { hp: 2, speed: 0.8, radius: 12, color: '#ef4444', strokeColor: '#dc2626' },
        strong: { hp: 6, speed: 0.5, radius: 18, color: '#f97316', strokeColor: '#ea580c' },
        boss: { hp: 20, speed: 0.3, radius: 26, color: '#a855f7', strokeColor: '#9333ea' },
      };
      const cfg = configs[type];
      const hpMultiplier = 1 + (state.wave - 1) * 0.15;
      const hp = Math.ceil(cfg.hp * hpMultiplier);

      const dx = cx - x;
      const dy = cy - y;
      const angle = Math.atan2(dy, dx);

      state.enemies.push({
        id: enemyIdCounter.current++,
        x, y,
        hp,
        maxHp: hp,
        speed: cfg.speed,
        type,
        radius: cfg.radius,
        color: cfg.color,
        strokeColor: cfg.strokeColor,
        spawnDelay: delay,
        spawned: false,
        flashTimer: 0,
        angle,
      });
    };

    let delay = 0;
    for (let i = 0; i < config.weakCount; i++) {
      spawnEnemy('weak', delay);
      delay += 0.4;
    }
    for (let i = 0; i < config.strongCount; i++) {
      spawnEnemy('strong', delay);
      delay += 0.8;
    }
    for (let i = 0; i < config.bossCount; i++) {
      spawnEnemy('boss', delay);
      delay += 1.5;
    }
  }, []);

  const createParticles = useCallback((state: GameState, x: number, y: number, color: string, count: number) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.3 + Math.random() * 0.4,
        maxLife: 0.3 + Math.random() * 0.4,
        color,
        radius: 1.5 + Math.random() * 2.5,
      });
    }
  }, []);

  const gameLoop = useCallback((timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const state = gameStateRef.current;
    if (!state) return;

    if (lastTimeRef.current === 0) lastTimeRef.current = timestamp;
    const rawDt = (timestamp - lastTimeRef.current) / 1000;
    const dt = Math.min(rawDt, 0.05);
    lastTimeRef.current = timestamp;

    if (state.paused || state.gameOver) {
      drawGame(ctx, canvas, state);
      animFrameRef.current = requestAnimationFrame(gameLoop);
      return;
    }

    // Resize canvas
    const rect = canvas.getBoundingClientRect();
    if (canvas.width !== rect.width || canvas.height !== rect.height) {
      canvas.width = rect.width;
      canvas.height = rect.height;
    }

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;

    // ===== UPDATE =====
    const baseFireRate = 0.5;
    const fireRate = baseFireRate / state.towerFireRate;
    const baseDamage = 1;
    const damage = baseDamage * state.towerDamage;
    const baseRange = 200;
    const range = baseRange * state.towerRange;
    const bulletSpd = state.bulletSpeed;

    // Spawn timer
    if (state.waveActive && !state.waveComplete) {
      let allSpawned = true;
      for (const e of state.enemies) {
        if (!e.spawned) {
          e.spawnDelay -= dt;
          if (e.spawnDelay <= 0) {
            e.spawned = true;
          } else {
            allSpawned = false;
          }
        }
      }
      if (allSpawned) {
        // Check if all killed
      }
    }

    // Spawn first wave
    if (state.wave === 0 && !state.waveActive) {
      state.waveCountdown -= dt;
      if (state.waveCountdown <= 0) {
        spawnWave(state);
      }
    }

    // Next wave auto start
    if (state.waveComplete && state.autoNextWave) {
      state.nextWaveTimer -= dt;
      if (state.nextWaveTimer <= 0) {
        spawnWave(state);
      }
    }

    // Update enemies
    const spawnedEnemies = state.enemies.filter(e => e.spawned && e.hp > 0);
    for (const e of spawnedEnemies) {
      const dx = cx - e.x;
      const dy = cy - e.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 0) {
        e.angle = Math.atan2(dy, dx);
        e.x += (dx / dist) * e.speed;
        e.y += (dy / dist) * e.speed;
      }
      e.flashTimer = Math.max(0, e.flashTimer - dt);

      // Enemy reaches tower
      const towerRadius = 24;
      if (dist < towerRadius + e.radius) {
        const dmg = e.type === 'weak' ? 8 : e.type === 'strong' ? 15 : 25;
        state.towerHp -= dmg;
        e.hp = 0;
        createParticles(state, e.x, e.y, '#ef4444', 15);
        if (state.towerHp <= 0) {
          state.towerHp = 0;
          state.gameOver = true;
        }
      }
    }

    // Tower targeting - shoot nearest enemy in range
    state.shootingCooldown -= dt;
    if (state.shootingCooldown <= 0 && spawnedEnemies.length > 0) {
      let nearest: Enemy | null = null;
      let nearestDist = Infinity;
      for (const e of spawnedEnemies) {
        const dx = e.x - cx;
        const dy = e.y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < range && dist < nearestDist) {
          nearest = e;
          nearestDist = dist;
        }
      }
      if (nearest) {
        state.towerAngle = Math.atan2(nearest.y - cy, nearest.x - cx);
        const bulletColor = '#facc15';
        state.bullets.push({
          id: bulletIdCounter.current++,
          x: cx + Math.cos(state.towerAngle) * 28,
          y: cy + Math.sin(state.towerAngle) * 28,
          targetId: nearest.id,
          targetX: nearest.x,
          targetY: nearest.y,
          speed: bulletSpd,
          damage,
          radius: 4,
          color: bulletColor,
          trail: [],
          alive: true,
        });
        state.shootingCooldown = fireRate;
        // Muzzle flash
        createParticles(state, cx + Math.cos(state.towerAngle) * 30, cy + Math.sin(state.towerAngle) * 30, '#fbbf24', 3);
      }
    }

    // Update bullets
    for (const b of state.bullets) {
      if (!b.alive) continue;
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 6) b.trail.shift();

      // Find target or nearest enemy
      const target = state.enemies.find(e => e.id === b.targetId && e.spawned && e.hp > 0);
      if (target) {
        b.targetX = target.x;
        b.targetY = target.y;
        const dx = b.targetX - b.x;
        const dy = b.targetY - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 8) {
          // Hit
          target.hp -= b.damage;
          target.flashTimer = 0.1;
          b.alive = false;
          createParticles(state, b.x, b.y, b.color, 5);
          if (target.hp <= 0) {
            const goldReward = target.type === 'weak' ? 5 : target.type === 'strong' ? 15 : 40;
            const scoreReward = target.type === 'weak' ? 10 : target.type === 'strong' ? 30 : 100;
            state.gold += goldReward;
            state.score += scoreReward;
            state.enemiesKilled++;
            createParticles(state, target.x, target.y, target.color, 20);
          }
        } else {
          b.x += (dx / dist) * b.speed;
          b.y += (dy / dist) * b.speed;
        }
      } else {
        // Target dead, find new nearest
        let nearest: Enemy | null = null;
        let nearestDist = Infinity;
        for (const e of state.enemies) {
          if (e.spawned && e.hp > 0) {
            const dx = e.x - b.x;
            const dy = e.y - b.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < nearestDist) {
              nearest = e;
              nearestDist = dist;
            }
          }
        }
        if (nearest) {
          b.targetId = nearest.id;
          b.targetX = nearest.x;
          b.targetY = nearest.y;
        } else {
          b.alive = false;
        }
      }
    }

    // Update particles
    for (const p of state.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.95;
      p.vy *= 0.95;
      p.life -= dt;
    }

    // Cleanup
    state.bullets = state.bullets.filter(b => b.alive);
    state.particles = state.particles.filter(p => p.life > 0);

    // Wave check
    if (state.waveActive && !state.waveComplete) {
      const allSpawned = state.enemies.filter(e => !e.spawned).length === 0;
      const aliveEnemies = state.enemies.filter(e => e.spawned && e.hp > 0).length;
      if (allSpawned && aliveEnemies === 0) {
        state.waveComplete = true;
        state.waveActive = false;
        state.nextWaveTimer = 3;
        state.gold += 20 + state.wave * 10;
        // Clear dead enemies for next wave
        state.enemies = [];
      }
    }

    // Update UI (throttled)
    uiUpdateTimer.current += dt;
    if (uiUpdateTimer.current > 0.1) {
      uiUpdateTimer.current = 0;
      const aliveCount = state.enemies.filter(e => e.spawned && e.hp > 0).length;
      const unspawnedCount = state.enemies.filter(e => !e.spawned).length;
      setUiState({
        score: state.score,
        wave: state.wave,
        towerHp: state.towerHp,
        towerMaxHp: state.towerMaxHp,
        gameOver: state.gameOver,
        paused: state.paused,
        waveActive: state.waveActive,
        waveComplete: state.waveComplete,
        enemiesLeft: aliveCount + unspawnedCount,
        gold: state.gold,
        towerFireRate: state.towerFireRate,
        towerDamage: state.towerDamage,
        towerRange: state.towerRange,
        showUpgrade: state.showUpgrade,
        upgradeCostFireRate: Math.floor(50 * state.towerFireRate),
        upgradeCostDamage: Math.floor(40 * state.towerDamage),
        upgradeCostRange: Math.floor(30 * state.towerRange),
      });
    }

    // ===== DRAW =====
    drawGame(ctx, canvas, state);

    animFrameRef.current = requestAnimationFrame(gameLoop);
  }, [spawnWave, createParticles]);

  const drawGame = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, state: GameState) => {
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const range = 200 * state.towerRange;

    // Background
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    const gridSize = 50;
    for (let x = 0; x < w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Range circle
    if (!state.gameOver) {
      ctx.beginPath();
      ctx.arc(cx, cy, range, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.15)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(34, 197, 94, 0.03)';
      ctx.fill();
    }

    // Particles
    for (const p of state.particles) {
      const alpha = p.life / p.maxLife;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Enemies
    for (const e of state.enemies) {
      if (!e.spawned || e.hp <= 0) continue;
      ctx.save();
      ctx.translate(e.x, e.y);

      // Glow
      const glow = ctx.createRadialGradient(0, 0, e.radius * 0.5, 0, 0, e.radius * 2);
      glow.addColorStop(0, e.color + '40');
      glow.addColorStop(1, e.color + '00');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 2, 0, Math.PI * 2);
      ctx.fill();

      // Body
      if (e.flashTimer > 0) {
        ctx.fillStyle = '#ffffff';
      } else {
        ctx.fillStyle = e.color;
      }

      if (e.type === 'boss') {
        // Boss: hexagon
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 2;
          const px = Math.cos(a) * e.radius;
          const py = Math.sin(a) * e.radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = e.strokeColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (e.type === 'strong') {
        // Strong: diamond
        ctx.beginPath();
        ctx.moveTo(0, -e.radius);
        ctx.lineTo(e.radius, 0);
        ctx.lineTo(0, e.radius);
        ctx.lineTo(-e.radius, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = e.strokeColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        // Weak: circle
        ctx.beginPath();
        ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = e.strokeColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Eyes - direction indicator
      const eyeOffset = e.radius * 0.35;
      const eyeR = e.radius * 0.15;
      const lookX = Math.cos(e.angle) * eyeOffset * 0.3;
      const lookY = Math.sin(e.angle) * eyeOffset * 0.3;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(-eyeOffset * 0.5 + lookX, -eyeOffset * 0.3 + lookY, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(eyeOffset * 0.5 + lookX, -eyeOffset * 0.3 + lookY, eyeR, 0, Math.PI * 2);
      ctx.fill();

      // HP bar
      const barW = e.radius * 2;
      const barH = 4;
      const barY = -e.radius - 10;
      const hpRatio = e.hp / e.maxHp;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(-barW / 2, barY, barW, barH);
      const hpColor = hpRatio > 0.5 ? '#22c55e' : hpRatio > 0.25 ? '#eab308' : '#ef4444';
      ctx.fillStyle = hpColor;
      ctx.fillRect(-barW / 2, barY, barW * hpRatio, barH);

      ctx.restore();
    }

    // Bullets
    for (const b of state.bullets) {
      if (!b.alive) continue;
      // Trail
      for (let i = 0; i < b.trail.length; i++) {
        const t = b.trail[i];
        const alpha = (i + 1) / b.trail.length * 0.5;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(t.x, t.y, b.radius * (i / b.trail.length), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Bullet body
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      // Glow
      const glow = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.radius * 3);
      glow.addColorStop(0, b.color + '60');
      glow.addColorStop(1, b.color + '00');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tower
    ctx.save();
    ctx.translate(cx, cy);

    // Tower base glow
    const baseGlow = ctx.createRadialGradient(0, 0, 10, 0, 0, 40);
    baseGlow.addColorStop(0, 'rgba(34, 197, 94, 0.2)');
    baseGlow.addColorStop(1, 'rgba(34, 197, 94, 0)');
    ctx.fillStyle = baseGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.fill();

    // Tower base
    ctx.fillStyle = '#374151';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Tower inner
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();

    // Tower barrel
    ctx.save();
    ctx.rotate(state.towerAngle);
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(10, -4, 22, 8);
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(10, -3, 20, 2);
    ctx.fillRect(10, 1, 20, 2);
    // Barrel tip
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(32, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Tower center dot
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    // Tower HP ring
    const hpRatio = state.towerHp / state.towerMaxHp;
    ctx.beginPath();
    ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
    ctx.strokeStyle = hpRatio > 0.5 ? '#22c55e' : hpRatio > 0.25 ? '#eab308' : '#ef4444';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.restore();

    // Wave countdown text
    if (state.wave === 0 && !state.waveActive) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Wave ${state.wave + 1} dimulai dalam ${Math.ceil(state.waveCountdown)}`, cx, cy - 80);
    }

    // Wave complete text
    if (state.waveComplete) {
      ctx.fillStyle = '#22c55e';
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Wave ${state.wave} Selesai!`, cx, cy - 80);
      ctx.font = '16px monospace';
      ctx.fillStyle = '#9ca3af';
      ctx.fillText(`Wave ${state.wave + 1} dimulai dalam ${Math.ceil(state.nextWaveTimer)}...`, cx, cy - 55);
    }

    // Game over overlay
    if (state.gameOver) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 48px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GAME OVER', cx, cy - 40);
      ctx.fillStyle = '#ffffff';
      ctx.font = '24px monospace';
      ctx.fillText(`Skor: ${state.score}`, cx, cy + 10);
      ctx.fillText(`Wave: ${state.wave}`, cx, cy + 40);
      ctx.font = '16px monospace';
      ctx.fillStyle = '#9ca3af';
      ctx.fillText('Klik "Main Lagi" untuk bermain ulang', cx, cy + 80);
    }

    // Paused overlay
    if (state.paused && !state.gameOver) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 36px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED', cx, cy);
    }
  };

  // Init
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    gameStateRef.current = createInitialState();
    lastTimeRef.current = 0;
    animFrameRef.current = requestAnimationFrame(gameLoop);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [gameLoop, createInitialState]);

  const togglePause = () => {
    const state = gameStateRef.current;
    if (!state || state.gameOver) return;
    state.paused = !state.paused;
    setUiState(prev => ({ ...prev, paused: state.paused }));
  };

  const restart = () => {
    gameStateRef.current = createInitialState();
    lastTimeRef.current = 0;
    enemyIdCounter.current = 0;
    bulletIdCounter.current = 0;
    setUiState({
      score: 0, wave: 0, towerHp: 100, towerMaxHp: 100,
      gameOver: false, paused: false, waveActive: false, waveComplete: false,
      enemiesLeft: 0, gold: 0, towerFireRate: 1, towerDamage: 1, towerRange: 1,
      showUpgrade: false, upgradeCostFireRate: 50, upgradeCostDamage: 40, upgradeCostRange: 30,
    });
  };

  const startNextWave = () => {
    const state = gameStateRef.current;
    if (!state || state.waveActive || state.gameOver) return;
    state.waveComplete = false;
    spawnWave(state);
  };

  const upgrade = (type: 'fireRate' | 'damage' | 'range') => {
    const state = gameStateRef.current;
    if (!state) return;
    if (type === 'fireRate') {
      const cost = Math.floor(50 * state.towerFireRate);
      if (state.gold >= cost) {
        state.gold -= cost;
        state.towerFireRate = Math.round((state.towerFireRate + 0.3) * 10) / 10;
      }
    } else if (type === 'damage') {
      const cost = Math.floor(40 * state.towerDamage);
      if (state.gold >= cost) {
        state.gold -= cost;
        state.towerDamage = Math.round((state.towerDamage + 0.3) * 10) / 10;
      }
    } else if (type === 'range') {
      const cost = Math.floor(30 * state.towerRange);
      if (state.gold >= cost) {
        state.gold -= cost;
        state.towerRange = Math.round((state.towerRange + 0.2) * 10) / 10;
      }
    }
  };

  const toggleUpgrade = () => {
    const state = gameStateRef.current;
    if (!state) return;
    state.showUpgrade = !state.showUpgrade;
    setUiState(prev => ({ ...prev, showUpgrade: state.showUpgrade }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#1a1a2e]">
      {/* Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 sm:p-3 bg-black/40 backdrop-blur-sm border-b border-white/10 z-10">
        <div className="flex items-center gap-3 sm:gap-5 flex-wrap">
          {/* Wave */}
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm text-gray-400 font-mono">WAVE</span>
            <span className="text-lg sm:text-xl text-white font-bold font-mono">{uiState.wave || 1}</span>
          </div>
          {/* Score */}
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm text-gray-400 font-mono">SKOR</span>
            <span className="text-lg sm:text-xl text-yellow-400 font-bold font-mono">{uiState.score}</span>
          </div>
          {/* Gold */}
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm text-gray-400 font-mono">💰</span>
            <span className="text-lg sm:text-xl text-yellow-300 font-bold font-mono">{uiState.gold}</span>
          </div>
          {/* Enemies left */}
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm text-gray-400 font-mono">MUSUH</span>
            <span className="text-lg sm:text-xl text-red-400 font-bold font-mono">{uiState.enemiesLeft}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleUpgrade}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-mono rounded transition-colors"
          >
            ⬆ Upgrade
          </button>
          <button
            onClick={togglePause}
            disabled={uiState.gameOver}
            className="px-3 py-1.5 bg-gray-600 hover:bg-gray-700 disabled:opacity-50 text-white text-xs sm:text-sm font-mono rounded transition-colors"
          >
            {uiState.paused ? '▶ Lanjut' : '⏸ Jeda'}
          </button>
          <button
            onClick={restart}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-mono rounded transition-colors"
          >
            🔄 Main Lagi
          </button>
        </div>
      </div>

      {/* Tower HP */}
      <div className="px-3 sm:px-5 py-1.5 bg-black/20 flex items-center gap-2">
        <span className="text-xs text-gray-400 font-mono whitespace-nowrap">🏗 TOWER HP</span>
        <div className="flex-1 max-w-xs sm:max-w-md h-3 bg-gray-800 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${(uiState.towerHp / uiState.towerMaxHp) * 100}%`,
              backgroundColor: uiState.towerHp / uiState.towerMaxHp > 0.5 ? '#22c55e' : uiState.towerHp / uiState.towerMaxHp > 0.25 ? '#eab308' : '#ef4444',
            }}
          />
        </div>
        <span className="text-xs text-white font-mono">{Math.ceil(uiState.towerHp)}/{uiState.towerMaxHp}</span>
      </div>

      {/* Game Canvas */}
      <div className="flex-1 relative">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          style={{ display: 'block' }}
        />

        {/* Upgrade Panel */}
        {uiState.showUpgrade && (
          <div className="absolute top-2 right-2 sm:top-4 sm:right-4 bg-black/80 backdrop-blur-sm border border-white/20 rounded-lg p-3 sm:p-4 z-20 min-w-[200px] sm:min-w-[260px]">
            <h3 className="text-white font-bold font-mono text-sm sm:text-base mb-3">⬆ TOWER UPGRADE</h3>

            <div className="space-y-2 sm:space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-white text-xs sm:text-sm font-mono">⚡ Kecepatan Tembak</p>
                  <p className="text-gray-400 text-xs font-mono">Lv {uiState.towerFireRate.toFixed(1)}</p>
                </div>
                <button
                  onClick={() => upgrade('fireRate')}
                  className="px-2 sm:px-3 py-1 bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-700 text-white text-xs font-mono rounded transition-colors whitespace-nowrap"
                  disabled={uiState.gold < uiState.upgradeCostFireRate}
                >
                  💰{uiState.upgradeCostFireRate}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-white text-xs sm:text-sm font-mono">💥 Damage</p>
                  <p className="text-gray-400 text-xs font-mono">Lv {uiState.towerDamage.toFixed(1)}</p>
                </div>
                <button
                  onClick={() => upgrade('damage')}
                  className="px-2 sm:px-3 py-1 bg-orange-600 hover:bg-orange-700 disabled:bg-gray-700 text-white text-xs font-mono rounded transition-colors whitespace-nowrap"
                  disabled={uiState.gold < uiState.upgradeCostDamage}
                >
                  💰{uiState.upgradeCostDamage}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-white text-xs sm:text-sm font-mono">🎯 Jarak Tembak</p>
                  <p className="text-gray-400 text-xs font-mono">Lv {uiState.towerRange.toFixed(1)}</p>
                </div>
                <button
                  onClick={() => upgrade('range')}
                  className="px-2 sm:px-3 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-700 text-white text-xs font-mono rounded transition-colors whitespace-nowrap"
                  disabled={uiState.gold < uiState.upgradeCostRange}
                >
                  💰{uiState.upgradeCostRange}
                </button>
              </div>
            </div>

            <button
              onClick={toggleUpgrade}
              className="mt-3 w-full px-2 py-1 bg-gray-600 hover:bg-gray-700 text-white text-xs font-mono rounded transition-colors"
            >
              Tutup ✕
            </button>
          </div>
        )}

        {/* Start Next Wave Button */}
        {uiState.waveComplete && !uiState.gameOver && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20">
            <button
              onClick={startNextWave}
              className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold font-mono text-base sm:text-lg rounded-lg transition-colors shadow-lg shadow-emerald-900/50 animate-pulse"
            >
              ▶ Mulai Wave {uiState.wave + 1}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
