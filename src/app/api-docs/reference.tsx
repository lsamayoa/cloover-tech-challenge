"use client";

import { ApiReferenceReact } from "@scalar/api-reference-react";
import "@scalar/api-reference-react/style.css";

export function Reference() {
  return <ApiReferenceReact configuration={{
    url: "/api/openapi",
    forceDarkModeState: "light",
    showDeveloperTools: "never",
    hideClientButton: true,
    agent: { disabled: true },
    persistAuth: false,
  }} />;
}
