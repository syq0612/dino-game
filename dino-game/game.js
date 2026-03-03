// game.js - 恐龙跑酷大冒险完整游戏逻辑

// 等待DOM加载完成
document.addEventListener('DOMContentLoaded', () => {
    // ---------- 获取DOM元素 ----------
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    
    // 显示元素
    const scoreSpan = document.getElementById('score');
    const highScoreSpan = document.getElementById('high-score');
    const speedSpan = document.getElementById('speed');
    const statusSpan = document.getElementById('status');
    
    // 按钮
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const restartBtn = document.getElementById('restartBtn');
    const soundBtn = document.getElementById('soundBtn');
    
    // 音效
    const jumpSound = document.getElementById('jumpSound');
    const crashSound = document.getElementById('crashSound');
    const scoreSound = document.getElementById('scoreSound');
    
    // ---------- 游戏常量 ----------
    const GROUND_Y = 350;           // 地面高度(y坐标)
    const DINO_WIDTH = 28;           // 恐龙宽度
    const DINO_STAND_HEIGHT = 42;    // 站立高度
    const DINO_DUCK_HEIGHT = 24;     // 下蹲高度
    const DINO_X = 100;              // 恐龙固定x位置
    
    // 物理常量
    const GRAVITY = 0.9;
    const JUMP_VELOCITY = -15;
    
    // 障碍物类型
    const OBSTACLE_TYPES = {
        SMALL_CACTUS: 0,   // 小仙人掌 (需要跳跃)
        BIG_CACTUS: 1,     // 大仙人掌 (需要跳跃)
        PTERODACTYL: 2     // 翼龙 (需要下蹲)
    };
    
    // ---------- 游戏状态变量 ----------
    let gameState = 'ready';          // ready, playing, paused, gameover
    let score = 0;                    // 当前分数 (浮点)
    let highScore = 0;                // 最高分
    let gameSpeed = 5.0;              // 初始移动速度(像素/帧)
    let speedMultiplier = 1.0;        // 速度倍数显示用
    let soundEnabled = true;           // 音效开关
    
    // 恐龙属性
    let dino = {
        x: DINO_X,
        y: GROUND_Y - DINO_STAND_HEIGHT,  // 站立y
        width: DINO_WIDTH,
        height: DINO_STAND_HEIGHT,
        isJumping: false,
        isDucking: false,
        vy: 0,                            // 垂直速度
        groundY: GROUND_Y - DINO_STAND_HEIGHT  // 站立时底部对齐地面
    };
    
    // 障碍物数组
    let obstacles = [];
    
    // 帧率控制
    let animationId = null;
    let frameCounter = 0;                 // 用于生成障碍物的计数器
    
    // 音效标记 (防止连续播放)
    let scoreMilestone = 0;               // 每100分播放音效
    
    // ---------- 初始化最高分 ----------
    try {
        const saved = localStorage.getItem('dinoHighScore');
        if (saved) highScore = parseInt(saved, 10) || 0;
    } catch (e) { /* 忽略 */ }
    highScoreSpan.textContent = highScore;
    
    // ---------- 辅助函数：更新状态显示 ----------
    function updateStatusUI() {
        // 更新状态标签样式和文字
        statusSpan.className = '';
        switch (gameState) {
            case 'ready':
                statusSpan.textContent = '准备开始';
                statusSpan.classList.add('status-ready');
                break;
            case 'playing':
                statusSpan.textContent = '游戏中';
                statusSpan.classList.add('status-playing');
                break;
            case 'paused':
                statusSpan.textContent = '已暂停';
                statusSpan.classList.add('status-paused');
                break;
            case 'gameover':
                statusSpan.textContent = '游戏结束';
                statusSpan.classList.add('status-gameover');
                break;
        }
        
        // 更新按钮状态
        startBtn.disabled = (gameState === 'playing' || gameState === 'paused');
        pauseBtn.disabled = (gameState !== 'playing' && gameState !== 'paused');
        // 暂停按钮文字/图标切换
        if (gameState === 'paused') {
            pauseBtn.innerHTML = '<i class="fas fa-play"></i> 继续';
        } else {
            pauseBtn.innerHTML = '<i class="fas fa-pause"></i> 暂停';
        }
    }
    
    // 更新分数显示
    function updateScoreDisplay() {
        scoreSpan.textContent = Math.floor(score);          // 显示整数
        // 速度显示保留一位小数
        speedSpan.textContent = speedMultiplier.toFixed(1) + 'x';
        
        // 最高分更新
        if (Math.floor(score) > highScore) {
            highScore = Math.floor(score);
            highScoreSpan.textContent = highScore;
            // 保存到localStorage
            try { localStorage.setItem('dinoHighScore', highScore); } catch (e) {}
        }
    }
    
    // ---------- 音效播放 ----------
    function playSound(soundElement) {
        if (!soundEnabled) return;
        try {
            // 克隆节点以支持重叠播放
            const sound = soundElement.cloneNode();
            sound.volume = 0.4;  // 避免太吵
            sound.play().catch(e => {});
        } catch (e) {}
    }
    
    // ---------- 重置游戏 ----------
    function resetGame() {
        // 停止动画
        if (animationId) {
            cancelAnimationFrame(animationId);
            animationId = null;
        }
        
        // 重置状态
        gameState = 'ready';
        score = 0;
        gameSpeed = 5.0;
        speedMultiplier = 1.0;
        obstacles = [];
        frameCounter = 0;
        
        // 重置恐龙
        dino.y = GROUND_Y - DINO_STAND_HEIGHT;
        dino.height = DINO_STAND_HEIGHT;
        dino.isJumping = false;
        dino.isDucking = false;
        dino.vy = 0;
        
        // 更新UI
        updateScoreDisplay();
        updateStatusUI();
        
        // 重绘静态场景
        draw();
    }
    
    // ---------- 开始游戏 ----------
    function startGame() {
        if (gameState === 'playing') return;
        // 如果是从ready或gameover开始，确保重置？但重新开始按钮会调用reset，开始按钮直接开始如果状态不是暂停
        if (gameState === 'paused') {
            // 暂停状态直接继续
            gameState = 'playing';
            updateStatusUI();
            gameLoop();
            return;
        }
        // 如果是ready或gameover，重置并开始
        if (gameState === 'ready' || gameState === 'gameover') {
            resetGame(); // reset会将状态设为ready，我们需要再设为playing
            gameState = 'playing';
            updateStatusUI();
            gameLoop();
        }
    }
    
    // ---------- 暂停/继续 ----------
    function togglePause() {
        if (gameState === 'playing') {
            gameState = 'paused';
            updateStatusUI();
            if (animationId) {
                cancelAnimationFrame(animationId);
                animationId = null;
            }
        } else if (gameState === 'paused') {
            gameState = 'playing';
            updateStatusUI();
            gameLoop();
        }
    }
    
    // ---------- 切换音效 ----------
    function toggleSound() {
        soundEnabled = !soundEnabled;
        if (soundEnabled) {
            soundBtn.innerHTML = '<i class="fas fa-volume-up"></i> 音效: 开';
        } else {
            soundBtn.innerHTML = '<i class="fas fa-volume-mute"></i> 音效: 关';
        }
    }
    
    // ---------- 生成障碍物 ----------
    function generateObstacle() {
        // 随机类型，随着分数提高出现翼龙
        let type = OBSTACLE_TYPES.SMALL_CACTUS;
        const rand = Math.random();
        if (score > 300) {
            // 高分时段：翼龙概率增加
            if (rand < 0.4) type = OBSTACLE_TYPES.PTERODACTYL;
            else if (rand < 0.7) type = OBSTACLE_TYPES.BIG_CACTUS;
            else type = OBSTACLE_TYPES.SMALL_CACTUS;
        } else if (score > 150) {
            if (rand < 0.2) type = OBSTACLE_TYPES.PTERODACTYL;
            else if (rand < 0.6) type = OBSTACLE_TYPES.BIG_CACTUS;
            else type = OBSTACLE_TYPES.SMALL_CACTUS;
        } else {
            if (rand < 0.3) type = OBSTACLE_TYPES.BIG_CACTUS;
            else type = OBSTACLE_TYPES.SMALL_CACTUS;
        }
        
        let width, height, y, color;
        switch (type) {
            case OBSTACLE_TYPES.SMALL_CACTUS:
                width = 16;
                height = 32;
                y = GROUND_Y - height;  // 底部着地
                color = '#6b8e23';
                break;
            case OBSTACLE_TYPES.BIG_CACTUS:
                width = 24;
                height = 48;
                y = GROUND_Y - height;
                color = '#556b2f';
                break;
            case OBSTACLE_TYPES.PTERODACTYL:
                width = 28;
                height = 16;
                y = GROUND_Y - 45;      // 低空飞行，约310左右，与恐龙下蹲配合
                color = '#8b4513';
                break;
        }
        
        obstacles.push({
            x: canvas.width,
            y: y,
            width: width,
            height: height,
            type: type,
            color: color
        });
    }
    
    // ---------- 碰撞检测(矩形重叠) ----------
    function checkCollision(dinoRect, obs) {
        return (dinoRect.x < obs.x + obs.width &&
                dinoRect.x + dinoRect.width > obs.x &&
                dinoRect.y < obs.y + obs.height &&
                dinoRect.y + dinoRect.height > obs.y);
    }
    
    // ---------- 更新逻辑(每帧) ----------
    function update() {
        if (gameState !== 'playing') return;
        
        // 1. 恐龙物理
        if (dino.isJumping) {
            dino.vy += GRAVITY;
            dino.y += dino.vy;
            
            // 落地检测
            if (dino.y >= GROUND_Y - dino.height) {
                dino.y = GROUND_Y - dino.height;
                dino.isJumping = false;
                dino.vy = 0;
                // 落地后检查是否还按着下蹲
                if (dino.isDucking) {
                    dino.height = DINO_DUCK_HEIGHT;
                    dino.y = GROUND_Y - dino.height;
                }
            }
        } else {
            // 非跳跃时，根据下蹲调整高度
            if (dino.isDucking) {
                dino.height = DINO_DUCK_HEIGHT;
                dino.y = GROUND_Y - dino.height;
            } else {
                dino.height = DINO_STAND_HEIGHT;
                dino.y = GROUND_Y - dino.height;
            }
        }
        
        // 2. 移动障碍物
        for (let i = obstacles.length - 1; i >= 0; i--) {
            obstacles[i].x -= gameSpeed;
            // 移出左侧屏幕的移除
            if (obstacles[i].x + obstacles[i].width < 0) {
                obstacles.splice(i, 1);
            }
        }
        
        // 3. 障碍物生成 (基于帧计数和速度调整间隔)
        frameCounter++;
        let generateInterval = Math.max(50, 120 - Math.floor(gameSpeed * 3));
        if (frameCounter > generateInterval) {
            generateObstacle();
            frameCounter = 0;
        }
        
        // 4. 碰撞检测
        const dinoRect = {
            x: dino.x,
            y: dino.y,
            width: dino.width,
            height: dino.height
        };
        
        for (let obs of obstacles) {
            if (checkCollision(dinoRect, obs)) {
                // 游戏结束
                gameState = 'gameover';
                playSound(crashSound);
                updateStatusUI();
                // 停止动画
                if (animationId) {
                    cancelAnimationFrame(animationId);
                    animationId = null;
                }
                return;  // 立即停止更新
            }
        }
        
        // 5. 分数递增 (与速度相关)
        score += 0.2 * speedMultiplier;
        // 里程碑音效 (每100分)
        if (Math.floor(score) > 0 && Math.floor(score) % 100 === 0 && Math.floor(score) > scoreMilestone) {
            scoreMilestone = Math.floor(score);
            playSound(scoreSound);
        }
        
        // 6. 速度提升 (基于分数)
        speedMultiplier = 1.0 + Math.floor(score / 200) * 0.2;
        if (speedMultiplier > 3.0) speedMultiplier = 3.0;
        gameSpeed = 5.0 * speedMultiplier;  // 基础速度5
        
        // 更新显示
        updateScoreDisplay();
    }
    
    // ---------- 绘制 ----------
    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // 绘制天空渐变
        const skyGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
        skyGrad.addColorStop(0, '#87CEEB');
        skyGrad.addColorStop(0.8, '#E0F6FF');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // 绘制地面
        ctx.fillStyle = '#8B7355';
        ctx.fillRect(0, GROUND_Y, canvas.width, 5);
        ctx.fillStyle = '#5D3A1A';
        ctx.fillRect(0, GROUND_Y+5, canvas.width, 15);
        
        // 绘制远处山脉(装饰)
        ctx.fillStyle = '#A9A9A9';
        ctx.beginPath();
        ctx.moveTo(0, GROUND_Y-40);
        ctx.lineTo(80, GROUND_Y-80);
        ctx.lineTo(160, GROUND_Y-60);
        ctx.lineTo(240, GROUND_Y-90);
        ctx.lineTo(320, GROUND_Y-50);
        ctx.lineTo(400, GROUND_Y-70);
        ctx.lineTo(480, GROUND_Y-30);
        ctx.lineTo(560, GROUND_Y-60);
        ctx.lineTo(640, GROUND_Y-40);
        ctx.lineTo(720, GROUND_Y-70);
        ctx.lineTo(800, GROUND_Y-30);
        ctx.lineTo(800, GROUND_Y);
        ctx.lineTo(0, GROUND_Y);
        ctx.fillStyle = '#C0C0C0';
        ctx.fill();
        
        // 绘制障碍物
        for (let obs of obstacles) {
            // 根据类型添加细节
            ctx.fillStyle = obs.color;
            ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
            
            if (obs.type === OBSTACLE_TYPES.SMALL_CACTUS) {
                ctx.fillStyle = '#458B00';
                ctx.fillRect(obs.x+3, obs.y-5, 4, 10);
                ctx.fillRect(obs.x+9, obs.y-8, 4, 12);
            } else if (obs.type === OBSTACLE_TYPES.BIG_CACTUS) {
                ctx.fillStyle = '#2E4E1A';
                ctx.fillRect(obs.x+5, obs.y-8, 5, 15);
                ctx.fillRect(obs.x+14, obs.y-12, 5, 18);
            } else if (obs.type === OBSTACLE_TYPES.PTERODACTYL) {
                // 简单画翅膀
                ctx.fillStyle = '#8B4513';
                ctx.fillRect(obs.x-5, obs.y+2, 8, 4);
                ctx.fillRect(obs.x+obs.width, obs.y+2, 8, 4);
            }
        }
        
        // 绘制恐龙 (像素风格)
        ctx.fillStyle = '#4A4A4A';
        // 身体
        ctx.fillRect(dino.x, dino.y, dino.width, dino.height);
        // 肚子颜色稍浅
        ctx.fillStyle = '#6B6B6B';
        ctx.fillRect(dino.x+4, dino.y+4, dino.width-8, dino.height-8);
        // 眼睛
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.arc(dino.x+20, dino.y+8, 4, 0, Math.PI*2);
        ctx.fill();
        ctx.fillStyle = 'black';
        ctx.beginPath();
        ctx.arc(dino.x+22, dino.y+6, 2, 0, Math.PI*2);
        ctx.fill();
        // 睫毛
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(dino.x+25, dino.y+2);
        ctx.lineTo(dino.x+28, dino.y-2);
        ctx.stroke();
        
        // 腿 (根据状态)
        ctx.fillStyle = '#3A3A3A';
        if (!dino.isJumping) {
            if (dino.isDucking) {
                // 下蹲时腿短
                ctx.fillRect(dino.x+4, dino.y+dino.height-2, 5, 6);
                ctx.fillRect(dino.x+16, dino.y+dino.height-2, 5, 6);
            } else {
                ctx.fillRect(dino.x+4, dino.y+dino.height-2, 5, 8);
                ctx.fillRect(dino.x+16, dino.y+dino.height-2, 5, 8);
            }
        } else {
            // 跳跃时腿向后
            ctx.fillRect(dino.x+2, dino.y+dino.height-4, 5, 8);
            ctx.fillRect(dino.x+18, dino.y+dino.height-4, 5, 8);
        }
        
        // 尾巴
        ctx.fillStyle = '#4A4A4A';
        ctx.fillRect(dino.x-8, dino.y+dino.height-10, 8, 6);
        
        // 绘制游戏状态提示
        if (gameState === 'ready') {
            ctx.fillStyle = 'rgba(0,0,0,0.7)';
            ctx.fillRect(250, 150, 300, 80);
            ctx.fillStyle = 'white';
            ctx.font = '20px "Press Start 2P", cursive';
            ctx.textAlign = 'center';
            ctx.fillText('按 空格 开始', canvas.width/2, 200);
        } else if (gameState === 'paused') {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(280, 170, 240, 60);
            ctx.fillStyle = 'yellow';
            ctx.font = '24px "Press Start 2P", cursive';
            ctx.textAlign = 'center';
            ctx.fillText('暂停中', canvas.width/2, 220);
        } else if (gameState === 'gameover') {
            ctx.fillStyle = 'rgba(150,0,0,0.8)';
            ctx.fillRect(220, 150, 360, 90);
            ctx.fillStyle = 'white';
            ctx.font = '18px "Press Start 2P", cursive';
            ctx.textAlign = 'center';
            ctx.fillText('游戏结束', canvas.width/2, 190);
            ctx.font = '14px "Press Start 2P", cursive';
            ctx.fillText('得分: ' + Math.floor(score), canvas.width/2, 230);
        }
    }
    
    // ---------- 游戏循环 ----------
    function gameLoop() {
        if (gameState !== 'playing') return;
        
        update();
        draw();
        
        animationId = requestAnimationFrame(gameLoop);
    }
    
    // ---------- 键盘事件 ----------
    function handleKeyDown(e) {
        const key = e.key;
        // 阻止空格和箭头滚动
        if (key === ' ' || key === 'Space' || key === 'ArrowUp' || key === 'ArrowDown') {
            e.preventDefault();
        }
        
        // 只在游戏进行中处理控制
        if (gameState !== 'playing') return;
        
        // 跳跃：空格 或 上箭头
        if (key === ' ' || key === 'Space' || key === 'ArrowUp') {
            if (!dino.isJumping && !dino.isDucking) {
                dino.isJumping = true;
                dino.vy = JUMP_VELOCITY;
                playSound(jumpSound);
            }
        }
        
        // 下蹲：下箭头
        if (key === 'ArrowDown') {
            if (!dino.isJumping) {
                dino.isDucking = true;
                // 立即改变高度和y
                dino.height = DINO_DUCK_HEIGHT;
                dino.y = GROUND_Y - dino.height;
            }
        }
    }
    
    function handleKeyUp(e) {
        const key = e.key;
        if (key === ' ' || key === 'Space' || key === 'ArrowUp' || key === 'ArrowDown') {
            e.preventDefault();
        }
        
        if (gameState !== 'playing') return;
        
        // 松开下蹲
        if (key === 'ArrowDown') {
            dino.isDucking = false;
            if (!dino.isJumping) {
                dino.height = DINO_STAND_HEIGHT;
                dino.y = GROUND_Y - dino.height;
            }
        }
    }
    
    // 窗口失去焦点时重置下蹲状态，防止卡键
    window.addEventListener('blur', () => {
        if (dino.isDucking) {
            dino.isDucking = false;
            if (!dino.isJumping) {
                dino.height = DINO_STAND_HEIGHT;
                dino.y = GROUND_Y - dino.height;
            }
        }
    });
    
    // ---------- 绑定事件 ----------
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
    
    startBtn.addEventListener('click', startGame);
    pauseBtn.addEventListener('click', togglePause);
    restartBtn.addEventListener('click', () => {
        resetGame();
        // 如果当前是暂停或游戏中，重置后画布更新
        draw();
    });
    soundBtn.addEventListener('click', toggleSound);
    
    // 初始绘制
    resetGame();
    
    // 禁用右键菜单(可选)
    canvas.addEventListener('contextmenu', e => e.preventDefault());
});