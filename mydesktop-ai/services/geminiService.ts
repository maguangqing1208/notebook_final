import { apiPost } from "./apiClient";

type TimelineItem = {
  title: string;
  start: string;
  end: string;
  status: "todo" | "in-progress" | "done";
};

const postToAI=<T>(path:string,body:Record<string,unknown>)=>apiPost<T>(path,body,true);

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
  async extractDocument(base64Document: string): Promise<string> {
    const data = await postToAI<{text:string}>("/api/ai/ocr-document",{base64Document,consent:true});
    return data.text || "";
  },

  async transcribeAudio(base64Audio: string): Promise<string> {
    const data = await postToAI<{ text: string }>("/api/ai/transcribe-audio", { base64Audio });
    return data.text || "Could not transcribe audio.";
  }
};
