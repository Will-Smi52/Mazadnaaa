"use client";

import { useEffect, useState } from "react";
import { Moon, Sun, Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";

type ThemeChoice = "system" | "light" | "dark";

function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = choice === "dark" || (choice === "system" && prefersDark);
  root.classList.toggle("dark", isDark);
  document.cookie = `mazadna_theme=${choice};path=/;max-age=31536000;SameSite=Lax`;
}

export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>("dark");

  useEffect(() => {
    const match = document.cookie.match(/(?:^|; )mazadna_theme=(system|light|dark)/);
    const initial = (match?.[1] as ThemeChoice | undefined) ?? "dark";
    setChoice(initial);
    applyTheme(initial);
  }, []);

  const cycle = () => {
    const order: ThemeChoice[] = ["dark", "light", "system"];
    const next = order[(order.indexOf(choice) + 1) % order.length] ?? "dark";
    setChoice(next);
    applyTheme(next);
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={cycle}
      aria-label="Toggle theme"
      title={choice}
    >
      {choice === "light" ? (
        <Sun className="h-5 w-5" />
      ) : choice === "dark" ? (
        <Moon className="h-5 w-5" />
      ) : (
        <Monitor className="h-5 w-5" />
      )}
    </Button>
  );
}
