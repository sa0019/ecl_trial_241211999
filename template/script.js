// キャンバスとDOM要素の参照取得
const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const scoreDisplay = document.getElementById("score-display");
const resetBtn = document.getElementById("reset-btn");
const gameoverOverlay = document.getElementById("gameover-overlay");
const gameoverTextEl = document.getElementById("gameover-text");
const finalScoreEl = document.getElementById("final-score");
const retryBtn = document.getElementById("retry-btn");
const helpTextEl = document.getElementById("help-text");

// 操作説明の初期表示
if (helpTextEl) {
  helpTextEl.textContent = "Space: 開始 ／ ← →: バー移動 ／ 赤い中央で加速 ／ Esc: リセット";
}

// ゲーム設定定数（秒単位の速度で管理）
const CONFIG = {
  paddleWidth: 100,
  paddleHeight: 14,
  paddleSpeed: 420,
  boostZoneRatio: 0.3, // バー中央30%が加速ゾーン
  ballRadius: 8,
  baseBallSpeed: 280,
  boostBallSpeed: 460,
  blockRows: 5,
  blockCols: 7,
  blockWidth: 56,
  blockHeight: 20,
  blockPadding: 8,
  blockOffsetTop: 65,
  blockOffsetLeft: 20,
  blockColors: ["#f87171", "#fb923c", "#facc15", "#4ade80", "#38bdf8"]
};

// ゲーム全体で共有する状態（必要に応じて拡張する）
const state = {
  score: 0,
  lives: 3,
  isRunning: false,
  isWaitingStart: true,
  isGameOver: false,
  isClear: false,
  lastTime: 0,
  paddle: { x: 0, y: 0, width: CONFIG.paddleWidth, height: CONFIG.paddleHeight },
  ball: { x: 0, y: 0, radius: CONFIG.ballRadius, vx: 0, vy: 0, speed: CONFIG.baseBallSpeed, isBoosted: false },
  blocks: [],
  input: {
    left: false,
    right: false,
    up: false,
    down: false,
    action: false,
    pointerX: null,
    pointerY: null
  }
};

/**
 * ボールの位置と速度を初期状態（バー上待機）に戻す。
 */
function resetBall() {
  const angle = -Math.PI / 2 + (Math.random() * 0.6 - 0.3);
  state.ball = {
    x: state.paddle.x + state.paddle.width / 2,
    y: state.paddle.y - CONFIG.ballRadius - 2,
    radius: CONFIG.ballRadius,
    speed: CONFIG.baseBallSpeed,
    vx: Math.cos(angle) * CONFIG.baseBallSpeed,
    vy: Math.sin(angle) * CONFIG.baseBallSpeed,
    isBoosted: false
  };
  state.isWaitingStart = true;
}

/**
 * ブロックの初期配置を生成する。
 */
function createBlocks() {
  state.blocks = [];
  for (let r = 0; r < CONFIG.blockRows; r++) {
    for (let c = 0; c < CONFIG.blockCols; c++) {
      state.blocks.push({
        x: CONFIG.blockOffsetLeft + c * (CONFIG.blockWidth + CONFIG.blockPadding),
        y: CONFIG.blockOffsetTop + r * (CONFIG.blockHeight + CONFIG.blockPadding),
        width: CONFIG.blockWidth,
        height: CONFIG.blockHeight,
        color: CONFIG.blockColors[r % CONFIG.blockColors.length],
        alive: true
      });
    }
  }
}

/**
 * ゲーム状態を初期化する。
 * スコアやエンティティ配列のリセット、初期配置、オーバーレイの非表示を行う。
 */
function initGame() {
  state.score = 0;
  state.lives = 3;
  state.isRunning = true;
  state.isWaitingStart = true;
  state.isGameOver = false;
  state.isClear = false;
  state.lastTime = 0;

  gameoverOverlay.hidden = true;
  gameoverTextEl.textContent = "Game Over";
  gameoverTextEl.classList.remove("clear");

  state.paddle = {
    x: (canvas.width - CONFIG.paddleWidth) / 2,
    y: canvas.height - 40,
    width: CONFIG.paddleWidth,
    height: CONFIG.paddleHeight
  };

  resetBall();
  createBlocks();
  updateHud();
}

/**
 * 入力イベント（キーボード・マウス・タッチなど）を登録する。
 */
function setupInput() {
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") {
      state.input.left = true;
    } else if (e.key === "ArrowRight") {
      state.input.right = true;
    } else if (e.code === "Space" || e.key === " ") {
      e.preventDefault();
      state.input.action = true;
      if (state.isRunning && !state.isGameOver && state.isWaitingStart) {
        state.isWaitingStart = false;
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      initGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft") {
      state.input.left = false;
    } else if (e.key === "ArrowRight") {
      state.input.right = false;
    } else if (e.code === "Space" || e.key === " ") {
      state.input.action = false;
    }
  });
}

/**
 * 1フレーム分のゲーム状態を更新する。
 * @param {number} dt - 前フレームからの経過時間（秒単位などに正規化して扱う）
 */
function update(dt) {
  if (!state.isRunning || state.isGameOver) return;

  const { paddle, ball, input } = state;

  // バーの移動（矢印キー）
  if (input.left) {
    paddle.x = Math.max(0, paddle.x - CONFIG.paddleSpeed * dt);
  }
  if (input.right) {
    paddle.x = Math.min(canvas.width - paddle.width, paddle.x + CONFIG.paddleSpeed * dt);
  }

  // Space 押下待ち中はボールをバー中央に追従させる
  if (state.isWaitingStart) {
    ball.x = paddle.x + paddle.width / 2;
    ball.y = paddle.y - ball.radius - 2;
    return;
  }

  // ボールの移動
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // 左右の壁との反射
  if (ball.x - ball.radius < 0) {
    ball.x = ball.radius;
    ball.vx *= -1;
  } else if (ball.x + ball.radius > canvas.width) {
    ball.x = canvas.width - ball.radius;
    ball.vx *= -1;
  }

  // 上の壁との反射
  if (ball.y - ball.radius < 0) {
    ball.y = ball.radius;
    ball.vy *= -1;
  }

  // バーとの当たり判定（こだわりポイント：中央部分に当たると加速）
  if (
    ball.vy > 0 &&
    ball.y + ball.radius >= paddle.y &&
    ball.y - ball.radius <= paddle.y + paddle.height &&
    ball.x >= paddle.x &&
    ball.x <= paddle.x + paddle.width
  ) {
    const hitOffset = (ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2);

    if (Math.abs(hitOffset) <= CONFIG.boostZoneRatio) {
      ball.speed = CONFIG.boostBallSpeed;
      ball.isBoosted = true;
    } else {
      ball.speed = CONFIG.baseBallSpeed;
      ball.isBoosted = false;
    }

    const bounceAngle = hitOffset * (Math.PI / 3);
    ball.vx = ball.speed * Math.sin(bounceAngle);
    ball.vy = -ball.speed * Math.cos(bounceAngle);
    ball.y = paddle.y - ball.radius;
  }

  // ブロックとの当たり判定
  let remainingBlocks = 0;
  for (const block of state.blocks) {
    if (!block.alive) continue;
    remainingBlocks++;

    if (
      ball.x + ball.radius > block.x &&
      ball.x - ball.radius < block.x + block.width &&
      ball.y + ball.radius > block.y &&
      ball.y - ball.radius < block.y + block.height
    ) {
      block.alive = false;
      remainingBlocks--;
      ball.vy *= -1;
      state.score += ball.isBoosted ? 150 : 100;
      updateHud();
      break;
    }
  }

  // 全てのブロックを消したら終了（クリア）
  if (remainingBlocks === 0) {
    state.isClear = true;
    triggerGameOver();
    return;
  }

  // 画面下に落ちたらライフ減少
  if (ball.y - ball.radius > canvas.height) {
    state.lives--;
    if (state.lives <= 0) {
      state.isClear = false;
      triggerGameOver();
    } else {
      resetBall();
    }
  }
}

/**
 * 現在の状態をもとにキャンバスへ描画する。
 * @param {CanvasRenderingContext2D} context
 */
function render(context) {
  context.clearRect(0, 0, canvas.width, canvas.height);

  // ライフ表示
  context.fillStyle = "#f87171";
  context.font = "bold 16px sans-serif";
  context.textAlign = "right";
  context.fillText(`LIFE: ${"♥ ".repeat(Math.max(0, state.lives)).trim()}`, canvas.width - 16, 30);

  // 加速中の表示
  if (state.ball.isBoosted) {
    context.fillStyle = "#fb7185";
    context.textAlign = "left";
    context.fillText("SPEED UP!", 16, 30);
  }

  // 開始待ちメッセージ
  if (state.isRunning && !state.isGameOver && state.isWaitingStart) {
    context.fillStyle = "#e2e8f0";
    context.font = "bold 18px sans-serif";
    context.textAlign = "center";
    context.fillText("Press SPACE to Start", canvas.width / 2, canvas.height / 2 + 40);
  }

  // ブロックの描画
  for (const block of state.blocks) {
    if (!block.alive) continue;
    context.fillStyle = block.color;
    context.fillRect(block.x, block.y, block.width, block.height);
  }

  // バーの描画（通常部分）
  const { paddle, ball } = state;
  context.fillStyle = "#38bdf8";
  context.fillRect(paddle.x, paddle.y, paddle.width, paddle.height);

  // バーの加速ゾーン描画（中央の赤い部分）
  const boostWidth = paddle.width * CONFIG.boostZoneRatio;
  const boostX = paddle.x + (paddle.width - boostWidth) / 2;
  context.fillStyle = "#f43f5e";
  context.fillRect(boostX, paddle.y, boostWidth, paddle.height);

  // ボールの描画
  context.beginPath();
  context.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  context.fillStyle = ball.isBoosted ? "#fb7185" : "#ffffff";
  context.fill();
  context.closePath();
}

/**
 * スコアなどのUI表示を更新する。
 */
function updateHud() {
  scoreDisplay.textContent = `Score: ${state.score}`;
}

/**
 * ゲーム終了状態へ遷移し、最終スコアとオーバーレイを表示する。
 */
function triggerGameOver() {
  state.isRunning = false;
  state.isGameOver = true;
  if (state.isClear) {
    gameoverTextEl.textContent = "Game Clear!";
    gameoverTextEl.classList.add("clear");
  } else {
    gameoverTextEl.textContent = "Game Over";
    gameoverTextEl.classList.remove("clear");
  }
  finalScoreEl.textContent = `Score: ${state.score}`;
  gameoverOverlay.hidden = false;
}

/**
 * requestAnimationFrame によるメインループ。
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
  const dt = state.lastTime ? (timestamp - state.lastTime) / 1000 : 0;
  state.lastTime = timestamp;

  update(Math.min(dt, 0.05));
  render(ctx);

  requestAnimationFrame(gameLoop);
}

resetBtn.addEventListener("click", initGame);
retryBtn.addEventListener("click", initGame);

setupInput();
initGame();
requestAnimationFrame(gameLoop);