(() => {
    const accountSection = document.querySelector("#account-section");
    const taskSection = document.querySelector("#task-section");
    const resultsSection = document.querySelector("#results-section");
    const toolStatus = document.querySelector("#tool-status");
    const accountForm = document.querySelector("#account-form");
    const participantCodeInput = document.querySelector("#participant-code");
    const createAccountButton = document.querySelector("#create-account-button");
    const accountMessage = document.querySelector("#account-message");
    const stopTaskButton = document.querySelector("#stop-task-button");
    const taskStatus = document.querySelector("#task-status");
    const resultsBody = document.querySelector("#results-body");
    const exportButton = document.querySelector("#export-results");
    const clearButton = document.querySelector("#clear-results");
    const cleReleves = "fd_usability_results_v1";

    let fenetreParticipante = null;
    let comptePret = false;
    let tacheActive = null;
    let releves = lireReleves();

    function lireReleves() {
        try {
            const valeur = localStorage.getItem(cleReleves);
            const parsed = valeur ? JSON.parse(valeur) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (_error) {
            return [];
        }
    }

    function enregistrerReleves() {
        try {
            localStorage.setItem(cleReleves, JSON.stringify(releves));
        } catch (_error) {
            taskStatus.textContent = "Le navigateur n’a pas pu conserver les relevés. Exporte-les avant de fermer cette page.";
        }
        afficherReleves();
    }

    function ajouterCellule(ligne, texte) {
        const cellule = document.createElement("td");
        cellule.textContent = texte;
        ligne.append(cellule);
    }

    function afficherReleves() {
        if (!resultsBody) return;
        resultsBody.replaceChildren();
        releves.forEach((resultat) => {
            const ligne = document.createElement("tr");
            ajouterCellule(ligne, resultat.participantCode);
            ajouterCellule(ligne, resultat.taskId);
            ajouterCellule(ligne, String(resultat.clicks));
            ajouterCellule(ligne, String(resultat.durationSeconds));
            ajouterCellule(ligne, resultat.pagesVisited.join(" → "));
            resultsBody.append(ligne);
        });
        resultsSection.hidden = releves.length === 0;
    }

    function mettreAJourBoutonsTaches(disponibles) {
        document.querySelectorAll("[data-start-task]").forEach((bouton) => {
            bouton.disabled = !disponibles || Boolean(tacheActive);
        });
        stopTaskButton.disabled = !tacheActive || !fenetreParticipante || fenetreParticipante.closed;
    }

    function envoyerCommande(type, taskId = "") {
        if (!fenetreParticipante || fenetreParticipante.closed) {
            taskStatus.textContent = "La fenêtre participante n’est pas ouverte. Crée un nouveau compte de test.";
            comptePret = false;
            mettreAJourBoutonsTaches(false);
            return;
        }
        fenetreParticipante.postMessage({ source: "fnd-usability-controller", type, taskId }, window.location.origin);
    }

    function telechargerCsv() {
        const colonnes = ["code_participant", "tache", "clics_appuis", "duree_secondes", "pages_distinctes"];
        const lignes = [colonnes, ...releves.map((item) => [
            item.participantCode,
            item.taskId,
            item.clicks,
            item.durationSeconds,
            item.pagesVisited.join(" > "),
        ])];
        const csv = lignes.map((ligne) => ligne.map((valeur) => {
            const texte = String(valeur ?? "");
            return `"${texte.replaceAll('"', '""')}"`;
        }).join(";")).join("\r\n");
        const lien = document.createElement("a");
        lien.href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
        lien.download = "essais-utilisabilite.csv";
        lien.click();
        URL.revokeObjectURL(lien.href);
    }

    document.querySelectorAll("[data-start-task]").forEach((bouton) => {
        bouton.addEventListener("click", () => {
            const taskId = bouton.dataset.startTask;
            if (!comptePret || tacheActive) return;
            envoyerCommande("startTask", taskId);
        });
    });

    stopTaskButton.addEventListener("click", () => {
        if (tacheActive) envoyerCommande("stopTask");
    });

    accountForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        accountMessage.textContent = "Création du compte de test…";
        createAccountButton.disabled = true;

        // Fermer l'ancienne fenêtre avant de réutiliser son nom, puis ouvrir pendant
        // le clic utilisateur pour éviter le blocage des fenêtres contextuelles.
        if (fenetreParticipante && !fenetreParticipante.closed) fenetreParticipante.close();
        const prochaineFenetre = window.open("about:blank", "fndUsabilityParticipant", "popup,width=1280,height=900");
        if (!prochaineFenetre) {
            accountMessage.textContent = "Le navigateur a bloqué la fenêtre. Autorise les fenêtres contextuelles pour localhost, puis réessaie.";
            createAccountButton.disabled = false;
            return;
        }
        fenetreParticipante = prochaineFenetre;
        comptePret = false;
        tacheActive = null;
        mettreAJourBoutonsTaches(false);

        try {
            const response = await fetch("/api/auth/usability-test-account", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ participantCode: participantCodeInput.value.trim() }),
                cache: "no-store",
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || "Le compte de test n’a pas pu être créé.");

            const code = result.participantCode;
            accountMessage.textContent = `Compte ${result.user.username} prêt pour ${code}. Le site s’ouvre dans la fenêtre participante.`;
            const destination = `/accueil.html?usabilityTest=1&participantId=${encodeURIComponent(code)}`;
            fenetreParticipante.location.replace(destination);
            taskStatus.textContent = "Attente de l’ouverture du site participant…";
            taskSection.hidden = false;
        } catch (error) {
            if (fenetreParticipante && !fenetreParticipante.closed) fenetreParticipante.close();
            fenetreParticipante = null;
            accountMessage.textContent = error.message;
        } finally {
            createAccountButton.disabled = false;
        }
    });

    window.addEventListener("message", (event) => {
        if (event.origin !== window.location.origin || event.source !== fenetreParticipante) return;
        const message = event.data;
        if (message?.source !== "fnd-usability-tracker") return;

        if (message.type === "ready") {
            comptePret = true;
            tacheActive = message.activeTask || null;
            taskStatus.textContent = message.activeTask
                ? `${message.activeTask} est en cours · ${message.page}`
                : `Fenêtre prête · ${message.page}`;
            mettreAJourBoutonsTaches(true);
            return;
        }

        if (message.type === "taskStarted") {
            tacheActive = message.taskId;
            taskStatus.textContent = `${message.taskId} en cours · clics : 0`;
            mettreAJourBoutonsTaches(true);
            return;
        }

        if (message.type === "progress") {
            if (tacheActive === message.taskId) {
                taskStatus.textContent = `${message.taskId} en cours · clics : ${message.clicks} · pages : ${message.pagesVisited.length}`;
            }
            return;
        }

        if (message.type === "taskCompleted") {
            releves.push({
                participantCode: message.participantCode,
                taskId: message.taskId,
                clicks: Number(message.clicks) || 0,
                durationSeconds: Number(message.durationSeconds) || 0,
                pagesVisited: Array.isArray(message.pagesVisited) ? message.pagesVisited : [],
            });
            tacheActive = null;
            enregistrerReleves();
            taskStatus.textContent = `${message.taskId} terminé · ${message.clicks} clics/appuis · ${message.durationSeconds} s`;
            mettreAJourBoutonsTaches(comptePret);
            return;
        }

        if (message.type === "controlError") taskStatus.textContent = message.message;
    });

    exportButton.addEventListener("click", telechargerCsv);
    clearButton.addEventListener("click", () => {
        if (!releves.length || !window.confirm("Effacer les relevés locaux de cette page ?")) return;
        releves = [];
        enregistrerReleves();
        taskStatus.textContent = "Les relevés locaux ont été effacés.";
    });

    fetch("/api/config", { cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .then((config) => {
            if (!config?.usabilityTestToolsEnabled) {
                toolStatus.textContent = "Mode de test désactivé. Active ENABLE_USABILITY_TEST_TOOLS=true dans un environnement local de développement.";
                return;
            }
            toolStatus.textContent = "Mode de test local activé. Prépare les données du clan avant la tâche T3.";
            accountSection.hidden = false;
            afficherReleves();
        })
        .catch(() => {
            toolStatus.textContent = "Le serveur ne répond pas. Démarre Fight & Draw en local puis recharge cette page.";
        });
})();
