(() => {
    const screen = document.querySelector("#screen");
    const start = document.querySelector("#start");
    const menu = document.querySelector("#menu");
    const launchButton = document.querySelector("#launch-game");
    const ids = Object.keys(ARCADE_GAMES);
    const session = document.querySelector("#session");
    const canvas = document.querySelector("#playfield");
    const ctx = canvas.getContext("2d");
    const commands = document.querySelector("#commands");
    const pauseButton = document.querySelector("#pause");
    const message = document.querySelector("#game-message");
    const score = document.querySelector("#score");
    const directions = [...commands.querySelectorAll("[data-dir]")];
    const keyDirections = {
        ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
        w: "up", z: "up", s: "down", a: "left", q: "left", d: "right"
    };
    const held = new Map();
    let gameId = ids[0];
    let game;
    let paused = false;
    let previousTime;
    let frameId;

    function showSelection() {
        const definition = ARCADE_GAMES[gameId];
        document.querySelector("#game-index").textContent = (ids.indexOf(gameId) + 1) + " / " + ids.length;
        document.querySelector("#game-cover").src = definition.cover;
        document.querySelector("#gallery-title").textContent = definition.name;
        document.querySelector("#gallery-description").textContent = definition.description;
        launchButton.setAttribute("aria-label", "Jouer à " + definition.name);
    }

    function browse(step) {
        if (menu.hidden) return;
        gameId = ids[(ids.indexOf(gameId) + step + ids.length) % ids.length];
        showSelection();
    }

    function launchSelection() {
        if (!menu.hidden) launch(gameId);
    }
    document.querySelector("#previous-game").addEventListener("click", () => browse(-1));
    document.querySelector("#next-game").addEventListener("click", () => browse(1));
    launchButton.addEventListener("click", launchSelection);
    document.addEventListener("arcade-navigation", event => browse(event.detail < 0 ? -1 : 1));
    document.addEventListener("arcade-lancer", launchSelection);

    function release(source) {
        const direction = held.get(source);
        if (!direction) return;
        held.delete(source);
        if (![...held.values()].includes(direction)) game?.input(direction, false);
    }

    function press(source, direction) {
        if (!game || paused || game.status().ended || held.has(source)) return;
        held.set(source, direction);
        game.input(direction, true);
    }

    function stopLoop() {
        cancelAnimationFrame(frameId);
        previousTime = undefined;
        for (const source of held.keys()) release(source);
    }

    function render() {
        game.draw(ctx);
        const state = game.status();
        const label = paused ? "En pause" : state.message;
        if (score.textContent !== state.score) score.textContent = state.score;
        if (message.textContent !== label) message.textContent = label;
        if (pauseButton.disabled !== state.ended) pauseButton.disabled = state.ended;
        const pauseLabel = paused ? "Reprendre" : "Pause";
        if (pauseButton.textContent !== pauseLabel) pauseButton.textContent = pauseLabel;
        return state.ended;
    }

    function frame(time) {
        if (!game || paused) return;
        if (previousTime !== undefined) game.update(Math.min((time - previousTime) / 1000, .06));
        previousTime = time;
        if (render()) stopLoop();
        else frameId = requestAnimationFrame(frame);
    }

    function showMenu() {
        stopLoop();
        game = null;
        document.querySelector("#standby").hidden = true;
        session.hidden = true;
        commands.hidden = true;
        menu.hidden = false;
        start.disabled = true;
        showSelection();
        launchButton.focus({ preventScroll: true });
    }

    function launch(id) {
        stopLoop();
        const definition = ARCADE_GAMES[id];
        gameId = id;
        game = definition.create();
        paused = false;
        menu.hidden = true;
        session.hidden = false;
        commands.hidden = false;
        for (const button of directions) {
            button.hidden = !definition.directions.includes(button.dataset.dir);
        }
        document.querySelector("#game-name").textContent = definition.name;
        document.querySelector("#instructions").textContent = definition.controls;
        canvas.setAttribute("aria-label", "Terrain de " + definition.name);
        canvas.focus({ preventScroll: true });
        render();
        frameId = requestAnimationFrame(frame);
    }

    function setPaused(value) {
        if (!game || game.status().ended || paused === value) return;
        stopLoop();
        paused = value;
        render();
        if (!paused) {
            canvas.focus({ preventScroll: true });
            frameId = requestAnimationFrame(frame);
        }
    }

    start.addEventListener("click", () => {
        screen.classList.add("booting");
        showMenu();
    });
    pauseButton.addEventListener("click", () => setPaused(!paused));
    document.querySelector("#restart").addEventListener("click", () => launch(gameId));
    document.querySelector("#back-menu").addEventListener("click", showMenu);
    document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
    window.addEventListener("blur", () => setPaused(true));
    window.addEventListener("pagehide", () => setPaused(true));
    window.addEventListener("keydown", event => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        if (!menu.hidden && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
            event.preventDefault();
            if (!event.repeat) {
                const step = event.key === "ArrowLeft" ? -1 : 1;
                browse(step);
                document.dispatchEvent(new CustomEvent("arcade-incliner", { detail: step }));
            }
            return;
        }
        if (!game) return;
        if (event.key === "Escape" || event.key.toLowerCase() === "p") {
            event.preventDefault();
            if (!event.repeat) setPaused(!paused);
            return;
        }
        const direction = keyDirections[event.key] || keyDirections[event.key.toLowerCase()];
        if (!direction || paused || game.status().ended) return;
        event.preventDefault();
        if (!event.repeat) press(event.code || event.key, direction);
    });
    window.addEventListener("keyup", event => release(event.code || event.key));
    for (const button of directions) {
        button.addEventListener("pointerdown", event => {
            if (event.button !== 0) return;
            button.setPointerCapture(event.pointerId);
            press(event.pointerId, button.dataset.dir);
        });
        button.addEventListener("lostpointercapture", event => release(event.pointerId));
        button.addEventListener("keydown", event => {
            if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                press(event.code || event.key, button.dataset.dir);
            }
        });
    }

    // Seule une page affichée déclare la découverte, même si elle a été ouverte en arrière-plan.
    async function discoverWhenVisible() {
        if (document.visibilityState !== "visible") return;
        document.removeEventListener("visibilitychange", discoverWhenVisible);
        try {
            const response = await fetch("/api/progression/discoveries/arcade", {
                method: "POST", credentials: "same-origin"
            });
            if (!response.ok || !(await response.json()).firstDiscovery) return;
            document.querySelector("#discovery").textContent = "??? · Trophée mystérieux découvert";
        } catch {
            // La borne et ses effets fonctionnent aussi quand le serveur de progression est indisponible.
        }
    }
    document.addEventListener("visibilitychange", discoverWhenVisible);
    discoverWhenVisible();
})();
