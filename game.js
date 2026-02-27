import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.162.0/build/three.module.js";

const scoreEl = document.getElementById("score");
const speedEl = document.getElementById("speed");
const statusEl = document.getElementById("status");
const startBtn = document.getElementById("startBtn");

const lanes = [-4, 0, 4];

function initThreeGame() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x091120, 25, 120);

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 500);
  camera.position.set(0, 9, 16);
  camera.lookAt(0, 2.5, -20);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  document.body.appendChild(renderer.domElement);

  const ambient = new THREE.AmbientLight(0x96bbff, 0.55);
  scene.add(ambient);

  const moon = new THREE.DirectionalLight(0x9ad7ff, 1.0);
  moon.position.set(14, 25, 12);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  scene.add(moon);

  const glow = new THREE.PointLight(0x2affd6, 15, 70, 1.2);
  glow.position.set(0, 5, -30);
  scene.add(glow);

  scene.background = new THREE.Color(0x0a101f);

  const groundGroup = new THREE.Group();
  scene.add(groundGroup);
  const groundGeom = new THREE.BoxGeometry(14, 1, 30);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x151f34, roughness: 0.8, metalness: 0.2, emissive: 0x0f1930, emissiveIntensity: 0.5 });

  for (let i = 0; i < 7; i += 1) {
    const tile = new THREE.Mesh(groundGeom, groundMat);
    tile.position.set(0, -0.5, -i * 29);
    tile.receiveShadow = true;
    groundGroup.add(tile);
  }

  const laneLineGeom = new THREE.BoxGeometry(0.15, 0.05, 30);
  const laneLineMat = new THREE.MeshStandardMaterial({ color: 0x41cdff, emissive: 0x41cdff, emissiveIntensity: 1.2 });
  for (let i = 0; i < 7; i += 1) {
    [-2, 2].forEach((x) => {
      const line = new THREE.Mesh(laneLineGeom, laneLineMat);
      line.position.set(x, 0.01, -i * 29);
      groundGroup.add(line);
    });
  }

  const player = new THREE.Group();
  scene.add(player);
  player.position.set(0, 1.35, 3);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 0.8), new THREE.MeshStandardMaterial({ color: 0xffaa2f, roughness: 0.4, metalness: 0.3 }));
  body.castShadow = true;
  body.position.y = 1.1;
  player.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: 0xffd4ab }));
  head.position.y = 2.2;
  head.castShadow = true;
  player.add(head);

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.6), new THREE.MeshStandardMaterial({ color: 0x253450 }));
  legs.position.y = 0.3;
  legs.castShadow = true;
  player.add(legs);

  const obstacleGeom = new THREE.BoxGeometry(2.2, 2.5, 2.2);
  const obstacleTallGeom = new THREE.BoxGeometry(2.2, 4.2, 2.2);
  const obstacleMat = new THREE.MeshStandardMaterial({ color: 0xff3555, emissive: 0x54000e, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.6 });
  const coinGeom = new THREE.TorusGeometry(0.5, 0.16, 8, 18);
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xffdd55, emissive: 0x998100, emissiveIntensity: 0.8, metalness: 0.7, roughness: 0.2 });

  const activeObstacles = [];
  const activeCoins = [];
  const state = { running: false, lane: 1, laneTarget: lanes[1], speed: 20, distance: 0, jumpVelocity: 0, jumpHeight: 0, isSliding: false, slideTimer: 0, spawnTimer: 0, coinTimer: 0, score: 0 };

  const reset = () => {
    Object.assign(state, { running: true, lane: 1, laneTarget: 0, speed: 20, distance: 0, jumpVelocity: 0, jumpHeight: 0, isSliding: false, slideTimer: 0, spawnTimer: 0, coinTimer: 0, score: 0 });
    player.position.set(0, 1.35, 3);
    player.scale.y = 1;
    activeObstacles.splice(0).forEach((o) => scene.remove(o.mesh));
    activeCoins.splice(0).forEach((c) => scene.remove(c.mesh));
    statusEl.textContent = "Run! Avoid the blocks and collect rings.";
    startBtn.textContent = "Restart";
  };

  const die = () => {
    state.running = false;
    statusEl.textContent = `Crashed! Final score ${Math.floor(state.score)}. Press Restart.`;
  };

  const spawnObstacle = () => {
    const tall = Math.random() < 0.35;
    const mesh = new THREE.Mesh(tall ? obstacleTallGeom : obstacleGeom, obstacleMat);
    mesh.position.set(lanes[Math.floor(Math.random() * 3)], tall ? 2.1 : 1.25, -90);
    mesh.castShadow = true;
    scene.add(mesh);
    activeObstacles.push({ mesh, height: tall ? 4.2 : 2.5, needsSlide: tall });
  };

  const spawnCoin = () => {
    const mesh = new THREE.Mesh(coinGeom, coinMat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(lanes[Math.floor(Math.random() * 3)], 2.3 + Math.random() * 1.1, -85);
    scene.add(mesh);
    activeCoins.push({ mesh });
  };

  window.addEventListener("keydown", (event) => {
    if (!state.running && (event.code === "Space" || event.code === "Enter")) return reset();
    if (!state.running) return;
    if (event.code === "ArrowLeft" || event.code === "KeyA") state.laneTarget = lanes[Math.max(0, --state.lane)];
    if (event.code === "ArrowRight" || event.code === "KeyD") state.laneTarget = lanes[Math.min(2, ++state.lane)];
    if ((event.code === "ArrowUp" || event.code === "Space") && state.jumpHeight <= 0.02) state.jumpVelocity = 11;
    if (event.code === "ArrowDown" || event.code === "KeyS") {
      state.isSliding = true;
      state.slideTimer = 0.6;
    }
  });

  startBtn.addEventListener("click", reset);
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const clock = new THREE.Clock();
  const collides = (obs) => {
    const dz = Math.abs(obs.mesh.position.z - player.position.z);
    const dx = Math.abs(obs.mesh.position.x - player.position.x);
    if (dz > 1.6 || dx > 1.25) return false;
    const playerBottom = player.position.y - 1.2 * player.scale.y;
    const playerTop = player.position.y + 1.5 * player.scale.y;
    const obsBottom = obs.mesh.position.y - obs.height / 2;
    const obsTop = obs.mesh.position.y + obs.height / 2;
    if (!(playerBottom <= obsTop && playerTop >= obsBottom)) return false;
    return !(obs.needsSlide && state.isSliding && playerTop < obs.mesh.position.y + 0.1);
  };

  const animate = () => {
    const delta = Math.min(0.032, clock.getDelta());
    if (state.running) {
      state.speed = Math.min(42, state.speed + delta * 0.8);
      state.distance += state.speed * delta;
      state.score += state.speed * delta * 1.6;
      groundGroup.children.forEach((t) => {
        t.position.z += state.speed * delta;
        if (t.position.z > 22) t.position.z -= 203;
      });

      player.position.x = THREE.MathUtils.lerp(player.position.x, state.laneTarget, 10 * delta);
      state.jumpVelocity -= 28 * delta;
      state.jumpHeight = Math.max(0, state.jumpHeight + state.jumpVelocity * delta);
      if (state.jumpHeight === 0 && state.jumpVelocity < 0) state.jumpVelocity = 0;
      if (state.isSliding) {
        state.slideTimer -= delta;
        player.scale.y = THREE.MathUtils.lerp(player.scale.y, 0.56, 18 * delta);
        if (state.slideTimer <= 0) state.isSliding = false;
      } else {
        player.scale.y = THREE.MathUtils.lerp(player.scale.y, 1, 16 * delta);
      }

      player.position.y = 1.35 + state.jumpHeight;
      const bob = Math.sin(state.distance * 0.25) * 0.08;
      body.position.y = 1.1 + bob;
      legs.position.y = 0.3 - bob * 0.7;

      state.spawnTimer -= delta;
      if (state.spawnTimer <= 0) {
        spawnObstacle();
        state.spawnTimer = THREE.MathUtils.randFloat(0.52, 0.95) * (20 / state.speed);
      }
      for (let i = activeObstacles.length - 1; i >= 0; i -= 1) {
        const o = activeObstacles[i];
        o.mesh.position.z += state.speed * delta;
        o.mesh.rotation.y += delta * 0.6;
        if (collides(o)) die();
        if (o.mesh.position.z > 12) {
          scene.remove(o.mesh);
          activeObstacles.splice(i, 1);
        }
      }

      state.coinTimer -= delta;
      if (state.coinTimer <= 0) {
        spawnCoin();
        state.coinTimer = THREE.MathUtils.randFloat(0.2, 0.55);
      }
      for (let i = activeCoins.length - 1; i >= 0; i -= 1) {
        const c = activeCoins[i];
        c.mesh.position.z += state.speed * delta;
        c.mesh.rotation.z += delta * 8;
        c.mesh.rotation.y += delta * 2;
        const dz = Math.abs(c.mesh.position.z - player.position.z);
        const dx = Math.abs(c.mesh.position.x - player.position.x);
        const dy = Math.abs(c.mesh.position.y - (player.position.y + 0.7));
        if (dz < 1.4 && dx < 1 && dy < 1.25) {
          state.score += 25;
          scene.remove(c.mesh);
          activeCoins.splice(i, 1);
        } else if (c.mesh.position.z > 12) {
          scene.remove(c.mesh);
          activeCoins.splice(i, 1);
        }
      }
    }

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, player.position.x * 0.28, 5 * delta);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, 9 + state.jumpHeight * 0.2, 4 * delta);
    scoreEl.textContent = Math.floor(state.score).toString();
    speedEl.textContent = state.speed.toFixed(1);
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  };

  animate();
}

function initCanvasFallback() {
  statusEl.textContent = "WebGL unavailable — running compatibility mode.";

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  document.body.appendChild(canvas);

  const state = { running: false, lane: 1, speed: 16, score: 0, jumpV: 0, jumpY: 0, slide: 0, spawn: 0, obstacles: [], coins: [] };
  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener("resize", resize);

  const reset = () => {
    Object.assign(state, { running: true, lane: 1, speed: 16, score: 0, jumpV: 0, jumpY: 0, slide: 0, spawn: 0, obstacles: [], coins: [] });
    statusEl.textContent = "Compatibility mode active. Run!";
    startBtn.textContent = "Restart";
  };
  startBtn.addEventListener("click", reset);

  window.addEventListener("keydown", (e) => {
    if (!state.running && (e.code === "Space" || e.code === "Enter")) return reset();
    if (!state.running) return;
    if (e.code === "ArrowLeft" || e.code === "KeyA") state.lane = Math.max(0, state.lane - 1);
    if (e.code === "ArrowRight" || e.code === "KeyD") state.lane = Math.min(2, state.lane + 1);
    if ((e.code === "ArrowUp" || e.code === "Space") && state.jumpY <= 0.1) state.jumpV = 12;
    if (e.code === "ArrowDown" || e.code === "KeyS") state.slide = 0.5;
  });

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;

    if (state.running) {
      state.speed = Math.min(30, state.speed + dt * 0.6);
      state.score += state.speed * dt * 1.7;
      state.jumpV -= 28 * dt;
      state.jumpY = Math.max(0, state.jumpY + state.jumpV * dt);
      if (!state.jumpY && state.jumpV < 0) state.jumpV = 0;
      state.slide = Math.max(0, state.slide - dt);

      state.spawn -= dt;
      if (state.spawn <= 0) {
        state.obstacles.push({ lane: Math.floor(Math.random() * 3), z: 0, tall: Math.random() < 0.35 });
        if (Math.random() < 0.8) state.coins.push({ lane: Math.floor(Math.random() * 3), z: -8, h: Math.random() * 1.8 + 0.5 });
        state.spawn = 0.55 + Math.random() * 0.7;
      }

      state.obstacles.forEach((o) => (o.z += state.speed * dt * 0.08));
      state.coins.forEach((c) => (c.z += state.speed * dt * 0.08));
      state.obstacles = state.obstacles.filter((o) => o.z < 11);
      state.coins = state.coins.filter((c) => c.z < 11);

      const playerY = state.jumpY + (state.slide > 0 ? -0.4 : 0);
      for (const o of state.obstacles) {
        if (Math.abs(o.z - 9) < 1.2 && o.lane === state.lane && playerY < (o.tall ? 0.3 : 1.3)) {
          state.running = false;
          statusEl.textContent = `Crashed in compatibility mode! Final score ${Math.floor(state.score)}.`;
        }
      }
      for (let i = state.coins.length - 1; i >= 0; i -= 1) {
        const c = state.coins[i];
        if (Math.abs(c.z - 9) < 1 && c.lane === state.lane && Math.abs(state.jumpY - c.h) < 1.2) {
          state.score += 25;
          state.coins.splice(i, 1);
        }
      }
    }

    const { width, height } = canvas;
    ctx.fillStyle = "#090b12";
    ctx.fillRect(0, 0, width, height);
    const horizon = height * 0.25;
    const laneBaseY = height * 0.87;

    for (let i = 14; i >= 0; i -= 1) {
      const p = i / 14;
      const z = p * 12;
      const scale = 1 / (z * 0.18 + 1);
      const y = horizon + (laneBaseY - horizon) * (1 - scale);
      const half = width * 0.4 * scale;
      ctx.strokeStyle = i % 2 ? "#193053" : "#132743";
      ctx.beginPath();
      ctx.moveTo(width / 2 - half, y);
      ctx.lineTo(width / 2 + half, y);
      ctx.stroke();
    }

    const perspectiveScale = (z) => 1 / (Math.max(0, z) * 0.18 + 1);
    const laneToX = (lane, z) => width / 2 + (lane - 1) * width * 0.18 * perspectiveScale(z);
    const zToY = (z) => {
      const scale = perspectiveScale(z);
      return horizon + (laneBaseY - horizon) * (1 - scale);
    };

    state.obstacles.forEach((o) => {
      const x = laneToX(o.lane, o.z);
      const y = zToY(o.z);
      const s = perspectiveScale(o.z);
      ctx.fillStyle = "#ff4564";
      ctx.fillRect(x - 36 * s, y - (o.tall ? 130 : 80) * s, 72 * s, (o.tall ? 130 : 80) * s);
    });

    state.coins.forEach((c) => {
      const x = laneToX(c.lane, c.z);
      const y = zToY(c.z) - c.h * 40;
      const s = perspectiveScale(c.z);
      ctx.strokeStyle = "#ffd966";
      ctx.lineWidth = 5 * s;
      ctx.beginPath();
      ctx.arc(x, y, 16 * s, 0, Math.PI * 2);
      ctx.stroke();
    });

    const playerX = laneToX(state.lane, 9);
    const playerY = laneBaseY - 80 - state.jumpY * 38;
    const playerH = state.slide > 0 ? 50 : 88;
    ctx.fillStyle = "#ffbb44";
    ctx.fillRect(playerX - 26, playerY - playerH, 52, playerH);

    scoreEl.textContent = Math.floor(state.score).toString();
    speedEl.textContent = state.speed.toFixed(1);
    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
}

try {
  initThreeGame();
} catch (error) {
  console.warn("3D renderer failed, switching to compatibility mode.", error);
  initCanvasFallback();
}
