"use client";

import { useEffect } from "react";
import { AUTEUR } from "./Signature";

let dejaSigne = false;

/** Un petit mot pour les curieux qui ouvrent la console du navigateur. */
export function SignatureConsole() {
  useEffect(() => {
    if (dejaSigne) return;
    dejaSigne = true;
    console.log(
      `%cAgenda%c\ndesigned by ${AUTEUR}`,
      "font: 300 28px/1.2 'Inter Variable', sans-serif; letter-spacing: -0.03em; color: #fff; background: linear-gradient(90deg,#a084ff,#15846e); -webkit-background-clip: text; color: transparent;",
      "font: 600 10px/2 'Inter Variable', sans-serif; letter-spacing: 0.3em; text-transform: uppercase; color: #9a9a9a;",
    );
  }, []);
  return null;
}
