import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

window.onerror = (msg, src, line, col, err) => {
  document.body.innerHTML = `<pre style="color:#ff6e9d;padding:20px;white-space:pre-wrap;font-size:14px;">CRASH:\n${msg}\n${err?.stack || ""}</pre>`;
};

window.onunhandledrejection = (e) => {
  document.body.innerHTML = `<pre style="color:#ff6e9d;padding:20px;white-space:pre-wrap;font-size:14px;">PROMISE CRASH:\n${e.reason?.stack || e.reason}</pre>`;
};

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode><App /></React.StrictMode>
);
