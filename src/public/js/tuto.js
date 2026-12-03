const tutoGrid = document.querySelector("#tuto-grid");
const tutoPalette = document.querySelector("#tuto-palette");
const tutoStatus = document.querySelector("#tuto-status");
const tutoReset = document.querySelector("#tuto-reset");

if (tutoGrid && tutoPalette) {
    const demoColors = ["#e51400", "#ff8c00", "#f5d328", "#4caf50", "#1976d2", "#7138a8", "#222222", "#ffffff"];
    let currentColor = demoColors[0];
    let cellsPlaced = 0;

    // création des pixels de couleur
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

    // création de la grille 8x8
    for (let i = 0; i < 64; i++) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "tuto-cell";
        cell.setAttribute("aria-label", `Case test ${i + 1}`);

        cell.addEventListener("click", () => {
            cell.style.backgroundColor = currentColor;
            cellsPlaced++;
            if (tutoStatus) {
                tutoStatus.textContent = cellsPlaced >= 5
                    ? `Bravo ! Tu as posé ${cellsPlaced} pixels. Tu es prêt pour la vraie fresque !`
                    : `Pixel posé (${cellsPlaced}/5 pour valider l'entraînement).`;
            }
        });

        tutoGrid.append(cell);
    }

    tutoReset?.addEventListener("click", () => {
        tutoGrid.querySelectorAll(".tuto-cell").forEach((c) => {
            c.style.backgroundColor = "#ffffff";
        });
        cellsPlaced = 0;
        if (tutoStatus) tutoStatus.textContent = "Grille réinitialisée. Clique sur une case !";
    });
}