const express = require("express");
const session = require("express-session");
const axios = require("axios");
const multer = require("multer");
require("dotenv").config();

const app = express();
const upload = multer({ dest: "uploads/" });

app.use(express.json());
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false
}));

// serwowanie plików statycznych
app.use(express.static("public"));

// ===== LOGOWANIE DISCORD =====
app.get("/login", (req, res) => {
    const params = new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        redirect_uri: process.env.CALLBACK_URL,
        response_type: "code",
        scope: "identify guilds.join"
    });
    res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

app.get("/callback", async (req, res) => {
    const code = req.query.code;
    if (!code) return res.send("Brak kodu!");

    try {
        const tokenRes = await axios.post(
            "https://discord.com/api/oauth2/token",
            new URLSearchParams({
                client_id: process.env.DISCORD_CLIENT_ID,
                client_secret: process.env.DISCORD_CLIENT_SECRET,
                grant_type: "authorization_code",
                code,
                redirect_uri: process.env.CALLBACK_URL
            }),
            { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
        );

        const userRes = await axios.get("https://discord.com/api/users/@me", {
            headers: { Authorization: `Bearer ${tokenRes.data.access_token}` }
        });

        req.session.user = userRes.data;

        // automatyczne dołączenie do guild (jeżeli bot ma permsy)
        await axios.put(
            `https://discord.com/api/guilds/${process.env.GUILD_ID}/members/${userRes.data.id}`,
            { access_token: tokenRes.data.access_token },
            { headers: { Authorization: `Bot ${process.env.DISCORD_TOKEN}` } }
        ).catch(() => {});

        res.redirect("/dashboard.html");
    } catch (err) {
        console.log(err);
        res.send("Błąd logowania Discord");
    }
});

// ===== API – dane użytkownika =====
app.get("/api/user", (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: "Nie zalogowany" });
    res.json(req.session.user);
});

// ===== API – wysyłanie skargi =====
app.post("/api/skarga", upload.single("file"), (req, res) => {
    console.log("Nowa skarga:", {
        user: req.session.user,
        body: req.body,
        file: req.file
    });
    res.sendStatus(200);
});

// ===== LOGOUT =====
app.get("/logout", (req, res) => {
    req.session.destroy(() => res.redirect("/"));
});

app.listen(3000, () => console.log("🌐 Serwer online: http://localhost:3000"));