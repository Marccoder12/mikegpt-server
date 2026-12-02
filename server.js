import express from "express";
import { rateLimit } from "express-rate-limit"
import "dotenv/config";
import { aiChatComplete } from "./src/groqEndpoint.js";

const app = express();

const PORT = Number(process.env.PORT) || 3000;
const MAX_PROMPT_LENGTH = 4000;
// Each player: 1 message every 10 seconds
const playerLimiter = rateLimit({
    windowMs: 10 * 1000,
    limit: 1,

    keyGenerator: (req) => req.playerId,

    standardHeaders: "draft-8",
    legacyHeaders: false,

    message: {
        error: "Slow down! Wait before sending another message."
    }
});

// Entire backend: 30 requests per minute
const serverLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,

    keyGenerator: () => "mc-chat-server",

    standardHeaders: "draft-8",
    legacyHeaders: false,

    message: {
        error: "The server is busy. Try again later."
    }
});

function validatePlayer(req, res, next) {
    const { playerId, playerName } = req.body ?? {};

    if (
        typeof playerId !== "string" ||
        !playerId.trim() ||
        playerId.length > 128
    ) {
        return res.status(400).json({
            error: "A valid player ID is required."
        });
    }

    req.playerId = playerId.trim();
    req.playerName =
        typeof playerName === "string"
            ? playerName.slice(0, 64)
            : "Unknown";

    next();
}

function validatePrompt(req, res, next) {
    const value = req.body?.question ?? req.body?.prompt;

    if (typeof value !== "string" || !value.trim()) {
        return res.status(400).json({
            error: "A question is required."
        });
    }

    const prompt = value.trim();

    if (prompt.length > MAX_PROMPT_LENGTH) {
        return res.status(413).json({
            error: `Question must not exceed ${MAX_PROMPT_LENGTH} characters.`
        });
    }

    req.prompt = prompt;
    next();
}

// Basic Express configuration.
app.disable("x-powered-by");

const chatJson = express.json({
    limit: "32kb"
});

const buildJson = express.json({
    limit: "2mb"
});

// Server homepage.
app.get("/", (req, res) => {
    res.json({
        message: "MikeGPT Server is running",
        status: "ok"
    });
});


// Health check for hosting platforms.
app.get("/health", (req, res) => {
    res.json({
        ok: true,
        status: "healthy"
    });
});


// Main AI endpoint.



app.post(
    "/ask",
    chatJson,
    validatePlayer,
    validatePrompt,
    serverLimiter,
    playerLimiter,

    async (req, res) => {
        try {
            console.log(
                
                `AI request from ${req.playerName} (${req.playerId})`
            );

            const reply = await aiChatComplete(req.prompt);

            return res.status(200).json({ reply });

        } catch (error) {
            console.error("Ask route error:", error.message);

            return res.status(502).json({
                error: "Mike is temporarily unable to generate a response."
            });
        }
    }
);


app.post(
    "/build",
    buildJson,
    validatePlayer,
    serverLimiter,
    playerLimiter,

    async (req, res) => {
        return res.status(501).json({
            error: "AI building is not available yet."
        });
    }
);

// Handle unknown routes.
app.use((req, res) => {
    res.status(404).json({
        error: "Route not found."
    });
});


// Handle malformed JSON and other Express errors.
app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    if (err.type === "entity.parse.failed") {
        return res.status(400).json({
            error: "Invalid JSON request body."
        });
    }

    if (err.type === "entity.too.large") {
        return res.status(413).json({
            error: "Request body is too large."
        });
    }

    console.error("Server error:", err.message);

    return res.status(500).json({
        error: "An internal server error occurred."
    });
});


// Start the server.
app.listen(PORT, "0.0.0.0", () => {
    console.log(`MikeGPT Server running on port ${PORT}`);
});
