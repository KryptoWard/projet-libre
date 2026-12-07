const tutoGrid = document.querySelector("#tuto-grid");
const tutoPalette = document.querySelector("#tuto-palette");
const tutoStatus = document.querySelector("#tuto-status");
const tutoPlaceBtn = document.querySelector("#tuto-place");
const tutoReset = document.querySelector("#tuto-reset");

if (tutoGrid && tutoPalette) {
    const demoColors = ["#e51400", "#ff8c00", "#f5d328", "#4caf50", "#1976d2", "#7138a8", "#222222", "#ffffff"];
    let currentColor = demoColors[0];
    let selectedCell = null;
    let cellsPlaced = 0;

    // Préchargement du même son que sur la fresque principale
    const sonPoseTuto = new Audio("public/assets/pixel-pop.wav");
    sonPoseTuto.volume = 0.5;

    function jouerSonPoseTuto() {
        try {
            const savedPrefs = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
            if (savedPrefs.sound === false) return;
        } catch (_error) {}
        sonPoseTuto.currentTime = 0;
        sonPoseTuto.play().catch(() => {});
    }

    // Création de la palette
    demoColors.forEach((color, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "color-choice";
        btn.style.backgroundColor = color;
        if (idx === 0) btn.classList.add("is-selected");

        btn.addEventListener("click", () => {
            tutoPalette.querySelector(".is-selected")?.classList.remove("is-selected");
            btn.classList.add("is-selected");
            currentColor = color;
        });
        
        tutoPalette.append(btn);
    });

    function poserPixelSelectionne() {
        if (!selectedCell) return;

        selectedCell.style.backgroundColor = currentColor;
        selectedCell.classList.remove("is-selected");
        selectedCell.setAttribute("aria-pressed", "false");
        selectedCell = null;

        if (tutoPlaceBtn) tutoPlaceBtn.disabled = true;
        // joue le son au moment où le pixel est posé
        jouerSonPoseTuto();

        cellsPlaced++;
        if (tutoStatus) {
            tutoStatus.textContent = cellsPlaced >= 5
                ? `Bravo ! Tu as posé ${cellsPlaced} pixels. Tu es prêt pour la vraie fresque !`
                : `Pixel posé (${cellsPlaced}/5 pour valider l'entraînement).`;
        }
    }

    // Création de la grille 8x8
    for (let i = 0; i < 64; i++) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "tuto-cell";
        cell.setAttribute("aria-label", `Case test ${i + 1}`);
        cell.setAttribute("aria-pressed", "false");

        // sélectionne la case sans la colorier immédiatement
        cell.addEventListener("click", () => {
            if (selectedCell) {
                selectedCell.classList.remove("is-selected");
                selectedCell.setAttribute("aria-pressed", "false");
            }
            selectedCell = cell;
            selectedCell.classList.add("is-selected");
            selectedCell.setAttribute("aria-pressed", "true");

            if (tutoPlaceBtn) tutoPlaceBtn.disabled = false;
            if (tutoStatus) {
                const x = i % 8;
                const y = Math.floor(i / 8);
                tutoStatus.textContent = `Case (${x}, ${y}) sélectionnée. Clique sur « Poser le pixel » (ou double-clique).`;
            }
        });

        // double-clic
        cell.addEventListener("dblclick", () => {
            selectedCell = cell;
            poserPixelSelectionne();
        });

        tutoGrid.append(cell);
    }

    tutoPlaceBtn?.addEventListener("click", poserPixelSelectionne);

    tutoReset?.addEventListener("click", () => {
        tutoGrid.querySelectorAll(".tuto-cell").forEach((c) => {
            c.style.backgroundColor = "#ffffff";
            c.classList.remove("is-selected");
            c.setAttribute("aria-pressed", "false");
        });
        selectedCell = null;
        if (tutoPlaceBtn) tutoPlaceBtn.disabled = true;
        cellsPlaced = 0;
        if (tutoStatus) tutoStatus.textContent = "Grille réinitialisée. Sélectionne une case !";
    });
}