/**
 * Red Dragon — API данных сайта
 * GET  /.netlify/functions/site-data  → текущие данные
 * POST /.netlify/functions/site-data  → сохранить (нужен пароль)
 *
 * Хранение: Netlify Blobs (видно всем посетителям)
 */

const DEFAULT_PASSWORD = "reddragon2026";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Content-Type": "application/json; charset=utf-8",
  };
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: corsHeaders(),
    body: JSON.stringify(body),
  };
}

async function getStoreSafe() {
  try {
    const { getStore } = require("@netlify/blobs");
    return getStore({ name: "red-dragon-data", consistency: "strong" });
  } catch (e) {
    return null;
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders(), body: "" };
  }

  const store = await getStoreSafe();

  // GET — отдать данные
  if (event.httpMethod === "GET") {
    try {
      if (store) {
        const data = await store.get("site", { type: "json" });
        if (data && data.vehicles) {
          return json(200, { ok: true, source: "server", data });
        }
      }
      return json(200, { ok: true, source: "empty", data: null });
    } catch (e) {
      return json(500, { ok: false, error: String(e.message || e) });
    }
  }

  // POST — сохранить
  if (event.httpMethod === "POST") {
    try {
      if (!store) {
        return json(500, {
          ok: false,
          error: "Netlify Blobs недоступны. Убедитесь, что сайт задеплоен на Netlify.",
        });
      }

      let payload;
      try {
        payload = JSON.parse(event.body || "{}");
      } catch (e) {
        return json(400, { ok: false, error: "Некорректный JSON" });
      }

      const { password, data } = payload;
      if (!data || !Array.isArray(data.vehicles)) {
        return json(400, { ok: false, error: "Нужен объект data с массивом vehicles" });
      }

      // Пароль: из уже сохранённых настроек, иначе из присланных, иначе дефолт
      let expected = DEFAULT_PASSWORD;
      try {
        const existing = await store.get("site", { type: "json" });
        if (existing && existing.settings && existing.settings.adminPassword) {
          expected = existing.settings.adminPassword;
        } else if (data.settings && data.settings.adminPassword) {
          expected = data.settings.adminPassword;
        }
      } catch (e) {}

      if (!password || password !== expected) {
        return json(403, { ok: false, error: "Неверный пароль" });
      }

      // Не храним пароль отдельно от settings — уже внутри data.settings
      await store.setJSON("site", data);

      return json(200, { ok: true, message: "Сохранено на сервере" });
    } catch (e) {
      return json(500, { ok: false, error: String(e.message || e) });
    }
  }

  return json(405, { ok: false, error: "Method not allowed" });
};
