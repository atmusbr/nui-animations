/**
 * Mock de ambiente NUI para desenvolver o painel de animações no navegador.
 * Todo o módulo é removido do bundle de produção.
 */
import isBrowser from "@utils/isBrowser";

if (import.meta.env.DEV && isBrowser()) {
  const THEME_URL = "https://cdn.atmus.dev.br/theme.json";
  const BACKGROUND_URL = "https://cdn.atmus.dev.br/background-blur.jpg";
  const FAVICON_URL = "https://cdn.atmus.dev.br/favicon.png";

  if (typeof window.GetParentResourceName !== "function") {
    window.GetParentResourceName = () => "animations";
  }

  const realFetch = window.fetch.bind(window);
  let themeCache = null;
  let binds = {
    1: "Acenar",
    2: "Cruzar os braços",
    4: "Sentar",
  };

  const animations = {
    Acenar: { Category: "Social" },
    Aplaudir: { Category: "Social" },
    "Cruzar os braços": { Category: "Posturas" },
    "Deitar de costas": { Category: "Posturas" },
    Dançar: { Category: "Danças" },
    "Dançar devagar": { Category: "Danças" },
    "Fazer continência": { Category: "Social" },
    "Mexer no celular": { Category: "Objetos" },
    "Segurar café": { Category: "Objetos" },
    Sentar: { Category: "Posturas" },
  };

  const getTheme = async () => {
    if (themeCache) return themeCache;
    try {
      const response = await realFetch(THEME_URL);
      themeCache = await response.json();
    } catch (error) {
      console.warn("[mock] falha ao buscar theme.json, usando defaults", error);
      themeCache = {};
    }
    return themeCache;
  };

  const callbacks = {
    Theme: () => getTheme(),
    Ready: () => ({}),
    Close: (body) => {
      console.log("[mock] Close", body);
      return {};
    },
    Use: (body) => {
      console.log("[mock] Use", body.Name);
      return {};
    },
    SetBind: (body) => {
      binds = { ...binds };
      if (body.Name) binds[body.Slot] = body.Name;
      else delete binds[body.Slot];
      return binds;
    },
    ToggleFocus: () => {
      window.nui.send("Focus", { Locked: false });
      return {};
    },
  };

  window.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : (input?.url ?? "");
    const match = /^https?:\/\/(?:animations|vrp|nui-fallback)\/(.+)$/.exec(
      url,
    );
    if (!match) return realFetch(input, init);

    const method = match[1];
    let body = {};
    try {
      if (init?.body) body = JSON.parse(init.body);
    } catch {
      /* Corpo não JSON: mantém objeto vazio. */
    }
    const handler = callbacks[method];
    const data = handler ? await handler(body) : {};
    return new Response(JSON.stringify(data ?? {}), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const applyAssets = () => {
    let icon = document.querySelector("link[rel~='icon']");
    if (!icon) {
      icon = document.createElement("link");
      icon.rel = "icon";
      document.head.appendChild(icon);
    }
    icon.href = FAVICON_URL;

    const style = document.body.style;
    style.backgroundImage = `url("${BACKGROUND_URL}")`;
    style.backgroundSize = "cover";
    style.backgroundPosition = "center";
    style.backgroundRepeat = "no-repeat";
  };
  if (document.body) applyAssets();
  else document.addEventListener("DOMContentLoaded", applyAssets);

  const send = (Action, Payload) =>
    window.postMessage({ Action, Payload }, "*");

  window.nui = {
    send,
    open: () =>
      send("Open", {
        Animations: animations,
        Binds: binds,
        Preload: false,
      }),
    focus: (locked = true) => send("Focus", { Locked: locked }),
    close: () =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })),
  };

  setTimeout(() => {
    window.nui.open();
    console.log(
      [
        "%c[mock] Helpers de teste (window.nui):",
        "  nui.open()",
        "  nui.focus(true)",
        "  nui.focus(false)",
        "  nui.send('Open', { Animations, Binds, Preload: false })",
      ].join("\n"),
      "font-weight:bold",
    );
  }, 50);
}
