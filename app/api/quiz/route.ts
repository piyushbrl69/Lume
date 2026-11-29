import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const topic = formData.get("topic") as string;
    const file = formData.get("file") as File | null;
    const count = (formData.get("count") as string) || "5";
    const examStyle = (formData.get("examStyle") as string) || "Standard";

    // Check if user provided their own Gemini API key
    const userApiKey = req.headers.get("x-user-gemini-key")?.trim();
    const usePresetOnly = req.headers.get("x-use-preset-key") === "true";

    const usingUserKey = Boolean(userApiKey && !usePresetOnly);
    const activeApiKey = usingUserKey ? userApiKey : process.env.GEMINI_API_KEY;

    if (!activeApiKey) {
      return NextResponse.json(
        { error: "No API key configured. Please add your own Gemini API key." },
        { status: 400 },
      );
    }

    const parts: any[] = [];

    const examInstruction =
      examStyle && examStyle !== "Standard"
        ? `Target Exam Standard: "${examStyle}". Match the exact difficulty level, conceptual depth, distractor quality, and question framing style typical of real ${examStyle} exam papers.`
        : "Difficulty Level: Balanced conceptual and application-based questions.";

    const prompt = `
      You are an expert competitive-exam question setter and educational AI.
      Context/Topic: ${topic || "Generate a general knowledge quiz."}
      ${examInstruction}
      
      Create a ${count}-question multiple-choice quiz based strictly on the provided topic and/or the attached PDF document.
      You MUST return ONLY a valid JSON array of objects. Do not include any conversational text or markdown fences.
      Format exact structure:
      [
        {
          "question": "Question text here?",
          "options": ["Option A", "Option B", "Option C", "Option D"],
          "correctAnswer": "Option A",
          "explanation": "Brief explanation of why A is correct."
        }
      ]
    `;
    parts.push({ text: prompt });

    if (file && file.type === "application/pdf") {
      const arrayBuffer = await file.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString("base64");

      parts.push({
        inline_data: {
          mime_type: "application/pdf",
          data: base64,
        },
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${activeApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          safetySettings: [
            { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
            {
              category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
              threshold: "BLOCK_NONE",
            },
            {
              category: "HARM_CATEGORY_DANGEROUS_CONTENT",
              threshold: "BLOCK_NONE",
            },
          ],
        }),
      },
    );

    const data = await response.json();

    if (!response.ok || data.error) {
      const errMsg = data.error?.message || "Gemini API request failed.";
      console.error(
        `Gemini API Error (${usingUserKey ? "User Key" : "Preset Key"}):`,
        errMsg,
      );

      if (usingUserKey) {
        return NextResponse.json(
          { error: errMsg, code: "USER_KEY_FAILED" },
          { status: 401 },
        );
      }

      return NextResponse.json(
        { error: errMsg, code: "PRESET_KEY_FAILED" },
        { status: 500 },
      );
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      if (usingUserKey) {
        return NextResponse.json(
          {
            error: "Your API key returned an empty response.",
            code: "USER_KEY_FAILED",
          },
          { status: 500 },
        );
      }
      throw new Error("Gemini returned an empty response.");
    }

    const startIndex = rawText.indexOf("[");
    const endIndex = rawText.lastIndexOf("]");

    if (startIndex === -1 || endIndex === -1) {
      console.error("Failed to find JSON array in response:", rawText);
      return NextResponse.json(
        { error: "AI returned malformed data." },
        { status: 500 },
      );
    }

    const jsonString = rawText.substring(startIndex, endIndex + 1);
    const quizData = JSON.parse(jsonString);

    return NextResponse.json(quizData, {
      headers: {
        "X-Key-Source": usingUserKey ? "user" : "preset",
      },
    });
  } catch (error) {
    console.error("Quiz Generation Error Details:", error);
    return NextResponse.json(
      { error: "Failed to generate quiz. Please try again." },
      { status: 500 },
    );
  }
}
