// Asistente PDG en la web: recibe la conversación y le pide la respuesta a Claude.
// La clave vive solo en la variable de entorno ANTHROPIC_API_KEY del hosting: nunca llega al navegador ni al repositorio.
import Anthropic from "@anthropic-ai/sdk";
import BASE from "../lib/base.js";

// El modelo se puede cambiar sin tocar el código con la variable CLAUDE_MODEL (p. ej. claude-haiku-5-5, mucho más barato).
const MODELO = process.env.CLAUDE_MODEL || "claude-opus-5-5";
// Si el filtro de seguridad rechaza una pregunta, la API reintenta con otro modelo (solo los Opus 5 admiten este respaldo).
const RESPALDO = /^claude-opus-5/.test(MODELO) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {};

// Freno básico contra abusos: 30 preguntas cada 5 minutos por dirección. El tope real de gasto se pone en la consola de Claude.
const usos = new Map();
function demasiadas(ip) {
  const ahora = Date.now(), lista = (usos.get(ip) || []).filter(t => ahora - t < 300000);
  lista.push(ahora); usos.set(ip, lista);
  if (usos.size > 5000) usos.clear();
  return lista.length > 30;
}

// Solo la propia página puede preguntar (no otros sitios web).
function mismoSitio(req) {
  if (req.headers.get("sec-fetch-site") === "same-origin") return true;
  try { return new URL(req.headers.get("origin")).host === req.headers.get("host"); } catch { return false; }
}

// De lo que manda el navegador se toman los últimos 10 turnos, empezando y terminando en la persona, con tamaño limitado.
function leerTurnos(datos) {
  if (!datos || !Array.isArray(datos.turnos)) return null;
  const turnos = datos.turnos.slice(-10);
  while (turnos.length && turnos[0]?.role !== "user") turnos.shift();
  const bien = turnos.every(t => (t?.role === "user" || t?.role === "assistant") && typeof t.content === "string" && t.content.trim());
  if (!bien || turnos.at(-1)?.role !== "user") return null;
  return turnos.map(t => ({ role: t.role, content: t.content.slice(0, t.role === "user" ? 1000 : 8000) }));
}

const error = (status, e) => new Response(JSON.stringify({ e }), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// El detalle del fallo queda en el registro del hosting; a la página solo le llega un código.
function codigo(err) {
  console.error("Asistente PDG:", err?.status ?? "", err?.message ?? err);
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return "sin_clave";
  // Sin crédito en la cuenta la página no muestra ningún error: responde el sitio, igual que cuando no hay clave.
  if (err?.status === 402 || /credit balance is too low/i.test(err?.message ?? "")) return "sin_clave";
  if (err instanceof Anthropic.RateLimitError) return "rate_limited";
  return "upstream";
}

export default {
  async fetch(request) {
    if (request.method !== "POST") return error(405, "metodo");
    if (!mismoSitio(request)) return error(403, "origen");
    if (!process.env.ANTHROPIC_API_KEY) return error(503, "sin_clave");
    if (demasiadas((request.headers.get("x-forwarded-for") || "").split(",")[0].trim())) return error(429, "rate_limited");
    const turnos = leerTurnos(await request.json().catch(() => null));
    if (!turnos) return error(400, "pedido");

    const flujo = new Anthropic().beta.messages.stream({
      model: MODELO,
      max_tokens: 4000,
      // la base de conocimiento es siempre la misma: queda en caché y las preguntas seguidas cuestan menos
      system: [{ type: "text", text: BASE, cache_control: { type: "ephemeral" } }],
      messages: turnos,
      output_config: { effort: "low" },
      ...RESPALDO,
    });

    // La respuesta sale por líneas: {t: trozo de texto}, y al final {fin: true} o {e: código de error}.
    const enc = new TextEncoder();
    const cuerpo = new ReadableStream({
      async start(control) {
        const linea = o => { try { control.enqueue(enc.encode(JSON.stringify(o) + "\n")); } catch {} };
        flujo.on("text", t => linea({ t }));
        try {
          const final = await flujo.finalMessage();
          linea(final.stop_reason === "refusal" ? { e: "refused" } : { fin: true });
        } catch (err) {
          linea({ e: codigo(err) });
        }
        try { control.close(); } catch {}
      },
      cancel() { flujo.abort(); },
    });
    return new Response(cuerpo, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
  },
};
