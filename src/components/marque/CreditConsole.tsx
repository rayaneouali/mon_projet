"use client";

import { useEffect } from "react";
import { STUDIO } from "./RaynStudio";
import { NOM_APPLI } from "./Logo";

let dejaSigne = false;

/** Un petit mot pour les curieux qui ouvrent la console du navigateur. */
export function CreditConsole() {
  useEffect(() => {
    if (dejaSigne) return;
    dejaSigne = true;
    console.log(
      `%c${NOM_APPLI}%c\ndesigned by ${STUDIO}`,
      "font: 750 26px/1.2 'Inter Variable', sans-serif; letter-spacing: 0.12em; color: #fff; background: linear-gradient(90deg,#a084ff,#15846e); -webkit-background-clip: text; color: transparent;",
      "font: 600 10px/2 'Inter Variable', sans-serif; letter-spacing: 0.3em; text-transform: uppercase; color: #9a9a9a;",
    );
  }, []);
  return null;
}
