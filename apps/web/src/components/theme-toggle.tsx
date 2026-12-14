"use client";

import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { THEME_COOKIE, type Theme } from "@/lib/i18n/shared";

// Alterna tema claro/escuro com knob deslizante (estilo switch dia/noite).
// Persiste em cookie (SSR sem flash) e aplica no <html data-theme>.
export function ThemeToggle({ theme }: { theme: Theme }) {
  const [current, setCurrent] = useState(theme);
  const next: Theme = current === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={current === "dark"}
      className={`theme-toggle${current === "dark" ? " is-dark" : ""}`}
      aria-label={next === "light" ? "Light theme / Tema claro" : "Dark theme / Tema escuro"}
      title={next === "light" ? "Tema claro" : "Tema escuro"}
      onClick={() => {
        document.cookie = `${THEME_COOKIE}=${next};path=/;max-age=31536000;samesite=lax`;
        document.documentElement.dataset.theme = next;
        setCurrent(next);
      }}
    >
      <span className="theme-toggle-track" aria-hidden="true">
        <Sun size={11} className="theme-toggle-sun" />
        <Moon size={11} className="theme-toggle-moon" />
        <span className="theme-toggle-knob">
          {current === "dark" ? <Moon size={11} /> : <Sun size={11} />}
        </span>
      </span>
    </button>
  );
}
