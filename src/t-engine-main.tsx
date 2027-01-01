import React from "react";
import { createRoot } from "react-dom/client";
import { T_EngineStudio } from "./engines/audio/T_EngineStudio";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><T_EngineStudio /></React.StrictMode>
);
