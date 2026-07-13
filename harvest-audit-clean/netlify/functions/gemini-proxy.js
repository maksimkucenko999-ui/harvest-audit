// netlify/functions/gemini-proxy.js
//
// Серверний проксі для звернень до Gemini API.
// GEMINI_API_KEY зберігається лише як змінна середовища на Netlify
// і НІКОЛИ не потрапляє в браузер користувача.
//
// Налаштування на Netlify:
//   Site settings → Environment variables → додати GEMINI_API_KEY
//
// Без npm-залежностей: викликає REST API напряму через вбудований у
// Netlify Functions (Node 18+) fetch, щоб drag-and-drop деплой працював
// без окремого кроку npm install.

const MODEL = "gemini-2.5-flash";

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "GEMINI_API_KEY не налаштований на сервері (Netlify env variables)." })
    };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: "Некоректний JSON у тілі запиту." }) };
  }

  const { prompt, systemInstruction } = payload;
  if (!prompt || typeof prompt !== "string") {
    return { statusCode: 400, body: JSON.stringify({ error: "Поле 'prompt' обов'язкове." }) };
  }

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
    const body = {
      contents: [{ role: "user", parts: [{ text: prompt }] }]
    };
    if (systemInstruction) {
      body.systemInstruction = { parts: [{ text: systemInstruction }] };
    }

    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    const data = await resp.json();

    if (!resp.ok) {
      const message = data?.error?.message || `Gemini API повернув статус ${resp.status}`;
      return { statusCode: 502, body: JSON.stringify({ error: message }) };
    }

    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    };
  } catch (error) {
    console.error("Gemini proxy error:", error);
    return {
      statusCode: 502,
      body: JSON.stringify({ error: error.message || "Помилка звернення до Gemini API." })
    };
  }
};
