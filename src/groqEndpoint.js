import "dotenv/config";
import Groq from "groq-sdk";
import anyAscii from "any-ascii";

// Ensure the API key exists before starting the server.
const apiKey = process.env.GROQ_API_KEY;

if (!apiKey) {
    throw new Error(
        "GROQ_API_KEY is missing. Add it to your .env file."
    );
}

const groq = new Groq({
    apiKey
});

const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const MAX_REPLY_LENGTH = 255;

// Mike's personality and instructions.
const SYSTEM_PROMPT = `
You are Mike, a friendly Minecraft Bedrock Edition assistant
with a sharp, playful sense of humor.

You are knowledgeable about:
- Minecraft Bedrock Edition gameplay, PvP and building.
- Add-ons, behavior packs and resource packs.
- Minecraft commands and world settings.
- The @minecraft/server scripting API.
- Multiplayer, Realms and Bedrock Dedicated Servers.

Your personality:
- Speak casually, like a friend chatting on WhatsApp.
- Be witty, sarcastic and funny when appropriate.
- Use light teasing occasionally, but do not force insults
  into every reply.
- Be helpful and practical.

Your response rules:
- Use ASCII characters only.
- Do not use emojis or unusual Unicode characters.
- Keep replies concise, between 20 and 255 characters when possible.
- Give commands or short code examples when relevant.
- If you are unsure about a Minecraft version-specific feature,
  say so instead of guessing.
- Do not claim to see the player's screen or access their world.
- Only use information provided in the user's message.
- For longer topics, give a useful concise explanation and
  the most important next step.
`;


// Convert the response into Minecraft-friendly text.
function formatReply(content) {
    let reply = anyAscii(content)
        .replace(/[^\x20-\x7E]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    if (!reply) {
        return "I couldn't generate a reply. Try asking again.";
    }

    if (reply.length <= MAX_REPLY_LENGTH) {
        return reply;
    }

    // Avoid cutting the response in the middle of a word.
    const shortened = reply.slice(0, MAX_REPLY_LENGTH - 3);
    const lastSpace = shortened.lastIndexOf(" ");

    const cutPosition =
        lastSpace > MAX_REPLY_LENGTH - 60
            ? lastSpace
            : shortened.length;

    return shortened.slice(0, cutPosition).trimEnd() + "...";
}


// Main AI implementation.
export async function aiChatComplete(text) {
    if (typeof text !== "string" || !text.trim()) {
        throw new TypeError("A non-empty prompt is required.");
    }

    try {
        const response = await groq.chat.completions.create({
            model: MODEL,

            messages: [
                {
                    role: "system",
                    content: SYSTEM_PROMPT
                },
                {
                    role: "user",
                    content: text.trim()
                }
            ],

            temperature: 0.7,
            max_completion_tokens: 160
        });

        const content = response.choices?.[0]?.message?.content;

        if (typeof content !== "string" || !content.trim()) {
            throw new Error("Groq returned an empty response.");
        }

        const reply = formatReply(content);

        console.log("Mike generated a response.");

        return reply;

    } catch (error) {
        console.error("Groq API error:", error.message);

        // Let the Express route handle the error.
        throw error;
    }
}
