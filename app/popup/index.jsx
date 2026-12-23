// ── Theme init (blocks FOUC: must execute before React mount) ──────────────
import '../profiles/boot'; // must be first
import "../themeInit";
import "../App.css";
import "../styles/main.scss";
import { createRoot } from "react-dom/client";
import { PopupApp } from "./PopupApp";
import { loadGoogleSans } from "../utilities/loadFontCss";
import "../styles/_popup.scss";

// Google Sans from Google Fonts, added from JS so it never blocks first paint.
loadGoogleSans();

const root = createRoot(document.getElementById("popup-root"));
root.render(<PopupApp />);
