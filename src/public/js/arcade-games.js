// Jeux autonomes de la borne. Le contrôleur de page gère le temps, les entrées et le menu.
const ARCADE_GAMES = (() => {
    const width = 288;
    const height = 160;
    const cream = "#fff3d6";
    const coral = "#ff6b4a";
    const mint = "#8ce5cf";

    function rect(ctx, color, x, y, w, h) {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), w, h);
    }

    function clear(ctx) {
        ctx.imageSmoothingEnabled = false;
        rect(ctx, "#0d1c28", 0, 0, width, height);
    }

    function createSnake() {
        const cell = 16;
        const columns = width / cell;
        const rows = height / cell;
        const vectors = {
            up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0]
        };
        const body = [[5, 5], [4, 5], [3, 5], [2, 5]];
        const turns = [];
        let direction = "right";
        let food = [10, 5];
        let score = 0;
        let message = "";
        let untilMove = 0.5;

        function input(next, pressed) {
            if (!pressed || message || !Object.hasOwn(vectors, next) || turns.length >= 2) return;
            const last = turns.length ? turns[turns.length - 1] : direction;
            // Un seul changement d’axe par pas, même si deux touches arrivent dans la même image.
            if (Boolean(vectors[next][0]) !== Boolean(vectors[last][0])) turns.push(next);
        }

        function nextFood() {
            const free = [];
            const occupied = new Set(body.map(([x, y]) => x + y * columns));
            for (let y = 0; y < rows; y++) {
                for (let x = 0; x < columns; x++) {
                    if (!occupied.has(x + y * columns)) free.push([x, y]);
                }
            }
            return free[Math.floor(Math.random() * free.length)];
        }

        function advance() {
            if (turns.length) direction = turns.shift();
            const [dx, dy] = vectors[direction];
            const x = body[0][0] + dx;
            const y = body[0][1] + dy;
            const grows = x === food[0] && y === food[1];
            // La queue libère sa case pendant le déplacement, sauf si le serpent mange.
            const hitsBody = body.some(([bx, by], i) =>
                bx === x && by === y && (grows || i < body.length - 1));
            if (x < 0 || y < 0 || x >= columns || y >= rows || hitsBody) {
                message = "Partie terminée";
                return;
            }
            body.unshift([x, y]);
            if (!grows) {
                body.pop();
                return;
            }
            score += 10;
            food = nextFood();
            if (!food) message = "Grille complète !";
        }

        function update(dt) {
            untilMove -= dt;
            while (untilMove <= 0 && !message) {
                advance();
                untilMove += Math.max(0.09, 0.2 - score * 0.0004);
            }
        }

        function draw(ctx) {
            clear(ctx);
            for (let y = 0; y < rows; y++) {
                for (let x = 0; x < columns; x++) {
                    if ((x + y) % 2 === 0) rect(ctx, "#132430", x * cell, y * cell, cell, cell);
                    rect(ctx, "#263b44", x * cell, y * cell, 1, 1);
                }
            }
            if (food) {
                const [x, y] = food.map(value => value * cell);
                rect(ctx, "#477f6c", x + 8, y + 1, 5, 2);
                rect(ctx, mint, x + 9, y, 3, 2);
                rect(ctx, "#c74b36", x + 4, y + 4, 8, 10);
                rect(ctx, coral, x + 2, y + 5, 12, 6);
                rect(ctx, coral, x + 4, y + 10, 8, 3);
                rect(ctx, cream, x + 4, y + 5, 3, 2);
            }
            for (let i = body.length - 1; i >= 0; i--) {
                const x = body[i][0] * cell;
                const y = body[i][1] * cell;
                if (i > 0) {
                    const [nx, ny] = body[i - 1];
                    rect(ctx, "#4ca791", (x + nx * cell) / 2 + 4, (y + ny * cell) / 2 + 4, 8, 8);
                }
                rect(ctx, "#327462", x + 2, y + 2, 12, 13);
                rect(ctx, i === 0 ? mint : "#64bfa0", x + 1, y + 3, 14, 9);
                rect(ctx, i === 0 ? mint : "#64bfa0", x + 3, y + 1, 10, 12);
                if (i > 0) {
                    rect(ctx, "#9bd3a8", x + 4, y + 3, 4, 2);
                } else {
                    const [dx, dy] = vectors[direction];
                    for (const side of [-1, 1]) {
                        rect(ctx, "#0d2632", x + 7 + dx * 4 + dy * side * 4,
                            y + 7 + dy * 4 + dx * side * 4, 2, 2);
                    }
                }
            }
        }

        return { input, update, draw, status: () => ({ score: String(score), ended: Boolean(message), message }) };
    }

    function createPong() {
        const paddleHeight = 29;
        const padWidth = 5;
        const leftX = 12;
        const rightX = width - leftX - padWidth;
        const radius = 3;
        const minY = paddleHeight / 2;
        const maxY = height - minY;
        const keys = { up: false, down: false };
        let player = height / 2;
        let cpu = height / 2;
        let playerScore = 0;
        let cpuScore = 0;
        let ended = false;
        let x, y, vx, vy, serveTime;

        function serve(toward) {
            x = width / 2;
            y = height / 2;
            vx = toward * 99;
            vy = (25 + Math.random() * 30) * (Math.random() < 0.5 ? -1 : 1);
            serveTime = 0.9;
        }
        serve(-1);

        function input(direction, pressed) {
            if (Object.hasOwn(keys, direction)) keys[direction] = pressed;
        }

        function step(dt) {
            const control = Number(keys.down) - Number(keys.up);
            player = Math.max(minY, Math.min(maxY, player + control * 139 * dt));
            const cpuTarget = vx > 0 ? y : height / 2;
            const maxTravel = (63 + Math.min(15, playerScore * 4)) * dt;
            cpu = Math.max(minY, Math.min(maxY, cpu + Math.max(-maxTravel, Math.min(maxTravel, cpuTarget - cpu))));
            if (serveTime > 0) {
                serveTime -= dt;
                return;
            }

            const oldX = x;
            x += vx * dt;
            y += vy * dt;
            if (y < radius || y > height - radius) {
                y = y < radius ? 2 * radius - y : 2 * (height - radius) - y;
                vy = -vy;
            }
            const towardPlayer = vx < 0;
            const face = towardPlayer ? leftX + padWidth + radius : rightX - radius;
            const crossed = towardPlayer ? oldX >= face && x <= face : oldX <= face && x >= face;
            const offset = y - (towardPlayer ? player : cpu);
            if (crossed && Math.abs(offset) <= minY + radius) {
                const speed = Math.min(215, Math.hypot(vx, vy) + 10);
                const angle = Math.max(-1, Math.min(1, offset / minY)) * 1.03;
                vx = Math.cos(angle) * speed * (towardPlayer ? 1 : -1);
                vy = Math.sin(angle) * speed;
                x = face;
            }
            if (x < -radius || x > width + radius) {
                const playerWonPoint = x > width;
                if (playerWonPoint) playerScore++;
                else cpuScore++;
                ended = playerScore === 5 || cpuScore === 5;
                serve(playerWonPoint ? 1 : -1);
            }
        }

        function update(dt) {
            // Un petit pas de physique évite qu’une balle rapide traverse une raquette.
            while (dt > 0 && !ended) {
                const substep = Math.min(dt, 1 / 120);
                step(substep);
                dt -= substep;
            }
        }

        function paddle(ctx, px, py, color) {
            const top = Math.round(py - minY);
            rect(ctx, color, px, top + 1, padWidth, paddleHeight - 2);
            rect(ctx, color, px + 1, top, padWidth - 2, paddleHeight);
            rect(ctx, cream, px + 1, top + 2, 1, 7);
            rect(ctx, "#273a4b", px + 1, top + paddleHeight - 4, padWidth - 2, 1);
        }

        function draw(ctx) {
            clear(ctx);
            rect(ctx, "#2c414b", 0, 0, width, 1);
            rect(ctx, "#2c414b", 0, height - 1, width, 1);
            for (let mark = 2; mark < height; mark += 10) rect(ctx, "#35535f", width / 2 - 1, mark, 2, 4);
            for (let tick = 16; tick < width; tick += 16) {
                rect(ctx, "#35535f", tick, 1, 1, 2);
                rect(ctx, "#35535f", tick, height - 3, 1, 2);
            }
            paddle(ctx, leftX, player, mint);
            paddle(ctx, rightX, cpu, coral);
            if (serveTime <= 0) {
                rect(ctx, "#726447", x - vx * 0.032 - 1, y - vy * 0.032 - 1, 3, 3);
            }
            rect(ctx, "#eab85c", x - radius, y - radius + 1, 6, 5);
            rect(ctx, cream, x - 2, y - radius, 4, 5);
        }

        function status() {
            let message = "";
            if (ended) message = playerScore === 5 ? "Victoire !" : "L’IA remporte la partie";
            else if (serveTime > 0) message = "Service…";
            return { score: playerScore + " – " + cpuScore, ended, message };
        }
        return { input, update, draw, status };
    }

    function horizontalControl(initialX, halfWidth, speed) {
        const held = { left: false, right: false };
        let x = initialX;
        return {
            get x() { return x; },
            input(direction, pressed) {
                if (Object.hasOwn(held, direction)) held[direction] = pressed;
            },
            move(dt) {
                const axis = Number(held.right) - Number(held.left);
                x = Math.min(width - halfWidth, Math.max(halfWidth, x + axis * speed * dt));
            }
        };
    }

    function createBricks() {
        const paddleHalf = 21;
        const paddleY = height - 13;
        const paddle = horizontalControl(width / 2, paddleHalf, 189);
        const bricks = [];
        const rowColors = ["#f58268", "#efa957", "#edd17d", "#75c9af"];
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 8; col++) {
                bricks.push({ x: 9 + col * 34, y: 19 + row * 10, color: rowColors[row] });
            }
        }
        const radius = 2;
        let x = paddle.x, y = paddleY - radius, vx = 48, vy = -96;
        let lives = 3, score = 0, delay = 0.9, result = "";

        function step(dt) {
            paddle.move(dt);
            if (delay > 0) {
                delay -= dt;
                x = paddle.x;
                y = paddleY - radius;
                return;
            }
            const oldX = x, oldY = y;
            x += vx * dt;
            y += vy * dt;
            if (x < radius || x > width - radius) {
                x = Math.max(radius, Math.min(width - radius, x));
                vx = -vx;
            }
            if (y < radius) {
                y = radius;
                vy = Math.abs(vy);
            }
            if (vy > 0 && oldY <= paddleY - radius && y >= paddleY - radius &&
                Math.abs(x - paddle.x) <= paddleHalf + radius) {
                const edge = Math.max(-1, Math.min(1, (x - paddle.x) / paddleHalf));
                const angle = Math.abs(edge) < .12 ? Math.sign(vx) * .12 : edge * 1.06;
                const speed = Math.min(170, 108 + score / 5);
                vx = Math.sin(angle) * speed;
                vy = -Math.cos(angle) * speed;
                y = paddleY - radius;
            }
            const hit = bricks.findIndex(brick => x + radius > brick.x && x - radius < brick.x + 31 &&
                y + radius > brick.y && y - radius < brick.y + 8);
            if (hit >= 0) {
                const brick = bricks[hit];
                if (oldX + radius <= brick.x || oldX - radius >= brick.x + 31) {
                    vx = -vx;
                    x = oldX;
                } else {
                    vy = -vy;
                    y = oldY;
                }
                bricks.splice(hit, 1);
                score += 10;
                if (!bricks.length) result = "Mur détruit !";
            } else if (y > height + radius) {
                lives--;
                if (lives === 0) result = "Partie terminée";
                else {
                    delay = 0.9;
                    vx = lives % 2 ? 48 : -48;
                    vy = -96;
                }
            }
        }

        function update(dt) {
            while (dt > 0 && !result) {
                const elapsed = Math.min(dt, 1 / 120);
                step(elapsed);
                dt -= elapsed;
            }
        }

        function draw(ctx) {
            clear(ctx);
            for (let col = 0; col < width; col += 16) {
                for (let row = 8; row < height; row += 16) rect(ctx, "#253744", col + 7, row, 1, 1);
            }
            for (const brick of bricks) {
                rect(ctx, "#35434a", brick.x + 1, brick.y + 1, 31, 8);
                rect(ctx, brick.color, brick.x, brick.y, 31, 7);
                rect(ctx, cream, brick.x + 1, brick.y + 1, 8, 1);
                rect(ctx, "#664749", brick.x + 26, brick.y + 5, 4, 1);
            }
            for (let i = 0; i < 3; i++) {
                rect(ctx, i < lives ? "#eaa16b" : "#344451", 9 + i * 8, 6, 5, 4);
            }
            rect(ctx, "#cb755c", paddle.x - paddleHalf, paddleY + 1, 42, 4);
            rect(ctx, cream, paddle.x - paddleHalf + 2, paddleY, 38, 2);
            rect(ctx, coral, paddle.x - paddleHalf + 1, paddleY + 2, 6, 3);
            rect(ctx, coral, paddle.x + paddleHalf - 7, paddleY + 2, 6, 3);
            rect(ctx, "#c0b488", x - 2, y - 1, 5, 4);
            rect(ctx, cream, x - 1, y - 2, 3, 4);
        }
        function status() {
            return { score: String(score), ended: Boolean(result), message: result || (delay > 0 ? "Service…" : "") };
        }
        return { input: paddle.input, update, draw, status };
    }

    function createRain() {
        const ship = horizontalControl(width / 2, 9, 170);
        const shipY = height - 17;
        const drops = [];
        let score = 0, lives = 3, elapsed = 0, cooldown = .15, count = 0, shield = 0;
        let result = "";

        function update(dt) {
            if (result) return;
            ship.move(dt);
            elapsed += dt;
            cooldown -= dt;
            shield = Math.max(0, shield - dt);
            if (cooldown <= 0) {
                const gold = count++ % 3 === 0;
                drops.push({ x: 8 + Math.random() * (width - 16), y: -4, gold,
                    speed: 50 + Math.min(37, elapsed) + Math.random() * 18 });
                cooldown += Math.max(.24, .52 - elapsed * .005);
            }
            for (let i = drops.length - 1; i >= 0; i--) {
                const drop = drops[i];
                const oldY = drop.y;
                drop.y += drop.speed * dt;
                if (drop.y >= shipY - 6 && oldY <= shipY + 6 && Math.abs(drop.x - ship.x) <= 10) {
                    if (drop.gold) score += 10;
                    else if (shield === 0) {
                        lives--;
                        shield = .85;
                    }
                    drops.splice(i, 1);
                } else if (drop.y > height + 8) drops.splice(i, 1);
            }
            if (lives === 0) result = "Vaisseau perdu";
            else if (score >= 100) result = "Cargaison complète !";
        }

        function draw(ctx) {
            clear(ctx);
            for (let i = 0; i < 31; i++) {
                rect(ctx, i % 5 === 0 ? "#6890a5" : "#344455", (i * 83 + 21) % width,
                    (i * 43 + elapsed * (i % 4 + 1) * 3) % height, 1, i % 5 === 0 ? 2 : 1);
            }
            for (const drop of drops) {
                const {x, y} = drop;
                if (drop.gold) {
                    rect(ctx, "#c98e47", x - 1, y - 4, 3, 9);
                    rect(ctx, "#f9c966", x - 3, y - 2, 7, 5);
                    rect(ctx, cream, x - 1, y - 2, 2, 3);
                } else {
                    rect(ctx, "#753f50", x - 2, y - 7, 2, 5);
                    rect(ctx, "#ac4c50", x + 1, y - 5, 2, 5);
                    rect(ctx, coral, x - 3, y - 2, 6, 5);
                    rect(ctx, "#ffb892", x - 2, y, 2, 2);
                }
            }
            for (let i = 0; i < 3; i++) rect(ctx, i < lives ? mint : "#354252", 8 + i * 7, 6, 4, 3);
            const x = ship.x, y = shipY;
            rect(ctx, "#ea8056", x - 2, y + 5, 5, 4);
            rect(ctx, "#f4c667", x, y + 7, 2, 3);
            rect(ctx, "#467689", x - 8, y + 2, 17, 4);
            rect(ctx, mint, x - 6, y, 13, 4);
            rect(ctx, cream, x - 2, y - 5, 5, 10);
            rect(ctx, "#7cbcc7", x - 1, y - 2, 3, 5);
            if (shield > 0) {
                rect(ctx, mint, x - 12, y - 5, 2, 11);
                rect(ctx, mint, x + 11, y - 5, 2, 11);
                rect(ctx, mint, x - 6, y - 9, 13, 1);
            }
        }
        return { input: ship.input, update, draw,
            status: () => ({ score: String(score), ended: Boolean(result), message: result }) };
    }

    return {
        snake: {
            name: "Snake", description: "Faufile-toi jusqu’aux pommes.",
            cover: "/public/assets/arcade/snake.svg", directions: ["left", "up", "down", "right"],
            controls: "Flèches ou WASD · Mange les pommes.", create: createSnake
        },
        pong: {
            name: "Pong", description: "Défie la raquette adverse.",
            cover: "/public/assets/arcade/pong.svg", directions: ["up", "down"],
            controls: "↑ ↓ ou W/S · À gauche, marque 5 points.", create: createPong
        },
        bricks: {
            name: "Casse-briques", description: "Fais voler le mur en éclats.",
            cover: "/public/assets/arcade/bricks.svg", directions: ["left", "right"],
            controls: "← → ou A/D · Brise le mur en 3 balles.", create: createBricks
        },
        rain: {
            name: "Pluie de pixels", description: "Rapporte les dix éclats d’or.",
            cover: "/public/assets/arcade/rain.svg", directions: ["left", "right"],
            controls: "← → ou A/D · Attrape 10 dorés, évite les corail.", create: createRain
        }
    };
})();
