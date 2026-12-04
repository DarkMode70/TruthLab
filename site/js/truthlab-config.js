/* THE TRUTH LAB, version autonome : what the page says when its server is missing.
   (The museum page keeps its own texts; see window.LAB_SERVER_HINTS in js/laboratoire.js.) */
window.LAB_SERVER_HINTS = {
  sansServeur: "Pour analyser un texte, le laboratoire a besoin de son serveur : dans le dossier truthLab, lancez « npm start », puis ouvrez http://localhost:3100. Les exemples, les fiches, le quiz et la méthode marchent sans lui.",
  sansCle: "Le serveur fonctionne, mais il lui manque la clé Google Gemini : LLM_API_KEY dans truthLab/.env, ou celle du musée dans museum-2046/mcp-server/.env.",
  injoignable: "Le serveur du laboratoire ne répond pas. Vérifiez qu’il est lancé (npm start dans le dossier truthLab)."
};
