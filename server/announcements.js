const express = require("express");
const db = require("./db");

const CATEGORIES_ANNONCES = new Set(["update", "event", "community"]);

function creerRouteurAnnonces() {
	const routeur = express.Router();

	routeur.get("/", async (req, res) => {
		res.set("Cache-Control", "no-store");
		const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
		if (category && !CATEGORIES_ANNONCES.has(category)) {
			return res.status(400).json({ message: "Catégorie d'annonce invalide." });
		}

		const limiteDemandee = Number.parseInt(String(req.query.limit ?? "30"), 10);
		const limit = Number.isInteger(limiteDemandee)
			? Math.min(50, Math.max(1, limiteDemandee))
			: 30;

		try {
			const condition = category ? "WHERE category = ?" : "";
			const params = category ? [category] : [];
			const [annonces] = await db.execute(
				`SELECT CAST(id AS CHAR) AS id,
					title,
					category,
					body,
					link_url AS linkUrl,
					link_label AS linkLabel,
					is_featured AS isFeatured,
					author_username AS authorUsername,
					DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
				FROM site_announcements
				${condition}
				ORDER BY id DESC
				LIMIT ${limit}`,
				params,
			);

			return res.json({
				announcements: annonces.map((annonce) => ({
					...annonce,
					isFeatured: Boolean(annonce.isFeatured),
				})),
			});
		} catch (error) {
			console.error("Lecture des annonces impossible :", error.code || "erreur base de données");
			return res.status(500).json({ message: "Les annonces n'ont pas pu être chargées." });
		}
	});

	return routeur;
}

module.exports = creerRouteurAnnonces;
