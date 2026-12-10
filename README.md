# Programa de Diseño Gráfico UAC

**Ver la página:** https://mariamonicamadridpalomo2-max.github.io/sitio-pdg/

Sitio del Programa de Diseño Gráfico de la Universidad Autónoma del Caribe: plan de estudios, docentes, eventos, preguntas frecuentes y Asistente PDG. *No es el sitio oficial.*

## Cómo está publicado

- **GitHub Pages** muestra la página (rama `main`, carpeta raíz). Allí el asistente responde con la información del sitio.
- **Para que la IA (Claude) responda en la web** hace falta además un servidor. GitHub Pages no puede; Vercel sí, importando este mismo repositorio.

## Activar la IA con Vercel

1. En platform.claude.com (la consola de Claude): carga saldo, pon un **límite de gasto mensual** y crea una clave en **API keys**. No la pegues en ningún archivo, ni en GitHub, ni en un chat.
2. En vercel.com: **Continue with GitHub** → **Add New → Project** → importa `sitio-pdg`.
3. En **Environment Variables**: nombre `ANTHROPIC_API_KEY`, valor tu clave. Pulsa **Deploy**.
4. Dominio propio: **Settings → Domains** en Vercel.

| Modelo | Costo aproximado por pregunta |
|---|---|
| Claude Opus 5.5 (el que viene puesto) | entre 2 y 11 centavos de dólar |
| Claude Haiku 5.5 (variable `CLAUDE_MODEL` = `claude-haiku-5-5`) | menos de medio centavo |

Sin clave o sin saldo, el asistente sigue respondiendo con la información del sitio.

## Para tener presente

- Lo que sabe la IA está en `lib/base.js`. Si cambia la información de la página, hay que actualizar también ese archivo.
- El formulario todavía no envía solicitudes a ningún correo ni servicio.
- La página pide a los buscadores que no la indexen (`<meta name="robots" content="noindex">`).
