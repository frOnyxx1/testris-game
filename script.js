// Константы игры
const BOARD_WIDTH = 10;
const BOARD_HEIGHT = 20;
const CELL_SIZE = 30;

// Цвета для разных типов фигур
const COLORS = {
    I: '#00f0f0',
    O: '#f0f000',
    T: '#a000f0',
    S: '#00f000',
    Z: '#f00000',
    J: '#0000f0',
    L: '#f0a000'
};

// Формы тетромино
const TETROMINOS = {
    I: [
        [0,0,0,0],
        [1,1,1,1],
        [0,0,0,0],
        [0,0,0,0]
    ],
    O: [
        [1,1],
        [1,1]
    ],
    T: [
        [0,1,0],
        [1,1,1],
        [0,0,0]
    ],
    S: [
        [0,1,1],
        [1,1,0],
        [0,0,0]
    ],
    Z: [
        [1,1,0],
        [0,1,1],
        [0,0,0]
    ],
    J: [
        [1,0,0],
        [1,1,1],
        [0,0,0]
    ],
    L: [
        [0,0,1],
        [1,1,1],
        [0,0,0]
    ]
};

// Игровые переменные
let board = [];
let currentPiece = null;
let nextPiece = null;
let score = 0;
let level = 1;
let lines = 0;
let dropTime = 0;
let lastTime = 0;
let gameRunning = false;
let gamePaused = false;
let currentUser = '';
let personalBest = 0;

// Canvas элементы
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');

// Система сохранения данных
class GameStorage {
    static saveUserData(username, score, level, lines) {
        const userData = this.getUserData(username);
        if (score > userData.bestScore) {
            userData.bestScore = score;
            userData.bestLevel = level;
            userData.bestLines = lines;
            userData.lastPlayed = new Date().toISOString();
        }
        userData.gamesPlayed++;
        
        localStorage.setItem(`tetris_user_${username}`, JSON.stringify(userData));
        this.updateLeaderboard(username, userData.bestScore, userData.bestLevel, userData.bestLines);
        return score > (userData.bestScore - score); // Новый рекорд?
    }
    
    static getUserData(username) {
        const data = localStorage.getItem(`tetris_user_${username}`);
        if (data) {
            return JSON.parse(data);
        }
        return {
            username: username,
            bestScore: 0,
            bestLevel: 1,
            bestLines: 0,
            gamesPlayed: 0,
            lastPlayed: new Date().toISOString()
        };
    }
    
    static updateLeaderboard(username, score, level, lines) {
        let leaderboard = this.getLeaderboard();
        const existingIndex = leaderboard.findIndex(entry => entry.username === username);
        
        const entry = {
            username: username,
            score: score,
            level: level,
            lines: lines,
            date: new Date().toISOString()
        };
        
        if (existingIndex !== -1) {
            if (score > leaderboard[existingIndex].score) {
                leaderboard[existingIndex] = entry;
            }
        } else {
            leaderboard.push(entry);
        }
        
        leaderboard.sort((a, b) => b.score - a.score);
        leaderboard = leaderboard.slice(0, 10); // Топ 10
        
        localStorage.setItem('tetris_leaderboard', JSON.stringify(leaderboard));
    }
    
    static getLeaderboard() {
        const data = localStorage.getItem('tetris_leaderboard');
        return data ? JSON.parse(data) : [];
    }
}

// Управление экранами
function showScreen(screenId) {
    const screens = ['login-screen', 'main-menu', 'game-screen', 'leaderboard-screen'];
    screens.forEach(id => {
        document.getElementById(id).classList.add('hidden');
    });
    document.getElementById(screenId).classList.remove('hidden');
}

// Вход в систему
function login() {
    const username = document.getElementById('username-input').value.trim();
    if (username.length < 2) {
        alert('Никнейм должен содержать минимум 2 символа');
        return;
    }
    
    currentUser = username;
    const userData = GameStorage.getUserData(username);
    personalBest = userData.bestScore;
    
    document.getElementById('current-user').textContent = username;
    document.getElementById('personal-best').textContent = personalBest.toLocaleString();
    
    showScreen('main-menu');
}

function logout() {
    currentUser = '';
    personalBest = 0;
    document.getElementById('username-input').value = '';
    showScreen('login-screen');
}

// Доска лидеров
function showLeaderboard() {
    const leaderboard = GameStorage.getLeaderboard();
    const content = document.getElementById('leaderboard-content');
    
    if (leaderboard.length === 0) {
        content.innerHTML = '<div style="text-align: center; color: rgba(255,255,255,0.6); padding: 40px;">Пока нет записей</div>';
    } else {
        content.innerHTML = leaderboard.map((entry, index) => {
            const isCurrentUser = entry.username === currentUser;
            const rankClass = index === 0 ? 'first' : index === 1 ? 'second' : index === 2 ? 'third' : '';
            const date = new Date(entry.date).toLocaleDateString('ru-RU');
            
            return `
                <div class="leader-item ${isCurrentUser ? 'current-user' : ''}">
                    <div class="leader-rank ${rankClass}">${index + 1}</div>
                    <div class="leader-info">
                        <div class="leader-name">${entry.username} ${isCurrentUser ? '(Вы)' : ''}</div>
                        <div class="leader-details">Уровень ${entry.level} • ${entry.lines} линий • ${date}</div>
                    </div>
                    <div class="leader-score">${entry.score.toLocaleString()}</div>
                </div>
            `;
        }).join('');
    }
    
    showScreen('leaderboard-screen');
}

function hideLeaderboard() {
    if (gameRunning) {
        showScreen('game-screen');
    } else {
        showScreen('main-menu');
    }
}

// Игровая логика
function initBoard() {
    board = [];
    for (let y = 0; y < BOARD_HEIGHT; y++) {
        board[y] = [];
        for (let x = 0; x < BOARD_WIDTH; x++) {
            board[y][x] = 0;
        }
    }
}

function createPiece(type) {
    const shapes = Object.keys(TETROMINOS);
    const pieceType = type || shapes[Math.floor(Math.random() * shapes.length)];
    
    return {
        type: pieceType,
        shape: TETROMINOS[pieceType],
        x: Math.floor(BOARD_WIDTH / 2) - Math.floor(TETROMINOS[pieceType][0].length / 2),
        y: 0,
        color: COLORS[pieceType]
    };
}

function isValidMove(piece, dx, dy, rotation) {
    const shape = rotation || piece.shape;
    const newX = piece.x + dx;
    const newY = piece.y + dy;
    
    for (let y = 0; y < shape.length; y++) {
        for (let x = 0; x < shape[y].length; x++) {
            if (shape[y][x]) {
                const boardX = newX + x;
                const boardY = newY + y;
                
                if (boardX < 0 || boardX >= BOARD_WIDTH || 
                    boardY >= BOARD_HEIGHT || 
                    (boardY >= 0 && board[boardY][boardX])) {
                    return false;
                }
            }
        }
    }
    return true;
}

function rotatePiece(piece) {
    const rotated = [];
    const size = piece.shape.length;
    
    for (let i = 0; i < size; i++) {
        rotated[i] = [];
        for (let j = 0; j < size; j++) {
            rotated[i][j] = piece.shape[size - 1 - j][i];
        }
    }
    
    return rotated;
}

function placePiece(piece) {
    for (let y = 0; y < piece.shape.length; y++) {
        for (let x = 0; x < piece.shape[y].length; x++) {
            if (piece.shape[y][x]) {
                const boardY = piece.y + y;
                const boardX = piece.x + x;
                if (boardY >= 0) {
                    board[boardY][boardX] = piece.color;
                }
            }
        }
    }
}

function clearLines() {
    let linesCleared = 0;
    
    for (let y = BOARD_HEIGHT - 1; y >= 0; y--) {
        if (board[y].every(cell => cell !== 0)) {
            board.splice(y, 1);
            board.unshift(new Array(BOARD_WIDTH).fill(0));
            linesCleared++;
            y++;
        }
    }
    
    if (linesCleared > 0) {
        lines += linesCleared;
        
        const points = [0, 100, 300, 500, 800];
        score += points[linesCleared] * level;
        
        level = Math.floor(lines / 10) + 1;
        
        updateUI();
    }
}

function updateUI() {
    document.getElementById('score').textContent = score.toLocaleString();
    document.getElementById('level').textContent = level;
    document.getElementById('lines').textContent = lines;
    document.getElementById('best-score').textContent = personalBest.toLocaleString();
    document.getElementById('game-username').textContent = currentUser;
}

function drawCell(ctx, x, y, color, size = CELL_SIZE) {
    // Основной цвет
    ctx.fillStyle = color;
    ctx.fillRect(x * size, y * size, size, size);
    
    // Градиент для объема
    const gradient = ctx.createLinearGradient(x * size, y * size, (x + 1) * size, (y + 1) * size);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x * size, y * size, size, size);
    
    // Граница
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x * size, y * size, size, size);
}

function drawBoard() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Сетка
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= BOARD_WIDTH; x++) {
        ctx.beginPath();
        ctx.moveTo(x * CELL_SIZE, 0);
        ctx.lineTo(x * CELL_SIZE, BOARD_HEIGHT * CELL_SIZE);
        ctx.stroke();
    }
    for (let y = 0; y <= BOARD_HEIGHT; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * CELL_SIZE);
        ctx.lineTo(BOARD_WIDTH * CELL_SIZE, y * CELL_SIZE);
        ctx.stroke();
    }
    
    // Размещенные фигуры
    for (let y = 0; y < BOARD_HEIGHT; y++) {
        for (let x = 0; x < BOARD_WIDTH; x++) {
            if (board[y][x]) {
                drawCell(ctx, x, y, board[y][x]);
            }
        }
    }
    
    // Текущая фигура
    if (currentPiece) {
        for (let y = 0; y < currentPiece.shape.length; y++) {
            for (let x = 0; x < currentPiece.shape[y].length; x++) {
                if (currentPiece.shape[y][x]) {
                    drawCell(ctx, currentPiece.x + x, currentPiece.y + y, currentPiece.color);
                }
            }
        }
    }
}

function drawNextPiece() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    
    if (nextPiece) {
        const cellSize = 20;
        const offsetX = (nextCanvas.width - nextPiece.shape[0].length * cellSize) / 2;
        const offsetY = (nextCanvas.height - nextPiece.shape.length * cellSize) / 2;
        
        for (let y = 0; y < nextPiece.shape.length; y++) {
            for (let x = 0; x < nextPiece.shape[y].length; x++) {
                if (nextPiece.shape[y][x]) {
                    // Основной цвет
                    nextCtx.fillStyle = nextPiece.color;
                    nextCtx.fillRect(
                        offsetX + x * cellSize, 
                        offsetY + y * cellSize, 
                        cellSize, 
                        cellSize
                    );
                    
                    // Градиент
                    const gradient = nextCtx.createLinearGradient(
                        offsetX + x * cellSize, 
                        offsetY + y * cellSize,
                        offsetX + (x + 1) * cellSize, 
                        offsetY + (y + 1) * cellSize
                    );
                    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
                    gradient.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
                    nextCtx.fillStyle = gradient;
                    nextCtx.fillRect(
                        offsetX + x * cellSize, 
                        offsetY + y * cellSize, 
                        cellSize, 
                        cellSize
                    );
                    
                    // Граница
                    nextCtx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
                    nextCtx.lineWidth = 1;
                    nextCtx.strokeRect(
                        offsetX + x * cellSize, 
                        offsetY + y * cellSize, 
                        cellSize, 
                        cellSize
                    );
                }
            }
        }
    }
}

function dropPiece() {
    if (isValidMove(currentPiece, 0, 1)) {
        currentPiece.y++;
    } else {
        placePiece(currentPiece);
        clearLines();
        
        currentPiece = nextPiece;
        nextPiece = createPiece();
        
        if (!isValidMove(currentPiece, 0, 0)) {
            gameOver();
            return;
        }
    }
}

function gameOver() {
    gameRunning = false;
    
    // Сохранение результата
    const isNewRecord = GameStorage.saveUserData(currentUser, score, level, lines);
    
    // Обновление личного рекорда
    const userData = GameStorage.getUserData(currentUser);
    personalBest = userData.bestScore;
    
    // Отображение результатов
    document.getElementById('final-score').textContent = score.toLocaleString();
    document.getElementById('final-level').textContent = level;
    document.getElementById('final-lines').textContent = lines;
    
    if (isNewRecord) {
        document.getElementById('new-record').classList.remove('hidden');
    } else {
        document.getElementById('new-record').classList.add('hidden');
    }
    
    document.getElementById('game-over').classList.remove('hidden');
}

function startGame() {
    initBoard();
    currentPiece = createPiece();
    nextPiece = createPiece();
    score = 0;
    level = 1;
    lines = 0;
    dropTime = 0;
    gameRunning = true;
    gamePaused = false;
    
    document.getElementById('game-over').classList.add('hidden');
    document.getElementById('pause-overlay').classList.add('hidden');
    
    updateUI();
    showScreen('game-screen');
    gameLoop();
}

function pauseGame() {
    if (!gameRunning) return;
    
    gamePaused = !gamePaused;
    const pauseBtn = document.getElementById('pause-btn');
    const pauseOverlay = document.getElementById('pause-overlay');
    
    if (gamePaused) {
        pauseBtn.innerHTML = '<i class="fas fa-play"></i>';
        pauseOverlay.classList.remove('hidden');
    } else {
        pauseBtn.innerHTML = '<i class="fas fa-pause"></i>';
        pauseOverlay.classList.add('hidden');
        gameLoop();
    }
}

function exitToMenu() {
    gameRunning = false;
    gamePaused = false;
    document.getElementById('game-over').classList.add('hidden');
    showScreen('main-menu');
}

function gameLoop(time = 0) {
    if (!gameRunning || gamePaused) return;
    
    const deltaTime = time - lastTime;
    lastTime = time;
    dropTime += deltaTime;
    
    const dropInterval = Math.max(50, 1000 - (level - 1) * 100);
    
    if (dropTime > dropInterval) {
        dropPiece();
        dropTime = 0;
    }
    
    drawBoard();
    drawNextPiece();
    
    requestAnimationFrame(gameLoop);
}

// Обработка клавиатуры
document.addEventListener('keydown', (e) => {
    if (!gameRunning || gamePaused) {
        if (e.code === 'KeyP' && gameRunning) {
            pauseGame();
        }
        return;
    }
    
    if (!currentPiece) return;
    
    switch(e.code) {
        case 'ArrowLeft':
            if (isValidMove(currentPiece, -1, 0)) {
                currentPiece.x--;
            }
            break;
        case 'ArrowRight':
            if (isValidMove(currentPiece, 1, 0)) {
                currentPiece.x++;
            }
            break;
        case 'ArrowDown':
            if (isValidMove(currentPiece, 0, 1)) {
                currentPiece.y++;
                score += 1;
                updateUI();
            }
            break;
        case 'ArrowUp':
        case 'Space':
            const rotated = rotatePiece(currentPiece);
            if (isValidMove(currentPiece, 0, 0, rotated)) {
                currentPiece.shape = rotated;
            }
            break;
        case 'KeyP':
            pauseGame();
            break;
    }
    
    e.preventDefault();
});

// Обработка Enter в поле ввода
document.getElementById('username-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        login();
    }
});

// Запуск при загрузке
window.addEventListener('load', () => {
    showScreen('login-screen');
    document.getElementById('username-input').focus();
});