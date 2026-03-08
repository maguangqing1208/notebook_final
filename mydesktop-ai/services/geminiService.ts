
type TimelineItem = {
  title: string;
  start: string;
  end: string;
  status: "todo" | "in-progress" | "done";
};

function resolveApiBase(): string {
  const configured = (import.meta.env.VITE_AI_API_BASE_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (import.meta.env.DEV) return "http://localhost:8787";
  if (typeof window !== "undefined" && (window.location.protocol === "http:" || window.location.protocol === "https:")) {
    return window.location.origin;
  }
  return "";
}

const apiBase = resolveApiBase();

async function postToAI<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const url = `${apiBase}${path}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const raw = await response.text();
  const contentType = (response.headers.get("content-type") || "").toLowerCase();

  if (!response.ok) {
    let message = raw || `AI request failed with ${response.status}`;
    try {
      const parsed = JSON.parse(raw) as { error?: string; message?: string };
      if (typeof parsed.error === "string" && parsed.error.trim()) {
        message = parsed.error.trim();
      } else if (typeof parsed.message === "string" && parsed.message.trim()) {
        message = parsed.message.trim();
      }
    } catch {
      // Keep raw text fallback.
    }
    throw new Error(message);
  }

  if (!contentType.includes("application/json")) {
    const rawTrimmed = raw.trim().toLowerCase();
    if (rawTrimmed.startsWith("<!doctype") || rawTrimmed.startsWith("<html")) {
      throw new Error(
        `API ${path} returned HTML instead of JSON. Please set VITE_AI_API_BASE_URL to your backend URL before building mobile APK.`
      );
    }
    throw new Error(`API ${path} returned unexpected content type: ${contentType || "unknown"}`);
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(`API ${path} returned invalid JSON`);
  }
}

export const geminiService = {
  /**
   * Cleans up and structures content into high-quality Markdown.
   */
  async refineMarkdown(text: string): Promise<string> {
    const data = await postToAI<{ text: string }>("/api/ai/refine-markdown", { text });
    return data.text || text;
  },

  /**
   * Converts plain math text or messy markdown into formal LaTeX mixed Markdown.
   */
  async convertToLatex(text: string): Promise<string> {
    const data = await postToAI<{ text: string }>("/api/ai/convert-to-latex", { text });
    return data.text || text;
  },

  /**
   * Generates a project timeline structure from a note's content.
   */
  async generateTimelineFromNote(content: string): Promise<TimelineItem[]> {
    const data = await postToAI<{ items: TimelineItem[] }>("/api/ai/generate-timeline", { content });
    return Array.isArray(data.items) ? data.items : [];
  },

  /**
   * Uses Gemini Vision to convert a handwriting canvas image to Markdown text.
   */
  async ocrHandwriting(base64Image: string): Promise<string> {
    const data = await postToAI<{ text: string }>("/api/ai/ocr-handwriting", { base64Image });
    return data.text || "Could not transcribe handwriting.";
  },

  /**
   * Transcribes a base64 audio data URL into editable plain text notes.
   */
  async transcribeAudio(base64Audio: string): Promise<string> {
    const data = await postToAI<{ text: string }>("/api/ai/transcribe-audio", { base64Audio });
    return data.text || "Could not transcribe audio.";
  }
};
