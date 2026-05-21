import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import * as dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '50mb' }));

app.post("/api/gemini/generate", async (req, res) => {
  try {
    const { prompt, filesContext, systemPrompt } = req.body;
    
    if (!prompt) {
      return res.status(400).json({ error: "Missing prompt" });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: "API_KEY_INVALID", message: "Gemini API key is not configured" });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    
    const parts = [];
    if (filesContext) {
      parts.push({ text: `Context from files:\n${filesContext}\n\n` });
    }
    parts.push({ text: prompt });

    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro",
      contents: parts,
      config: {
        systemInstruction: systemPrompt || "You are an AI assistant analyzing workspace documents.",
      }
    });

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    res.status(500).json({ error: error.message || "An error occurred during generation" });
  }
});

app.post("/api/gemini/generate-chart", async (req, res) => {
  try {
    const { prompt, filesContext } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: "API_KEY_INVALID" });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    
    const parts = [];
    if (filesContext) {
      parts.push({ text: `Data context:\n${filesContext}\n\n` });
    }
    parts.push({ text: `Based on the data context, create a chart data object that answers or illustrates this query: "${prompt}". Return ONLY valid JSON matching this schema: { "type": "bar" | "line" | "pie", "data": [ { "name": string, "value": number, "category"?: string } ], "title": string, "xAxisKey": string }. Do not wrap in markdown code blocks. Return JSON directly.` });

    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro",
      contents: parts,
      config: {
        temperature: 0.2
      }
    });

    let jsonStr = response.text || "{}";
    jsonStr = jsonStr.replace(/^```json/m, '').replace(/```$/m, '').trim();

    res.json({ data: JSON.parse(jsonStr) });
  } catch (error: any) {
    console.error("Chart generation error:", error);
    res.status(500).json({ error: error.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
