import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const currentDir =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_PORT = Number(process.env.PORT) || 3000;
const defaultIsProduction = process.env.NODE_ENV === 'production';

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

export interface ServerOptions {
  port?: number;
  host?: string;
  production?: boolean;
  distPath?: string;
}

export async function startServer(options: ServerOptions = {}): Promise<{
  app: express.Express;
  httpServer: http.Server;
  port: number;
}> {
  const port = options.port ?? DEFAULT_PORT;
  const host = options.host ?? '0.0.0.0';
  const isProduction = options.production ?? defaultIsProduction;
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/ai/summarize', async (req, res) => {
    try {
      const { title, pages, scope, currentPages, promptInstruction } = req.body as {
        title?: string;
        pages?: PageTextPayload[];
        scope?: 'document' | 'spread';
        currentPages?: number[];
        promptInstruction?: string;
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

      const styleDirective = promptInstruction?.trim()
        ? `\nReader Prompt Preference: ${promptInstruction.trim()}`
        : '';

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Document Title: ${title || 'Untitled PDF'}\nScope: ${
          scope === 'spread' ? `Pages ${currentPages?.join(', ')}` : `Full Document (${pages.length} pages)`
        }\n\nDocument Content:\n${contextText}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an editorial research analyst and study coach. Produce a crisp, factual summary AND a practical study guide grounded strictly in the provided PDF text. Cite exact page numbers for every key point, concept, and page digest. Never invent facts not in the text.' +
            styleDirective,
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
              studyGuide: {
                type: Type.OBJECT,
                description: 'Actionable study guide helping the reader master this material.',
                properties: {
                  learningObjectives: {
                    type: Type.ARRAY,
                    description: '3 to 4 concrete things the reader should understand after studying.',
                    items: { type: Type.STRING },
                  },
                  keyConcepts: {
                    type: Type.ARRAY,
                    description: '4 to 6 important terms or ideas defined clearly.',
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        term: { type: Type.STRING },
                        definition: { type: Type.STRING },
                        page: { type: Type.INTEGER },
                      },
                      required: ['term', 'definition', 'page'],
                    },
                  },
                  studyRoadmap: {
                    type: Type.ARRAY,
                    description: '3 to 4 sequential study steps across the document.',
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        stepTitle: { type: Type.STRING },
                        focus: { type: Type.STRING },
                        pages: { type: Type.STRING, description: 'e.g. "Pages 1-2"' },
                      },
                      required: ['stepTitle', 'focus', 'pages'],
                    },
                  },
                  memoryTip: {
                    type: Type.STRING,
                    description: 'One memorable mental model or recall tip linking the ideas together.',
                  },
                },
                required: ['learningObjectives', 'keyConcepts', 'studyRoadmap', 'memoryTip'],
              },
            },
            required: ['headline', 'executiveSummary', 'keyPoints', 'pageDigests', 'studyGuide'],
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
      const { title, question, selectedText, activePage, pages, promptInstruction } = req.body as {
        title?: string;
        question?: string;
        selectedText?: string;
        activePage?: number;
        pages?: PageTextPayload[];
        promptInstruction?: string;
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

      const styleDirective = promptInstruction?.trim()
        ? `\nReader Prompt Preference: ${promptInstruction.trim()}`
        : '';

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptParts,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You help the reader perfectly understand the document they are reading. Extract exact key points and grounded answers strictly from the provided PDF context. Always cite exact page numbers and brief verbatim or tightly grounded excerpts. If the document does not contain the requested information, set foundInContext to false and explain clearly what is missing without inventing information.' +
            styleDirective,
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
                description: 'Clear, helpful explanation drawn directly from the document according to the reader prompt preference.',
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
      const { title, pages, focusPages, promptInstruction } = req.body as {
        title?: string;
        pages?: PageTextPayload[];
        focusPages?: number[];
        promptInstruction?: string;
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

      const styleDirective = promptInstruction?.trim()
        ? `\nReader Prompt Preference: ${promptInstruction.trim()}`
        : '';

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Book Title: ${title || 'Untitled Book'}\n\nBook Content:\n${contextText}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a thoughtful tutor testing a reader understanding of the book. Generate 3 concise, clear comprehension check questions grounded strictly in the provided pages. Each question should encourage the reader to either highlight the answer passage in the book or jot down an explanation in their own words.' +
            styleDirective,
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
      const { title, question, userJotDown, highlightedAnswerText, pages, promptInstruction } = req.body as {
        title?: string;
        question?: string;
        userJotDown?: string;
        highlightedAnswerText?: string;
        pages?: PageTextPayload[];
        promptInstruction?: string;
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

      const styleDirective = promptInstruction?.trim()
        ? `\nReader Prompt Preference: ${promptInstruction.trim()}`
        : '';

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
            'Evaluate the reader understanding against the book text. Be encouraging, specific, and concise. Tell them what they understood well, any key nuance they missed, and cite the exact page number to review.' +
            styleDirective,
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

  const httpServer = http.createServer(app);

  if (!isProduction) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';

    if (hmrDisabled) {
      // Vite 8 still injects /@vite/client when hmr: false; serve a WebSocket-free
      // shim so styles and modules load cleanly without failed WebSocket connections.
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = options.distPath ?? path.resolve(currentDir, 'dist');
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

  const boundPort = await new Promise<number>((resolve) => {
    httpServer.listen(port, host, () => {
      const addr = httpServer.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`FolioPress server listening on http://${host}:${actualPort}`);
      resolve(actualPort);
    });
  });

  return { app, httpServer, port: boundPort };
}

if (process.env.FOLIOPRESS_EMBEDDED !== 'true') {
  startServer();
}
