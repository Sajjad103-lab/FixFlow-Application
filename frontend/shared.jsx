import React, { useEffect, useState, createContext } from "react";
import { Wrench } from "lucide-react";

export const Session = createContext(null);
export const label = (s) =>
  s[0] + s.slice(1).toLowerCase().replaceAll("_", " ");
export const date = (s) =>
  new Date(s).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
export const priorities = ["LOW", "MEDIUM", "HIGH"];

export async function api(path, body, method = body ? "POST" : "GET") {
  const token = sessionStorage.getItem("fixflow");
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      ...(body && { "Content-Type": "application/json" }),
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(body),
  });
  if (
    response.status === 401 &&
    token &&
    sessionStorage.getItem("fixflow") === token
  ) {
    sessionStorage.removeItem("fixflow");
    location.reload();
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success)
    throw Error(
      [
        result?.message ||
          "Could not connect to FixFlow. Check the API and try again.",
      ]
        .flat()
        .join(" · "),
    );
  return result.data;
}

export function Load({ paths, children }) {
  const [state, set] = useState({});
  const [version, reload] = useState(0);
  const key = JSON.stringify(paths) + version;
  useEffect(() => {
    let live = true;
    Promise.all(paths.map((p) => api(p)))
      .then((data) => live && set({ key, data }))
      .catch((error) => live && set({ key, error }));
    return () => {
      live = false;
    };
  }, [key]);
  const refresh = () => reload((v) => v + 1);
  if (state.key !== key) return <p role="status">Loading…</p>;
  if (state.error)
    return (
      <div role="alert">
        {state.error.message} <button onClick={refresh}>Retry</button>
      </div>
    );
  return children(...state.data, refresh);
}

export function Form({ save, children, submit, confirmText }) {
  const [busy, pending] = useState(false);
  const [error, setError] = useState("");
  async function send(e) {
    e.preventDefault();
    if (busy || (confirmText && !window.confirm(confirmText))) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    for (const key of ["categoryId", "rating", "technicianId"])
      if (key in data) data[key] = Number(data[key]);
    if (!data.comment?.trim()) delete data.comment;
    pending(true);
    setError("");
    try {
      await save(data);
    } catch (err) {
      setError(err.message);
    } finally {
      pending(false);
    }
  }
  return (
    <form onSubmit={send}>
      {children}
      {error && <div role="alert">{error}</div>}
      <button className={confirmText ? "danger" : "primary"} disabled={busy}>
        {busy ? "Saving…" : submit}
      </button>
    </form>
  );
}

export function Field({ name, title, options, area, ...props }) {
  const Tag = options ? "select" : area ? "textarea" : "input";
  return (
    <label>
      {title}
      <Tag required name={name} {...props}>
        {options?.map((item) => {
          const [value, text] = Array.isArray(item)
            ? item
            : [item, label(item)];
          return (
            <option key={value} value={value}>
              {text}
            </option>
          );
        })}
      </Tag>
    </label>
  );
}

export function Brand() {
  return (
    <strong className="brand">
      <i>
        <Wrench size={22} />
      </i>
      FixFlow
    </strong>
  );
}
