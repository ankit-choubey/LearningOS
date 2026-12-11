import {
  useEffect,
  useState,
  useCallback,
  useRef,
  Component,
  type ReactNode,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useRegisterSW } from "virtual:pwa-register/react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  CircleHelp,
  LogIn,
  Home,
  Leaf,
  Library,
  Menu,
  Pause,
  Play,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Target,
  WifiOff,
  X,
} from "lucide-react";
import { supabase } from "./storage/supabase";
import { db, LOCAL_OWNER, readWorkspace } from "./storage/db";
import { emptyWorkspace, defaultProfile, type Records } from "./core/schema";
import { synchronize } from "./storage/sync";
import {
  initialize,
  elapsed,
  toggleSession,
  abandonSession,
  completeGenericSession,
} from "./storage/services";
import { today } from "./core/time";
import { Button, Field, Modal, formValues } from "./components/ui";
import {
  AttemptForm,
  AvailabilityForm,
  CaptureForm,
  EventForm,
  GoalForm,
  ImportForm,
  NoteForm,
  TaskForm,
  type Run,
} from "./modules/forms";
import {
  AnalyticsScreen,
  AssistantScreen,
  CalendarScreen,
  GoalsScreen,
  LearningScreen,
  LibraryScreen,
  SettingsScreen,
  TodayScreen,
  type DialogKind,
  type Editable,
} from "./modules/screens";
const navigation = [
  { name: "Today", icon: Home },
  { name: "Calendar", icon: CalendarDays },
  { name: "Learning", icon: BookOpen },
  { name: "Library", icon: Library },
  { name: "Assistant", icon: Sparkles },
];
const secondary = [
  { name: "Goals", icon: Target },
  { name: "Analytics", icon: ChartNoAxesCombined },
  { name: "Settings", icon: Settings2 },
];
export default function App() {
  const [owner, setOwner] = useState<string | null>(
      supabase ? null : LOCAL_OWNER,
    ),
    [authReady, setAuthReady] = useState(!supabase),
    [authError, setAuthError] = useState("");
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data, error }) => {
      setOwner(data.session?.user.id ?? null);
      setAuthReady(true);
      if (error) setAuthError(error.message);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) =>
      setOwner(session?.user.id ?? null),
    );
    return () => subscription.unsubscribe();
  }, []);
  if (!authReady)
    return (
      <div className="loading-screen">
        <Leaf />
        Opening your workspace…
      </div>
    );
  if (!owner)
    return <Login error={authError} local={() => setOwner(LOCAL_OWNER)} />;
  return (
    <WorkspaceApp
      key={owner}
      owner={owner}
      signOut={async () => {
        if (supabase) {
          await supabase.auth.signOut();
          setOwner(null);
        }
      }}
    />
  );
}
function Login({ error, local }: { error: string; local: () => void }) {
  const [notice, setNotice] = useState(error);
  return (
    <div className="login-layout">
      <div className="login-art">
        <div className="brand">
          <span className="brand-mark">
            <Leaf size={22} />
          </span>
          LearningOS
        </div>
        <div>
          <span className="eyebrow">A HOME FOR YOUR PROGRESS</span>
          <h1>
            Less keeping track.
            <br />
            More moving forward.
          </h1>
          <p>
            Your goals, learning, and next useful action — together in one calm
            workspace.
          </p>
        </div>
        <span>Independent learning. Connected thinking.</span>
      </div>
      <main className="login-form">
        <span className="eyebrow">WELCOME BACK</span>
        <h2>Make room for progress.</h2>
        <p>Keep your records connected across devices.</p>
        <Button
          onClick={async () => {
            const { error } = await supabase!.auth.signInWithOAuth({
              provider: "github",
              options: { redirectTo: window.location.origin },
            });
            if (error) setNotice(error.message);
          }}
        >
          <LogIn size={17} />
          Continue with GitHub
        </Button>
        <p className="auth-alternative">Or use an email sign-in link</p>
        <form
          onSubmit={async (e) => {
            const v = formValues(e);
            const { error } = await supabase!.auth.signInWithOtp({
              email: v.email,
              options: { emailRedirectTo: window.location.origin },
            });
            setNotice(
              error
                ? error.message
                : "Check your email for a secure sign-in link. Open it in this browser.",
            );
          }}
        >
          <Field label="Email address">
            <input
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
            />
          </Field>
          <Button type="submit">
            Send sign-in link <ArrowRight size={16} />
          </Button>
        </form>
        {notice && <p role="status">{notice}</p>}
        <Button variant="ghost" onClick={local}>
          Use a separate local workspace
        </Button>
        <small>
          Local workspace records stay in this browser and do not sync.
        </small>
      </main>
    </div>
  );
}
function WorkspaceApp({
  owner,
  signOut,
}: {
  owner: string;
  signOut: () => void;
}) {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  const [page, setPage] = useState("Today"),
    [dialog, setDialog] = useState<DialogKind>(null),
    [editing, setEditing] = useState<Editable | null>(null),
    [menu, setMenu] = useState(false),
    [online, setOnline] = useState(navigator.onLine),
    [toast, setToast] = useState<{ text: string; error: boolean } | null>(null),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<{
      problem: Records["problems"];
      review: boolean;
      session?: Records["sessions"];
      task?: Records["tasks"];
    } | null>(null),
    [generic, setGeneric] = useState(false),
    [tick, setTick] = useState(Date.now()),
    [syncState, setSyncState] = useState("Not synchronized");
  const recoveries =
    useLiveQuery(
      () => db.recoveries.where("owner").equals(owner).toArray(),
      [owner],
    ) ?? [];
  const data = useLiveQuery(() => readWorkspace(owner), [owner]),
    operations =
      useLiveQuery(
        () => db.operations.where("owner").equals(owner).toArray(),
        [owner],
      ) ?? [];
  const ws = data ?? emptyWorkspace(),
    profile = ws.profiles[0] ?? defaultProfile(owner);
  const saving = useRef(false);
  const run: Run = useCallback(async (op, message) => {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    try {
      await op();
      if (message) setToast({ text: message, error: false });
      return true;
    } catch (e) {
      setToast({
        text:
          e instanceof Error
            ? e.message
            : "Something went wrong. Your saved work is preserved.",
        error: true,
      });
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    let stopped = false;
    async function setup() {
      try {
        if (owner !== LOCAL_OWNER) {
          await synchronize(owner);
          if (!stopped) setSyncState("Synced with PostgreSQL");
        }
        await initialize(owner);
      } catch (e) {
        if (!stopped) setToast({ text: (e as Error).message, error: true });
      }
    }
    void setup();
    return () => {
      stopped = true;
    };
  }, [owner]);
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);
  useEffect(() => {
    if (owner === LOCAL_OWNER || !online) return;
    const sync = () => {
      void synchronize(owner)
        .then(() => setSyncState("Synced with PostgreSQL"))
        .catch((e) => setSyncState((e as Error).message));
    };
    const timer = setTimeout(sync, 1500);
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") sync();
    }, 30000);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, [owner, online, operations.length]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.error ? 15000 : 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  const active = ws.sessions.find(
      (s) => s.status === "running" || s.status === "paused",
    ),
    activeTask = ws.tasks.find((t) => t.id === active?.task_id);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  const navigate = (p: string) => {
    setPage(p);
    setMenu(false);
    window.scrollTo(0, 0);
  };
  const props = {
    owner,
    ws,
    profile,
    run,
    open: (kind: DialogKind) => {
      setEditing(null);
      setDialog(kind);
    },
    edit: (value: Editable) => {
      setEditing(value);
      setDialog(value.kind);
    },
    navigate,
    attempt: (problem: Records["problems"], review = false) =>
      setSelected({ problem, review }),
  };
  const pageViews: Record<string, ReactNode> = {
    Today: <TodayScreen {...props} />,
    Calendar: <CalendarScreen {...props} />,
    Learning: <LearningScreen {...props} />,
    Library: <LibraryScreen {...props} />,
    Assistant: <AssistantScreen {...props} />,
    Goals: <GoalsScreen {...props} />,
    Analytics: <AnalyticsScreen {...props} />,
    Settings: (
      <SettingsScreen
        {...props}
        operations={operations}
        recoveries={recoveries}
        signOut={signOut}
      />
    ),
  };
  const titles: Record<string, string> = {
    goal: "A goal worth working toward",
    task: "Make the next step concrete",
    capture: "Capture now. Make sense of it later.",
    note: "Add to your knowledge library",
    import: "Bring your questions together",
    availability: "A rhythm that works for you",
    event: "Protect a commitment",
  };
  const close = () => {
      setDialog(null);
      setEditing(null);
    },
    formProps = { owner, ws, profile, run, close };
  return (
    <div className="app-layout">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {menu && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={`sidebar ${menu ? "open" : ""}`}>
        <button className="brand" onClick={() => navigate("Today")}>
          <span className="brand-mark">
            <Leaf size={21} />
          </span>
          Learning<span className="brand-light">OS</span>
        </button>
        <div className="workspace-label">
          <span className="workspace-avatar">
            {profile.name[0].toUpperCase()}
          </span>
          <div>
            <strong>Personal workspace</strong>
            <small>
              {owner === LOCAL_OWNER
                ? "Local · on this device"
                : "Your learning space"}
            </small>
          </div>
          <span className="workspace-chevron">⌄</span>
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav aria-label="Primary navigation">
          {navigation.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={page === name ? "active" : ""}
              onClick={() => navigate(name)}
            >
              <Icon size={18} />
              {name}
              {name === "Learning" &&
                ws.review_schedules.some(
                  (r) =>
                    r.status === "pending" &&
                    r.due_date <= today(profile.timezone),
                ) && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="nav-caption secondary-caption">YOUR SYSTEM</div>
        <nav aria-label="Secondary navigation">
          {secondary.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={page === name ? "active" : ""}
              onClick={() => navigate(name)}
            >
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="tiny-sprout">✳</span>
            <strong>Small steps. Lasting growth.</strong>
            <p>
              Build a little understanding
              <br />
              every day.
            </p>
          </div>
          <button className="help-button" onClick={() => navigate("Settings")}>
            <CircleHelp size={17} />
            Your data & settings
            <ArrowRight size={14} />
          </button>
          <div className="sidebar-profile">
            <span className="profile-avatar">{profile.name[0]}</span>
            <div>
              <strong>{profile.name}</strong>
              <small>Personal learning space</small>
            </div>
            <Settings2 size={16} />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMenu(true)}
            >
              <Menu size={20} />
            </button>
            <span>My workspace</span>
            <span className="breadcrumb-separator">/</span>
            <strong>{page}</strong>
          </div>
          <div className="topbar-actions">
            <span className="topbar-date">
              {new Intl.DateTimeFormat("en-IN", {
                timeZone: profile.timezone,
                weekday: "short",
                day: "numeric",
                month: "short",
              }).format(new Date())}
            </span>
            <button
              className="icon-button"
              aria-label="Search library"
              onClick={() => navigate("Library")}
            >
              <Search size={18} />
            </button>
            <span className="topbar-divider" />
            <Button variant="secondary" onClick={() => setDialog("capture")}>
              <Plus size={16} />
              Quick capture
            </Button>
          </div>
        </header>
        <div className={`storage-banner ${!online ? "offline" : ""}`}>
          <span>
            {!online ? <WifiOff size={13} /> : <span className="status-dot" />}
            {owner === LOCAL_OWNER
              ? "Local workspace · saved in this browser, not backed up"
              : online
                ? operations.length
                  ? `${operations.length} changes awaiting sync`
                  : syncState
                : "Offline · changes remain on this device"}
          </span>
          <button onClick={() => navigate("Settings")}>
            {owner === LOCAL_OWNER ? "Set up cloud storage" : "View status"}
            <ArrowUpRightIcon />
          </button>
        </div>
        {active && activeTask && (
          <div className="focus-bar">
            <span className="focus-indicator" />
            <div>
              <small>
                {active.status === "running"
                  ? "FOCUS SESSION"
                  : "SESSION PAUSED"}
              </small>
              <strong>{activeTask.title}</strong>
            </div>
            <span className="timer">
              {Math.floor(elapsed(active, tick) / 60)
                .toString()
                .padStart(2, "0")}
              :{(elapsed(active, tick) % 60).toString().padStart(2, "0")}
            </span>
            <Button
              variant="secondary"
              aria-label={active.status === "running" ? "Pause" : "Resume"}
              onClick={() => run(() => toggleSession(owner, active))}
            >
              {active.status === "running" ? (
                <Pause size={15} />
              ) : (
                <Play size={15} />
              )}
              <span>{active.status === "running" ? "Pause" : "Resume"}</span>
            </Button>
            <Button
              onClick={() => {
                const p = ws.problems.find(
                  (p) => p.id === activeTask.problem_id,
                );
                if (p)
                  setSelected({
                    problem: p,
                    review: !!activeTask.review_key,
                    session: active,
                    task: activeTask,
                  });
                else setGeneric(true);
              }}
            >
              Finish
            </Button>
            <button
              className="icon-button"
              aria-label="Abandon session and return task to queue"
              onClick={() =>
                run(
                  () => abandonSession(owner, active, activeTask),
                  "Session stopped; task returned to queue",
                )
              }
            >
              <X size={17} />
            </button>
          </div>
        )}
        <main id="main-content" className="main-content" aria-busy={busy}>
          {data ? (
            pageViews[page]
          ) : (
            <div className="loading-screen">Opening your learning records…</div>
          )}
        </main>
        <footer className="app-footer">
          <span>
            <Leaf size={13} />
            LearningOS
          </span>
          <span>Built around your learning. Owned by you.</span>
          <span>
            v0.1 ·{" "}
            {owner === LOCAL_OWNER ? "Local workspace" : "Connected workspace"}
          </span>
        </footer>
      </div>
      <Modal
        title={dialog ? titles[dialog] : ""}
        open={!!dialog}
        onClose={close}
      >
        {dialog === "goal" && (
          <GoalForm
            {...formProps}
            existing={editing?.kind === "goal" ? editing.record : undefined}
          />
        )}{" "}
        {dialog === "task" && (
          <TaskForm
            {...formProps}
            existing={editing?.kind === "task" ? editing.record : undefined}
          />
        )}{" "}
        {dialog === "capture" && <CaptureForm {...formProps} />}{" "}
        {dialog === "note" && (
          <NoteForm
            {...formProps}
            existing={editing?.kind === "note" ? editing.record : undefined}
          />
        )}{" "}
        {dialog === "import" && <ImportForm {...formProps} />}{" "}
        {dialog === "availability" && <AvailabilityForm {...formProps} />}{" "}
        {dialog === "event" && <EventForm {...formProps} />}
      </Modal>
      <Modal
        title="Capture what you learned"
        open={!!selected}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <AttemptForm
            owner={owner}
            {...selected}
            run={run}
            close={() => setSelected(null)}
            duration={selected.session ? elapsed(selected.session) / 60 : 30}
          />
        )}
      </Modal>
      <Modal
        title="Finish your focus session"
        open={generic}
        onClose={() => setGeneric(false)}
      >
        {active && activeTask && (
          <form
            onSubmit={async (e) => {
              const v = formValues(e);
              if (
                await run(
                  () =>
                    completeGenericSession(
                      owner,
                      active,
                      activeTask,
                      v.insight,
                    ),
                  "Session completed",
                )
              )
                setGeneric(false);
            }}
          >
            <Field label="What did you learn or produce?">
              <textarea
                name="insight"
                rows={5}
                autoFocus
                placeholder="A brief reflection, test result, or link to your work"
              />
            </Field>
            <p className="muted small">
              Completion records activity. It does not automatically establish
              competency.
            </p>
            <div className="form-footer">
              <Button type="submit">Complete session</Button>
            </div>
          </form>
        )}
      </Modal>
      {needRefresh && !active && !dialog && !selected && (
        <div className="update-notice" role="status">
          <span>A LearningOS update is ready.</span>
          <Button
            variant="secondary"
            onClick={() => run(() => updateServiceWorker(true))}
          >
            Reload to update
          </Button>
          <button
            className="icon-button"
            aria-label="Dismiss update notice"
            onClick={() => setNeedRefresh(false)}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {toast && (
        <div
          className={`toast ${toast.error ? "error" : ""}`}
          role={toast.error ? "alert" : "status"}
        >
          {toast.text}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {busy && (
        <div className="busy-indicator" role="status">
          Saving…
        </div>
      )}
    </div>
  );
}
function ArrowUpRightIcon() {
  return <span aria-hidden="true">↗</span>;
}
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    if (this.state.error)
      return (
        <main className="error-boundary">
          <h1>We couldn’t open this view.</h1>
          <p>Your saved records have not been removed. Reload to retry.</p>
          <Button onClick={() => window.location.reload()}>
            Reload LearningOS
          </Button>
        </main>
      );
    return this.props.children;
  }
}
