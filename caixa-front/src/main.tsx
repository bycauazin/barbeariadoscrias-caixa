import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { LoadingScreen } from "./components/layout/LoadingScreen";
import { startPwa } from "./lib/pwa";
import "./index.css";

startPwa();

// ?carregando keeps the loading screen on, to look at it (any page, e.g. /login?carregando).
const holdLoading = new URLSearchParams(window.location.search).has("carregando");

// index.html always has #root.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {holdLoading ? (
      <LoadingScreen />
    ) : (
      <App />
    )}
  </StrictMode>,
);
