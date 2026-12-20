import React, { useState, useContext } from "react";
import { createRoot } from "react-dom/client";
import {
  HashRouter,
  Routes,
  Route,
  Link,
  NavLink,
  Navigate,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  LayoutDashboard,
  ListChecks,
  Users,
  Tags,
  LogOut,
  Plus,
  ChevronRight,
  Building2,
  ArrowRight,
} from "lucide-react";
import {
  Session,
  api,
  Load,
  Form,
  Field,
  Brand,
  label,
  date,
  priorities,
} from "./shared";
import { Details, Editor, Team } from "./requests";
import "./style.css";

function Auth({ register, onLogin }) {
  const navigate = useNavigate();
  async function login({ email, password, fullName }) {
    if (register) await api("auth/register", { email, password, fullName });
    const { accessToken } = await api("auth/login", { email, password });
    sessionStorage.setItem("fixflow", accessToken);
    navigate("/", { replace: true });
    onLogin(true);
  }
  return (
    <main className="auth">
      <section>
        <Brand />
        <div>
          <span className="eyebrow">CAMPUS MAINTENANCE</span>
          <h1>
            From first report
            <br />
            to final <em>fix.</em>
          </h1>
          <p>
            Report a problem, follow repairs and stay in touch with your campus
            maintenance team.
          </p>
        </div>
        <Building2 className="building" strokeWidth={0.65} />
      </section>
      <article>
        <h1>{register ? "Create an account" : "Welcome back"}</h1>
        <p>
          {register
            ? "Register as a campus requester."
            : "Sign in to your FixFlow workspace."}
        </p>
        <Form
          save={login}
          submit={
            <>
              {register ? "Create account" : "Sign in"} <ArrowRight size={17} />
            </>
          }
        >
          {register && (
            <Field
              name="fullName"
              title="Full name"
              minLength={3}
              maxLength={80}
            />
          )}
          <Field
            name="email"
            title="Email address"
            type="email"
            placeholder="you@campus.edu"
          />
          <Field
            name="password"
            title="Password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={register ? 8 : 1}
            placeholder={
              register
                ? "8+ characters with a letter and number"
                : "Enter your password"
            }
          />
        </Form>
        <p>
          {register ? "Already registered?" : "New to FixFlow?"}{" "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </article>
    </main>
  );
}

const statuses = [
  "OPEN",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
  "CANCELLED",
];
function Queue({ home }) {
  const { role, fullName } = useContext(Session);
  const [params, set] = useSearchParams();
  const query = home ? "limit=5" : params.toString();
  function filter(data) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(data))
      value ? next.set(key, value) : next.delete(key);
    set(next);
  }
  return (
    <>
      <header>
        <div>
          <small>{home ? "Overview" : "Work queue"}</small>
          <h1>{home ? "Hello, " + fullName.split(" ")[0] : "Requests"}</h1>
        </div>
        {role === "REQUESTER" && (
          <Link className="primary" to="/new">
            <Plus size={18} />
            New request
          </Link>
        )}
      </header>
      {home && (
        <Load paths={["dashboard"]}>
          {(board) => (
            <>
              {board.currentWorkload && (
                <p>
                  {board.currentWorkload.activeJobs} of{" "}
                  {board.currentWorkload.capacity} active job slots filled
                </p>
              )}
              <div className="stats">
                {statuses.map((s) => (
                  <Link key={s} to={"/requests?status=" + s}>
                    <span className={s}>{label(s)}</span>
                    <b>{board.countsByStatus[s]}</b>
                  </Link>
                ))}
              </div>
            </>
          )}
        </Load>
      )}
      <article>
        {home ? (
          <header>
            <h2>Recent requests</h2>
            <Link to="/requests">View all →</Link>
          </header>
        ) : (
          <Load paths={["categories"]}>
            {(cats) => (
              <form
                className="filters"
                key={query}
                onSubmit={(e) => {
                  e.preventDefault();
                  filter(Object.fromEntries(new FormData(e.currentTarget)));
                }}
              >
                <input
                  aria-label="Search"
                  name="search"
                  maxLength={100}
                  placeholder="Search requests"
                  defaultValue={params.get("search") || ""}
                />
                {[
                  ["status", statuses],
                  ["priority", priorities],
                  ["categoryId", cats],
                ].map(([name, list]) => (
                  <select
                    key={name}
                    aria-label={name}
                    name={name}
                    defaultValue={params.get(name) || ""}
                  >
                    <option value="">
                      {name === "categoryId"
                        ? "All categories"
                        : name === "priority"
                          ? "All priorities"
                          : "All statuses"}
                    </option>
                    {list.map((v) => (
                      <option key={v.id ?? v} value={v.id ?? v}>
                        {v.name ?? label(v)}
                      </option>
                    ))}
                  </select>
                ))}
                <button className="primary">Apply</button>
                <Link to="/requests">Reset</Link>
              </form>
            )}
          </Load>
        )}
        <Load paths={["requests?" + query]}>
          {({ items, pagination: p }) => (
            <>
              {items.map((r) => (
                <Link className="row" key={r.id} to={"/requests/" + r.id}>
                  <small>#{r.id}</small>
                  <div>
                    <b>{r.title}</b>
                    <small>
                      {r.building} · {r.room} · {date(r.createdAt)}
                    </small>
                  </div>
                  <small className={r.priority}>{label(r.priority)}</small>
                  <span className={r.status}>{label(r.status)}</span>
                  <ChevronRight size={16} />
                </Link>
              ))}
              {!items.length && <p>No requests to display.</p>}
              {!home && (
                <footer>
                  <button
                    disabled={p.page <= 1}
                    onClick={() => filter({ page: p.page - 1 })}
                  >
                    Previous
                  </button>
                  {p.totalItems} requests · Page {p.page}
                  <button
                    disabled={p.page >= p.totalPages}
                    onClick={() => filter({ page: p.page + 1 })}
                  >
                    Next
                  </button>
                </footer>
              )}
            </>
          )}
        </Load>
      </article>
    </>
  );
}

function Workspace({ user, logout }) {
  const dispatch = user.role === "DISPATCHER";
  return (
    <Session.Provider value={user}>
      <aside>
        <Brand />
        <nav>
          <NavLink to="/">
            <LayoutDashboard />
            Dashboard
          </NavLink>
          <NavLink to="/requests">
            <ListChecks />
            Requests
          </NavLink>
          {dispatch && (
            <>
              <NavLink to="/team">
                <Users />
                Technicians
              </NavLink>
              <NavLink to="/categories">
                <Tags />
                Categories
              </NavLink>
            </>
          )}
        </nav>
        <div className="profile">
          <div>
            {user.fullName}
            <small>{label(user.role)}</small>
          </div>
          <button aria-label="Sign out" title="Sign out" onClick={logout}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <main className="workspace">
        <Routes>
          <Route path="/" element={<Queue home />} />
          <Route path="/requests" element={<Queue />} />
          <Route path="/requests/:id" element={<Details />} />
          {user.role === "REQUESTER" && (
            <Route
              path="/new"
              element={
                <Load paths={["categories"]}>
                  {(cats) => <Editor cats={cats} />}
                </Load>
              }
            />
          )}
          {dispatch && (
            <>
              <Route path="/team" element={<Team />} />
              <Route path="/categories" element={<Team categories />} />
            </>
          )}
          <Route path="*" element={<Navigate replace to="/" />} />
        </Routes>
      </main>
    </Session.Provider>
  );
}

function App() {
  const [active, set] = useState(!!sessionStorage.getItem("fixflow"));
  if (!active)
    return (
      <Routes>
        <Route
          path="/register"
          element={<Auth key="register" register onLogin={set} />}
        />
        <Route path="*" element={<Auth key="login" onLogin={set} />} />
      </Routes>
    );
  return (
    <Load paths={["users/me"]}>
      {(user) => (
        <Workspace
          user={user}
          logout={() => {
            sessionStorage.removeItem("fixflow");
            location.hash = "/login";
            set(false);
          }}
        />
      )}
    </Load>
  );
}
createRoot(document.getElementById("root")).render(
  <HashRouter>
    <App />
  </HashRouter>,
);
