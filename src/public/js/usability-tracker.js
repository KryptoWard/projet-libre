(() => {
    const CLE_ETAT = "fd_usability_active_task";
    const CLE_PARTICIPANT = "fd_usability_participant_code";
    const SOURCE_CONTROLEUR = "fnd-usability-controller";
    const TACHES_AUTORISEES = new Set(["T1", "T2", "T3"]);

    let etat = null;

    function lireEtat() {
        try {
            const valeur = sessionStorage.getItem(CLE_ETAT);
            return valeur ? JSON.parse(valeur) : null;
        } catch (_error) {
            return null;
        }
    }

    function sauvegarderEtat() {
        try {
            if (etat) sessionStorage.setItem(CLE_ETAT, JSON.stringify(etat));
            else sessionStorage.removeItem(CLE_ETAT);
        } catch (_error) {}
    }

    function envoyer(type, donnees = {}) {
        if (!window.opener || window.opener.closed) return;
        window.opener.postMessage({ source: "fnd-usability-tracker", type, ...donnees }, window.location.origin);
    }

    function nomPageCourante() {
        return window.location.pathname.split("/").pop() || "accueil.html";
    }

    function ajouterPageCourante() {
        if (!etat) return;
        const page = nomPageCourante();
        if (!etat.pagesVisited.includes(page)) etat.pagesVisited.push(page);
        sauvegarderEtat();
    }

    function envoyerProgression() {
        if (!etat) return;
        envoyer("progress", {
            taskId: etat.taskId,
            clicks: etat.clicks,
            pagesVisited: [...etat.pagesVisited],
        });
    }

    try {
        if (sessionStorage.getItem("fd_usability_test_enabled") !== "1") return;
        if (!sessionStorage.getItem(CLE_PARTICIPANT)) return;
        if (!window.opener || window.opener.closed) {
            sessionStorage.removeItem(CLE_ETAT);
            return;
        }
    } catch (_error) {
        return;
    }

    etat = lireEtat();
    ajouterPageCourante();
    envoyer("ready", { page: nomPageCourante(), activeTask: etat?.taskId || null });
    envoyerProgression();

    window.addEventListener("message", (event) => {
        if (event.origin !== window.location.origin || event.source !== window.opener) return;
        if (event.data?.source !== SOURCE_CONTROLEUR) return;

        if (event.data.type === "startTask") {
            const taskId = event.data.taskId;
            if (!TACHES_AUTORISEES.has(taskId) || etat) {
                envoyer("controlError", { message: "Termine la tâche en cours avant d’en démarrer une autre." });
                return;
            }

            let participantCode = "";
            try {
                participantCode = sessionStorage.getItem(CLE_PARTICIPANT) || "";
            } catch (_error) {}
            etat = {
                participantCode,
                taskId,
                startedAt: Date.now(),
                clicks: 0,
                pagesVisited: [],
            };
            ajouterPageCourante();
            envoyer("taskStarted", { taskId, page: nomPageCourante() });
            envoyerProgression();
            return;
        }

        if (event.data.type === "stopTask") {
            if (!etat) {
                envoyer("controlError", { message: "Aucune tâche n’est en cours." });
                return;
            }

            const resultat = {
                participantCode: etat.participantCode,
                taskId: etat.taskId,
                clicks: etat.clicks,
                durationSeconds: Math.max(0, Math.round((Date.now() - etat.startedAt) / 1000)),
                pagesVisited: [...etat.pagesVisited],
            };
            etat = null;
            sauvegarderEtat();
            envoyer("taskCompleted", resultat);
        }
    });

    // Compte seulement les clics souris et les appuis tactiles réels de la personne.
    document.addEventListener("click", (event) => {
        if (!etat || !event.isTrusted || event.detail < 1) return;
        const cible = event.target instanceof Element ? event.target : event.target?.parentElement;
        if (cible?.closest("[data-usability-exclude='true']")) return;

        etat.clicks += 1;
        ajouterPageCourante();
        envoyerProgression();
    }, true);
})();
