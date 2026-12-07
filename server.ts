import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

interface PageTextPayload {
  pageNumber: number;
  text: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildContextWindow(pages: PageTextPayload[], maxChars = 120000): string {
  let assembled = '';
  for (const p of pages) {
    const cleanText = (p.text || '').replace(/\s+/g, ' ').trim();
    if (!cleanText) continue;
    const block = `[Page ${p.pageNumber}]\n${cleanText}\n\n`;
    if (assembled.length + block.length > maxChars) {
      const remaining = maxChars - assembled.length;
      if (remaining > 200) {
        assembled += block.slice(0, remaining) + '\n...[truncated due to length]';
      }
      break;
    }
    assembled += block;
  }
  return assembled.trim();
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 500,
      message: 'API key is not configured. Please check your key in Settings > Secrets.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API permission denied or invalid key. Please verify your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to process request with Gemini.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/ai/summarize', async (req, res) => {
    try {
      const { title, pages, scope, currentPages } = req.body as {
        title?: string;
        pages?: PageTextPayload[];
        scope?: 'document' | 'spread';
        currentPages?: number[];
      };

      if (!Array.isArray(pages) || pages.length === 0) {
        res.status(400).json({ error: 'No readable PDF text pages were provided.' });
        return;
      }

      const targetPages =
        scope === 'spread' && Array.isArray(currentPages) && currentPages.length > 0
          ? pages.filter((p) => currentPages.includes(p.pageNumber))
          : pages;

      const contextText = buildContextWindow(targetPages.length > 0 ? targetPages : pages);
      if (!contextText) {
        res.status(400).json({
          error: 'This PDF appears to contain scanned images without extractable text.',
        });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Document Title: ${title || 'Untitled PDF'}\nScope: ${
          scope === 'spread' ? `Pages ${currentPages?.join(', ')}` : `Full Document (${pages.length} pages)`
        }\n\nDocument Content:\n${contextText}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an editorial research analyst. Produce a crisp, factual, structured summary grounded strictly in the provided PDF text. Cite exact page numbers for every key point and page digest. Never invent facts not in the text.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: 'One concise, high-impact thesis sentence summarizing the core subject.',
              },
              executiveSummary: {
                type: Type.STRING,
                description: 'A clear, well-structured 2-paragraph overview of the document or selected spread.',
              },
              keyPoints: {
                type: Type.ARRAY,
                description: '4 to 7 essential key points extracted from the text.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    point: { type: Type.STRING, description: 'Clear standalone key point.' },
                    page: { type: Type.INTEGER, description: 'Exact 1-based page number where this appears.' },
                    theme: { type: Type.STRING, description: 'Short 1-2 word topic label.' },
                  },
                  required: ['point', 'page', 'theme'],
                },
              },
              pageDigests: {
                type: Type.ARRAY,
                description: 'Brief 1-sentence digest per major page covered.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    page: { type: Type.INTEGER, description: '1-based page number.' },
                    summary: { type: Type.STRING, description: 'One-sentence summary of that page.' },
                  },
                  required: ['page', 'summary'],
                },
              },
            },
            required: ['headline', 'executiveSummary', 'keyPoints', 'pageDigests'],
          },
        },
      });

      const rawJson = (response.text || '{}').trim();
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/ask', async (req, res) => {
    try {
      const { title, question, selectedText, activePage, pages } = req.body as {
        title?: string;
        question?: string;
        selectedText?: string;
        activePage?: number;
        pages?: PageTextPayload[];
      };

      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question or key-point prompt.' });
        return;
      }
      if (!Array.isArray(pages) || pages.length === 0) {
        res.status(400).json({ error: 'No PDF document context is loaded.' });
        return;
      }

      const contextText = buildContextWindow(pages);
      if (!contextText) {
        res.status(400).json({
          error: 'No selectable text was found in this PDF to answer from.',
        });
        return;
      }

      const promptParts = [
        `Document Title: ${title || 'Untitled PDF'}`,
        activePage ? `Reader is currently viewing Page ${activePage}.` : '',
        selectedText ? `Highlighted passage of interest: "${selectedText.trim()}"` : '',
        `User Request for Key Point / Question: ${question.trim()}`,
        `\nFull Document Context:\n${contextText}`,
      ]
        .filter(Boolean)
        .join('\n');

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptParts,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You extract exact key points and grounded answers strictly from the provided PDF context. Always cite exact page numbers and brief verbatim or tightly grounded excerpts. If the document does not contain the requested information, set foundInContext to false and explain clearly what is missing without inventing information.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              keyPoint: {
                type: Type.STRING,
                description: 'The direct, distilled key point answering the user prompt in 1-2 sentences.',
              },
              explanation: {
                type: Type.STRING,
                description: 'Supporting context and reasoning drawn directly from the document.',
              },
              foundInContext: {
                type: Type.BOOLEAN,
                description: 'True if the information is present in the provided PDF text, false otherwise.',
              },
              citations: {
                type: Type.ARRAY,
                description: 'Exact page citations supporting the key point.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    page: { type: Type.INTEGER, description: '1-based page number.' },
                    excerpt: { type: Type.STRING, description: 'Short supporting quote or phrase from that page.' },
                  },
                  required: ['page', 'excerpt'],
                },
              },
            },
            required: ['keyPoint', 'explanation', 'foundInContext', 'citations'],
          },
        },
      });

      const rawJson = (response.text || '{}').trim();
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/check-understanding', async (req, res) => {
    try {
      const { title, pages, focusPages } = req.body as {
        title?: string;
        pages?: PageTextPayload[];
        focusPages?: number[];
      };

      if (!Array.isArray(pages) || pages.length === 0) {
        res.status(400).json({ error: 'No readable PDF pages were provided.' });
        return;
      }

      const targetPages =
        Array.isArray(focusPages) && focusPages.length > 0
          ? pages.filter((p) => focusPages.includes(p.pageNumber))
          : pages;

      const contextText = buildContextWindow(targetPages.length > 0 ? targetPages : pages);
      if (!contextText) {
        res.status(400).json({ error: 'No extractable text found in this PDF.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Book Title: ${title || 'Untitled Book'}\n\nBook Content:\n${contextText}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a thoughtful tutor testing a reader understanding of the book. Generate 3 concise, clear comprehension check questions grounded strictly in the provided pages. Each question should encourage the reader to either highlight the answer passage in the book or jot down an explanation in their own words.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: {
                      type: Type.STRING,
                      description: 'Clear comprehension question testing understanding.',
                    },
                    targetPage: {
                      type: Type.INTEGER,
                      description: '1-based page number where the answer can be found.',
                    },
                    conceptHint: {
                      type: Type.STRING,
                      description: 'Short 1-sentence hint pointing to the core idea without giving away the full answer.',
                    },
                  },
                  required: ['question', 'targetPage', 'conceptHint'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const rawJson = (response.text || '{}').trim();
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/evaluate-understanding', async (req, res) => {
    try {
      const { title, question, userJotDown, highlightedAnswerText, pages } = req.body as {
        title?: string;
        question?: string;
        userJotDown?: string;
        highlightedAnswerText?: string;
        pages?: PageTextPayload[];
      };

      if (!question || (!userJotDown?.trim() && !highlightedAnswerText?.trim())) {
        res.status(400).json({
          error: 'Please jot down your thoughts or highlight an answer in the book first.',
        });
        return;
      }
      if (!Array.isArray(pages) || pages.length === 0) {
        res.status(400).json({ error: 'Book context is missing.' });
        return;
      }

      const contextText = buildContextWindow(pages);
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Book Title: ${title || 'Untitled Book'}`,
          `Question: ${question}`,
          userJotDown?.trim() ? `Reader Jotted Notes: ${userJotDown.trim()}` : '',
          highlightedAnswerText?.trim()
            ? `Reader Highlighted Passage: "${highlightedAnswerText.trim()}"`
            : '',
          `\nBook Text:\n${contextText}`,
        ]
          .filter(Boolean)
          .join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Evaluate the reader understanding against the book text. Be encouraging, specific, and concise. Tell them what they understood well, any key nuance they missed, and cite the exact page number to review.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: {
                type: Type.STRING,
                description: 'Short rating label such as "Solid Understanding", "Partially Correct", or "Needs Review".',
              },
              strengths: {
                type: Type.STRING,
                description: 'What the reader captured accurately.',
              },
              missingNuance: {
                type: Type.STRING,
                description: 'Any missing detail or refinement from the book text.',
              },
              reviewPage: {
                type: Type.INTEGER,
                description: '1-based page number in the book that confirms the answer.',
              },
            },
            required: ['verdict', 'strengths', 'missingNuance', 'reviewPage'],
          },
        },
      });

      const rawJson = (response.text || '{}').trim();
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolioPress server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
