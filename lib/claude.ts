import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export interface EnrichedQuery {
  searchTerms: string[];          // Termes de recherche enrichis
  suggestedType: 'songs' | 'albums' | 'artists';
  intent: string;                 // Description de l'intention
  tips?: string;                  // Conseils pour l'utilisateur
}

/**
 * Utilise Claude pour enrichir et interpréter la requête de l'utilisateur
 */
export async function enrichQuery(userQuery: string): Promise<EnrichedQuery> {
  const message = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 500,
    system: `Tu es un assistant spécialisé dans la recherche musicale sur YouTube Music.
Ton rôle est d'analyser la requête de l'utilisateur et de générer des termes de recherche optimisés.
Réponds UNIQUEMENT en JSON valide, sans markdown, sans explication.
Format exact attendu:
{
  "searchTerms": ["terme1", "terme2", "terme3"],
  "suggestedType": "songs" | "albums" | "artists",
  "intent": "description courte de l'intention",
  "tips": "conseil optionnel pour l'utilisateur"
}`,
    messages: [
      {
        role: 'user',
        content: `Analyse cette requête de recherche musicale et génère 1 à 3 termes de recherche optimisés pour YouTube Music: "${userQuery}"`,
      },
    ],
  });

  const text = message.content[0].type === 'text' ? message.content[0].text : '';

  try {
    const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
    return parsed as EnrichedQuery;
  } catch {
    // Fallback si Claude ne retourne pas du JSON valide
    return {
      searchTerms: [userQuery],
      suggestedType: 'songs',
      intent: 'Recherche directe',
    };
  }
}
