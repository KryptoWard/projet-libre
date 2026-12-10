(() => {
	const accountSection = document.querySelector("#account-section");
	const sessionSection = document.querySelector("#session-section");
	const taskSection = document.querySelector("#task-section");
	const resultsSection = document.querySelector("#results-section");
	const toolStatus = document.querySelector("#tool-status");
	const accountForm = document.querySelector("#account-form");
	const organizerKeyInput = document.querySelector("#organizer-key");
	const createAccountButton = document.querySelector("#create-account-button");
	const resetPasswordsButton = document.querySelector("#reset-test-passwords");
	const accountMessage = document.querySelector("#account-message");
	const credentialsSection = document.querySelector("#credentials-section");
	const credentialsBody = document.querySelector("#credentials-body");
	const participantCodeInput = document.querySelector("#participant-code");
	const openParticipantButton = document.querySelector("#open-participant");
	const stopTaskButton = document.querySelector("#stop-task-button");
	const taskStatus = document.querySelector("#task-status");
	const resultsBody = document.querySelector("#results-body");
	const exportButton = document.querySelector("#export-results");
	const clearButton = document.querySelector("#clear-results");
	const cleReleves = "fd_usability_results_v1";
	const cleComptesPrepares = "fd_usability_accounts_prepared_v1";

	let fenetreParticipante = null;
	let fenetrePrete = false;
	let tacheActive = null;
	let identifiantsEnMemoire = [];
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
			taskStatus.textContent = "La fenêtre participante n’est pas ouverte. Ouvre l’écran de connexion à nouveau.";
			fenetrePrete = false;
			mettreAJourBoutonsTaches(false);
			return;
		}
		fenetreParticipante.postMessage({ source: "fnd-usability-controller", type, taskId }, window.location.origin);
	}

	function telechargerCsv(nomFichier, colonnes, lignes) {
		const csv = [colonnes, ...lignes].map((ligne) => ligne.map((valeur) => {
			const texte = String(valeur ?? "");
			return `"${texte.replaceAll('"', '""')}"`;
		}).join(";")).join("\r\n");
		const lien = document.createElement("a");
		const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
		lien.href = url;
		lien.download = nomFichier;
		lien.click();
		URL.revokeObjectURL(url);
	}

	function telechargerReleves() {
		const colonnes = ["code_participant", "tache", "clics_appuis", "duree_secondes", "pages_distinctes"];
		const lignes = releves.map((item) => [
			item.participantCode,
			item.taskId,
			item.clicks,
			item.durationSeconds,
			item.pagesVisited.join(" > "),
		]);
		telechargerCsv("essais-utilisabilite.csv", colonnes, lignes);
	}

	function telechargerIdentifiants() {
		if (!identifiantsEnMemoire.length) return;
		const lignes = identifiantsEnMemoire.map((compte) => [compte.code, compte.email, compte.password]);
		telechargerCsv("identifiants-comptes-tests.csv", ["code", "adresse_fictive", "mot_de_passe"], lignes);
	}

	function afficherIdentifiants(comptes) {
		identifiantsEnMemoire = Array.isArray(comptes) ? comptes : [];
		credentialsBody.replaceChildren();
		identifiantsEnMemoire.forEach((compte) => {
			const ligne = document.createElement("tr");
			ajouterCellule(ligne, compte.code);
			ajouterCellule(ligne, compte.email);
			ajouterCellule(ligne, compte.password);
			credentialsBody.append(ligne);
		});
		credentialsSection.hidden = identifiantsEnMemoire.length === 0;
	}

	function activerLaSeance(message = "Mode organisateur activé.") {
		accountSection.hidden = false;
		resetPasswordsButton.hidden = false;
		sessionSection.hidden = false;
		taskSection.hidden = false;
		toolStatus.textContent = message;
		taskStatus.textContent = "Ouvre la fenêtre participante; démarre T1 avant de lire la consigne de connexion.";
		mettreAJourBoutonsTaches(false);
		afficherReleves();
	}

	async function lireConfiguration() {
		const response = await fetch("/api/config", { cache: "no-store" });
		return response.ok ? response.json() : null;
	}

	accountForm.addEventListener("submit", async (event) => {
		event.preventDefault();
		accountMessage.textContent = "Préparation des six comptes de test…";
		createAccountButton.disabled = true;
		let comptesPrepares = false;
		try {
			const headers = { "Content-Type": "application/json" };
			if (organizerKeyInput.value) headers["X-Usability-Test-Key"] = organizerKeyInput.value;
			const response = await fetch("/api/auth/usability-test-accounts", {
				method: "POST",
				headers,
				body: JSON.stringify({}),
				cache: "no-store",
			});
			organizerKeyInput.value = "";
			const result = await response.json().catch(() => ({}));
			if (!response.ok) {
				if (response.status === 409) {
					const config = await lireConfiguration();
					if (config?.usabilityTestToolsEnabled) {
						comptesPrepares = true;
						try { sessionStorage.setItem(cleComptesPrepares, "1"); } catch (_error) {}
						accountMessage.textContent = result.message || "Les comptes existent déjà; utilise la copie d’identifiants de l’équipe.";
						activerLaSeance("Mode organisateur réactivé; aucun nouveau compte n’a été créé.");
						return;
					}
				}
				throw new Error(result.message || "Les comptes n’ont pas pu être préparés.");
			}

			try { sessionStorage.setItem(cleComptesPrepares, "1"); } catch (_error) {}
			comptesPrepares = true;
			afficherIdentifiants(result.credentials);
			accountMessage.textContent = result.message || "Les six comptes sont prêts.";
			const config = await lireConfiguration();
			if (config?.usabilityTestToolsEnabled) activerLaSeance("Les comptes sont prêts; le mode de suivi est actif.");
			else accountMessage.textContent += " Recharge la page si le suivi ne s’active pas.";
		} catch (error) {
			accountMessage.textContent = error.message;
		} finally {
			createAccountButton.disabled = comptesPrepares;
		}
	});

	resetPasswordsButton.addEventListener("click", async () => {
		const cleOrganisateur = organizerKeyInput.value;
		if (!cleOrganisateur) {
			accountMessage.textContent = "Saisis la clé organisateur avant de renouveler les mots de passe.";
			organizerKeyInput.focus();
			return;
		}
		if (!window.confirm("Renouveler les mots de passe des six comptes ? Les anciens cesseront de fonctionner. Les comptes et leur progression seront conservés.")) return;

		resetPasswordsButton.disabled = true;
		accountMessage.textContent = "Renouvellement des six mots de passe…";
		try {
			const response = await fetch("/api/auth/usability-test-accounts/reset-passwords", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-Usability-Test-Key": cleOrganisateur,
				},
				body: JSON.stringify({}),
				cache: "no-store",
			});
			organizerKeyInput.value = "";
			const result = await response.json().catch(() => ({}));
			if (!response.ok) throw new Error(result.message || "Les mots de passe n’ont pas pu être renouvelés.");
			afficherIdentifiants(result.credentials);
			accountMessage.textContent = result.message || "Les six mots de passe ont été renouvelés.";
		} catch (error) {
			accountMessage.textContent = error.message;
		} finally {
			resetPasswordsButton.disabled = false;
		}
	});

	openParticipantButton.addEventListener("click", () => {
		const code = participantCodeInput.value;
		const destination = `connection.html?usabilityTest=1&participantId=${encodeURIComponent(code)}`;
		if (fenetreParticipante && !fenetreParticipante.closed) fenetreParticipante.close();
		fenetreParticipante = window.open(destination, "fndUsabilityParticipant", "popup,width=1280,height=900");
		fenetrePrete = false;
		tacheActive = null;
		if (!fenetreParticipante) {
			taskStatus.textContent = "Le navigateur a bloqué la fenêtre. Autorise les fenêtres contextuelles pour ce site, puis réessaie.";
			mettreAJourBoutonsTaches(false);
			return;
		}
		taskStatus.textContent = `Attente du suivi sur l’écran de connexion ${code}…`;
		mettreAJourBoutonsTaches(false);
	});

	document.querySelectorAll("[data-start-task]").forEach((bouton) => {
		bouton.addEventListener("click", () => {
			const taskId = bouton.dataset.startTask;
			if (!fenetrePrete || tacheActive) return;
			envoyerCommande("startTask", taskId);
		});
	});

	stopTaskButton.addEventListener("click", () => {
		if (tacheActive) envoyerCommande("stopTask");
	});

	window.addEventListener("message", (event) => {
		if (event.origin !== window.location.origin || event.source !== fenetreParticipante) return;
		const message = event.data;
		if (message?.source !== "fnd-usability-tracker") return;

		if (message.type === "ready") {
			fenetrePrete = true;
			tacheActive = message.activeTask || null;
			taskStatus.textContent = message.activeTask
				? `${message.activeTask} est en cours · ${message.page}`
				: `Fenêtre participante prête · ${message.page}`;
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
			mettreAJourBoutonsTaches(fenetrePrete);
			return;
		}

		if (message.type === "controlError") taskStatus.textContent = message.message;
	});

	document.querySelector("#download-credentials").addEventListener("click", telechargerIdentifiants);
	exportButton.addEventListener("click", telechargerReleves);
	clearButton.addEventListener("click", () => {
		if (!releves.length || !window.confirm("Effacer les relevés locaux de cette page ?")) return;
		releves = [];
		enregistrerReleves();
		taskStatus.textContent = "Les relevés locaux ont été effacés. Les pixels et messages sur le site ne sont pas effacés.";
	});

	lireConfiguration()
		.then((config) => {
			if (!config?.usabilityTestSetupEnabled) {
				toolStatus.textContent = "Le mode de test n’est pas configuré pour ce serveur. Vérifie les réglages du VPS ou ouvre cet outil depuis l’adresse autorisée.";
				return;
			}

			accountSection.hidden = false;
			organizerKeyInput.required = config.usabilityTestAccessKeyRequired === true;
			organizerKeyInput.parentElement.querySelector("label").textContent = config.usabilityTestAccessKeyRequired
				? "Clé organisateur VPS"
				: "Clé organisateur (facultative en développement local)";

			if (config.usabilityTestToolsEnabled) {
				try { sessionStorage.setItem(cleComptesPrepares, "1"); } catch (_error) {}
				createAccountButton.disabled = true;
				accountMessage.textContent = "Les comptes ont déjà été préparés. Leur mot de passe n’est plus récupérable depuis cette page; utilise la copie conservée par l’équipe.";
				activerLaSeance("Mode organisateur activé pour six comptes fixes.");
				return;
			}

			let comptesDejaPrepares = false;
			try { comptesDejaPrepares = sessionStorage.getItem(cleComptesPrepares) === "1"; } catch (_error) {}
			if (comptesDejaPrepares) {
				createAccountButton.disabled = true;
				accountMessage.textContent = "Les comptes ont déjà été préparés dans ce navigateur. Utilise la copie téléchargée pour démarrer une séance.";
			}
			toolStatus.textContent = "Serveur prêt. Génère les six comptes une seule fois avant le premier essai.";
			afficherReleves();
		})
		.catch(() => {
			toolStatus.textContent = "Le serveur ne répond pas. Vérifie l’URL publique et recharge cette page.";
		});
})();
