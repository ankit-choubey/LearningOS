import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Clock3,
  Download,
  FileText,
  Flame,
  Layers3,
  LockKeyhole,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
} from "lucide-react";
import type { Records, Workspace } from "../core/schema";
import { base, domainLabels } from "../core/schema";
import {
  addDays,
  clockLabel,
  dayIndex,
  durationLabel,
  today,
} from "../core/time";
import { feasibility, generatePlan } from "../core/planner";
import { goalFeasibility } from "../core/feasibility";
import { supabase } from "../storage/supabase";
import { learningMetrics } from "../core/learning";
import {
  Button,
  Empty,
  ExternalLink,
  SectionHeading,
  Tag,
} from "../components/ui";
import { CreateProblemTask, type Run } from "./forms";
import {
  change,
  commit,
  LOCAL_OWNER,
  type Recovery,
  type Operation,
} from "../storage/db";
import {
  contextExport,
  download,
  exportBackup,
  markdownExport,
  parseBackup,
} from "../storage/exports";
import {
  restoreIntoEmpty,
  startSession,
  prepareDueReviewTasks,
} from "../storage/services";
import {
  retryFailed,
  synchronize,
  preservePendingAndRefresh,
} from "../storage/sync";
export type DialogKind =
  | "goal"
  | "task"
  | "capture"
  | "note"
  | "import"
  | "availability"
  | "event"
  | null;
export type Editable =
  | { kind: "goal"; record: Records["goals"] }
  | { kind: "task"; record: Records["tasks"] }
  | { kind: "note"; record: Records["notes"] };
export interface ScreenProps {
  edit: (record: Editable) => void;
  owner: string;
  ws: Workspace;
  profile: Records["profiles"];
  run: Run;
  open: (kind: DialogKind) => void;
  navigate: (page: string) => void;
  attempt: (problem: Records["problems"], review?: boolean) => void;
}
export function TodayScreen({
  owner,
  ws,
  profile,
  run,
  open,
  navigate,
  edit,
}: ScreenProps) {
  const date = today(profile.timezone),
    plan = ws.plans.find((p) => p.date === date && p.status === "approved");
  const pending = ws.tasks.filter((t) => t.status === "ready"),
    next =
      plan?.blocks
        .map((b) => ws.tasks.find((t) => t.id === b.task_id))
        .find((t) => t?.status === "ready") ??
      pending
        .filter(
          (t) =>
            !t.dependency_ids.length &&
            (!t.problem_id ||
              profile.active_difficulties.includes(
                ws.problems.find((p) => p.id === t.problem_id)?.difficulty ??
                  "easy",
              )),
        )
        .sort((a, b) => a.priority - b.priority)[0];
  const due = ws.review_schedules.filter(
      (r) => r.status === "pending" && r.due_date <= date,
    ),
    goal = ws.goals
      .filter((g) => g.status === "active")
      .sort((a, b) => a.priority - b.priority)[0];
  const completed = ws.sessions.filter(
    (s) =>
      s.completed_at &&
      today(profile.timezone, new Date(s.completed_at)) === date &&
      s.status === "completed",
  );
  async function planDay() {
    await run(async () => {
      if (
        ws.sessions.some((s) => s.status === "running" || s.status === "paused")
      )
        throw new Error("Finish the current session before replanning.");
      const fresh = await prepareDueReviewTasks(owner);
      const result = generatePlan(
        fresh.tasks,
        fresh.calendar_events,
        profile,
        date,
        ws.problems,
      );
      const changes = ws.plans
        .filter((p) => p.date === date && p.status === "approved")
        .map((p) => change("plans", { ...p, status: "superseded" }, p));
      changes.push(
        change("plans", {
          ...base(owner),
          date,
          ...result,
          status: "approved",
        }),
      );
      await commit(owner, changes);
    }, "Daily plan generated within your available time");
  }
  return (
    <>
      <div className="page-intro">
        <div>
          <div className="eyebrow">A LITTLE FOCUS. MEANINGFUL PROGRESS.</div>
          <h1>
            {profile.name === "Learner"
              ? "Make room for your next step."
              : `Good to see you, ${profile.name}.`}
          </h1>
          <p>Your goals, your pace. Let’s make today count.</p>
        </div>
        <Button variant="secondary" onClick={planDay}>
          <RefreshCw size={15} />
          Plan my day
        </Button>
      </div>
      <div className="stat-strip">
        <div>
          <Clock3 size={17} />
          <span>
            Focused today
            <strong>
              {durationLabel(
                completed.reduce((n, s) => n + s.active_seconds / 60, 0),
              )}
            </strong>
          </span>
        </div>
        <div>
          <Check size={17} />
          <span>
            Sessions completed<strong>{completed.length}</strong>
          </span>
        </div>
        <div>
          <Layers3 size={17} />
          <span>
            Reviews due
            <strong>
              {due.length}
              <small> ready to revisit</small>
            </strong>
          </span>
        </div>
        <div>
          <Target size={17} />
          <span>
            Today’s capacity
            <strong>
              {durationLabel(
                plan?.available_minutes ??
                  generatePlan(
                    [],
                    ws.calendar_events,
                    profile,
                    date,
                    ws.problems,
                  ).available_minutes,
              )}
              <small>{plan ? " planned window" : " provisional"}</small>
            </strong>
          </span>
        </div>
      </div>
      <div className="dashboard-grid">
        <div>
          <section className="next-card">
            <div className="next-heading">
              <span className="eyebrow">
                <span className="live-dot" /> YOUR NEXT USEFUL ACTION
              </span>
              <span className="sun-glyph">✳</span>
            </div>
            {next ? (
              <>
                <div className="hero-tags">
                  <Tag>{domainLabels[next.domain]}</Tag>
                  <span>{next.estimated_minutes} min · Focus session</span>
                </div>
                <h2>{next.title}</h2>
                <p>
                  {plan
                    ? "Selected from your approved daily plan."
                    : "A ready task from your highest-priority work."}{" "}
                  One step at a time.
                </p>
                <Button onClick={() => run(() => startSession(owner, next))}>
                  Start focusing <ArrowRight size={17} />
                </Button>
              </>
            ) : (
              <>
                <div className="hero-tags">
                  <Tag>Start here</Tag>
                  <span>A workspace that grows with you</span>
                </div>
                <h2>
                  Big goals start with
                  <br />
                  one useful action.
                </h2>
                <p>
                  Add your first learning task. Your plan will take shape around
                  the time you actually have.
                </p>
                <Button onClick={() => open("task")}>
                  Add your first task <ArrowRight size={17} />
                </Button>
              </>
            )}
          </section>
          <section className="panel agenda">
            <SectionHeading
              title="Your day, at a glance"
              aside={
                plan
                  ? "A realistic plan, with room to breathe."
                  : "A little structure goes a long way."
              }
            >
              <Button variant="ghost" onClick={() => open("task")}>
                <Plus size={16} />
                Add task
              </Button>
            </SectionHeading>
            {plan?.blocks.length ? (
              <div className="timeline">
                {plan.blocks.map((b, i) => {
                  const t = ws.tasks.find((t) => t.id === b.task_id);
                  return (
                    t && (
                      <div className="timeline-row" key={`${t.id}-${i}`}>
                        <span className="timeline-time">
                          {clockLabel(b.starts_at, profile.timezone)}
                        </span>
                        <span className={`timeline-dot ${t.domain}`} />
                        <div className="timeline-detail">
                          <strong>{t.title}</strong>
                          <span>
                            {domainLabels[t.domain]} ·{" "}
                            {durationLabel(
                              (Date.parse(b.ends_at) -
                                Date.parse(b.starts_at)) /
                                60000,
                            )}
                          </span>
                        </div>
                        {t.status === "completed" ? (
                          <Tag tone="easy">Complete</Tag>
                        ) : (
                          <Button
                            variant="ghost"
                            onClick={() => run(() => startSession(owner, t))}
                          >
                            Start <ArrowUpRight size={14} />
                          </Button>
                        )}
                      </div>
                    )
                  );
                })}
              </div>
            ) : pending.length ? (
              <div className="task-list">
                {pending.slice(0, 5).map((t) => (
                  <div className="task-row" key={t.id}>
                    <span className={`domain-marker ${t.domain}`} />
                    <div>
                      <strong>{t.title}</strong>
                      <p>
                        {domainLabels[t.domain]} · {t.estimated_minutes} min
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      onClick={() => run(() => startSession(owner, t))}
                    >
                      Start <ArrowRight size={14} />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                title="An open page for today"
                description="Add a task or import your questions, then generate a plan that fits."
                action="Import DSA questions"
                onAction={() => open("import")}
              />
            )}
            {plan?.unscheduled.length ? (
              <div className="plan-warning">
                <strong>
                  {plan.unscheduled.length} tasks remain unscheduled
                </strong>
                {plan.unscheduled.map((x) => (
                  <p key={x.task_id}>
                    {ws.tasks.find((t) => t.id === x.task_id)?.title}:{" "}
                    {x.reason}
                  </p>
                ))}
              </div>
            ) : null}
          </section>
          {ws.tasks.some(
            (t) => !["completed", "cancelled"].includes(t.status),
          ) && (
            <details className="task-manager">
              <summary>Manage unfinished tasks</summary>
              {ws.tasks
                .filter((t) => !["completed", "cancelled"].includes(t.status))
                .map((t) => (
                  <div className="task-row" key={t.id}>
                    <div>
                      <strong>{t.title}</strong>
                      <p>
                        {t.status} · {t.estimated_minutes} min
                      </p>
                    </div>
                    {t.status !== "in_progress" && (
                      <Button
                        variant="ghost"
                        onClick={() => edit({ kind: "task", record: t })}
                      >
                        Edit task
                      </Button>
                    )}
                  </div>
                ))}
            </details>
          )}
          <button className="capture-prompt" onClick={() => open("capture")}>
            <span className="capture-icon">
              <Plus size={20} />
            </span>
            <span>
              <strong>Clear your mind. Capture it here.</strong>
              <small>A thought, a link, an idea — save it for later.</small>
            </span>
            <kbd>Quick capture</kbd>
          </button>
        </div>
        <aside className="right-column">
          <section className="panel goal-panel">
            <span className="eyebrow">
              <Target size={14} /> THE BIGGER PICTURE
            </span>
            <h3>{goal?.title ?? "Give your effort a direction."}</h3>
            <p>
              {goal?.success_criteria ||
                "A clear goal connects today’s work to something that matters to you."}
            </p>
            {goal ? (
              <>
                <div className="goal-detail">
                  <span>Remaining estimate</span>
                  <strong>{durationLabel(goal.estimated_minutes)}</strong>
                </div>
                <div className="goal-detail">
                  <span>Target date</span>
                  <strong>{goal.deadline ?? "Not set"}</strong>
                </div>
                <Button variant="ghost" onClick={() => navigate("Goals")}>
                  View your goals <ArrowRight size={15} />
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={() => open("goal")}>
                Set a learning goal <ArrowUpRight size={15} />
              </Button>
            )}
          </section>
          <section className="panel revision-panel">
            <div className="row-between">
              <span className="eyebrow">
                <RefreshCw size={14} /> KEEP IT FRESH
              </span>
              <span className="count-badge">{due.length}</span>
            </div>
            <h3>A little recall goes a long way.</h3>
            <p>
              {due.length
                ? "Return to these problems to strengthen independent recall."
                : "Your revision queue will appear after your first attempt. No need to remember the dates."}
            </p>
            {due.slice(0, 3).map((r) => (
              <div className="review-mini" key={r.id}>
                <span>
                  {ws.problems.find((p) => p.id === r.problem_id)?.title}
                </span>
                <small>{r.due_date < date ? "Overdue" : "Today"}</small>
              </div>
            ))}
            <Button variant="ghost" onClick={() => navigate("Learning")}>
              Open revision queue <ArrowRight size={15} />
            </Button>
          </section>
          <section className="principle">
            <BookOpen size={20} />
            <p>
              Progress is what you can
              <br />
              <strong>understand, recall, and apply.</strong>
            </p>
            <span>More than a checked box.</span>
          </section>
        </aside>
      </div>
    </>
  );
}
export function LearningScreen({
  owner,
  ws,
  profile,
  run,
  open,
  attempt,
}: ScreenProps) {
  const [tab, setTab] = useState("Problems"),
    [search, setSearch] = useState(""),
    [difficulty, setDifficulty] = useState("all");
  const metrics = learningMetrics(ws.attempts, profile.timezone),
    date = today(profile.timezone);
  const problems = ws.problems.filter(
    (p) =>
      (difficulty === "all" || p.difficulty === difficulty) &&
      `${p.title} ${p.topic} ${p.patterns.join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const due = ws.review_schedules
    .filter((r) => r.status === "pending")
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  return (
    <>
      <PageIntro
        eyebrow="DELIBERATE PRACTICE"
        title="Build understanding that stays."
        description="Practice, reflect, revisit. Keep the evidence of what you learn."
        action={
          <Button onClick={() => open("import")}>
            <Upload size={16} />
            Import questions
          </Button>
        }
      />
      <div className="metrics-grid">
        <Metric label="Unique attempted" value={metrics.attempted} />
        <Metric label="Independent solutions" value={metrics.independent} />
        <Metric label="Assisted successes" value={metrics.assisted} />
        <Metric
          label="Independent assessment"
          value={
            metrics.assessmentRate === null
              ? "—"
              : `${Math.round(metrics.assessmentRate * 100)}%`
          }
          foot={`${metrics.assessmentSamples} assessment / variation attempts`}
        />
      </div>
      <div className="tabs">
        {["Problems", "Revision", "History"].map((t) => (
          <button
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
            key={t}
          >
            {t}
            {t === "Revision" && (
              <span>{due.filter((r) => r.due_date <= date).length}</span>
            )}
          </button>
        ))}
      </div>
      {tab === "Problems" && (
        <section className="panel">
          <div className="toolbar">
            <div className="search-field">
              <Search size={17} />
              <input
                aria-label="Search problems"
                placeholder="Search questions, topics, patterns…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              aria-label="Filter difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              <option value="all">All difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          {problems.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Problem</th>
                    <th>Difficulty</th>
                    <th>Topic</th>
                    <th>Evidence</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {problems.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <ExternalLink href={p.url}>{p.title}</ExternalLink>
                        <small className="table-sub">
                          {p.sources.join(" · ")}
                        </small>
                      </td>
                      <td>
                        <Tag tone={p.difficulty}>{p.difficulty}</Tag>
                        {!profile.active_difficulties.includes(
                          p.difficulty,
                        ) && (
                          <small className="table-sub">
                            Outside active scope
                          </small>
                        )}
                      </td>
                      <td>{p.topic}</td>
                      <td>
                        {
                          ws.attempts.filter((a) => a.problem_id === p.id)
                            .length
                        }{" "}
                        attempts
                      </td>
                      <td>
                        <div className="table-actions">
                          <Button
                            variant="secondary"
                            onClick={() => attempt(p)}
                          >
                            Log attempt
                          </Button>
                          <CreateProblemTask
                            owner={owner}
                            problem={p}
                            run={run}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title={
                search
                  ? "No matching questions"
                  : "Your practice library starts here"
              }
              description="Import your own questions in JSON or CSV. Exact problem URLs are deduplicated across collections."
              action="Import questions"
              onAction={() => open("import")}
            />
          )}
        </section>
      )}
      {tab === "Revision" && (
        <section className="panel">
          <SectionHeading
            title="Return to what matters"
            aside="One pending review per problem. Missed dates don’t multiply your backlog."
          />
          {due.length ? (
            due.map((r) => {
              const p = ws.problems.find((p) => p.id === r.problem_id);
              return (
                p && (
                  <div className="review-row" key={r.id}>
                    <div>
                      <strong>{p.title}</strong>
                      <p>{r.reason}</p>
                      <small>
                        R{r.stage + 1} · {r.due_date}
                      </small>
                    </div>
                    <Tag tone={r.due_date < date ? "medium" : "neutral"}>
                      {r.due_date <= date ? "Due" : "Upcoming"}
                    </Tag>
                    <Button
                      variant="secondary"
                      onClick={() => attempt(p, true)}
                    >
                      Record review
                    </Button>
                  </div>
                )
              );
            })
          ) : (
            <Empty
              title="Nothing waiting for recall"
              description="Log a learning attempt to start your spaced revision schedule."
            />
          )}
        </section>
      )}
      {tab === "History" && (
        <section className="panel">
          <SectionHeading
            title="An honest record of learning"
            aside="Assistance, mistakes, and insights stay attached to each attempt."
          />
          {ws.attempts.length ? (
            [...ws.attempts]
              .sort((a, b) => b.attempted_at.localeCompare(a.attempted_at))
              .map((a) => (
                <article className="history-row" key={a.id}>
                  <div className="row-between">
                    <strong>
                      {ws.problems.find((p) => p.id === a.problem_id)?.title}
                    </strong>
                    <Tag
                      tone={
                        a.assistance === 0 && a.outcome === "correct"
                          ? "easy"
                          : "neutral"
                      }
                    >
                      {a.outcome} · A{a.assistance}
                    </Tag>
                  </div>
                  <p>{a.insight || "No insight recorded."}</p>
                  {a.mistake && (
                    <p className="mistake-line">Mistake: {a.mistake}</p>
                  )}
                  <small>
                    {today(profile.timezone, new Date(a.attempted_at))} ·{" "}
                    {a.attempt_type} · {durationLabel(a.duration_seconds / 60)}{" "}
                    · Self-reported
                  </small>
                </article>
              ))
          ) : (
            <Empty
              title="Your learning story is still unwritten"
              description="Every attempt counts as evidence, including the difficult ones."
            />
          )}
        </section>
      )}
    </>
  );
}
export function CalendarScreen({ ws, profile, open }: ScreenProps) {
  const date = today(profile.timezone);
  return (
    <>
      <PageIntro
        eyebrow="TIME IS A REAL CONSTRAINT"
        title="Make space for focused work."
        description="Protect your commitments. Plan within the time that remains."
        action={
          <Button onClick={() => open("event")}>
            <Plus size={16} />
            Add commitment
          </Button>
        }
      />
      <div className="week-grid">
        {Array.from({ length: 7 }, (_, i) => addDays(date, i)).map((d, i) => (
          <div className={i === 0 ? "selected" : ""} key={d}>
            <span>
              {new Date(`${d}T12:00:00Z`).toLocaleDateString("en", {
                weekday: "short",
                timeZone: "UTC",
              })}
            </span>
            <strong>{Number(d.slice(-2))}</strong>
            <small>
              {durationLabel(
                profile.daily_minutes[dayIndex(d)] *
                  (1 - profile.reserve_percent / 100),
              )}{" "}
              budget
            </small>
          </div>
        ))}
      </div>
      <div className="two-columns">
        <section className="panel">
          <SectionHeading
            title="Protected commitments"
            aside={`Times shown in ${profile.timezone}`}
          />
          {ws.calendar_events.length ? (
            [...ws.calendar_events]
              .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
              .map((e) => (
                <div className="event-row" key={e.id}>
                  <LockKeyhole size={17} />
                  <div>
                    <strong>{e.title}</strong>
                    <p>
                      {today(profile.timezone, new Date(e.starts_at))} ·{" "}
                      {clockLabel(e.starts_at, profile.timezone)}–
                      {clockLabel(e.ends_at, profile.timezone)}
                    </p>
                  </div>
                  <Tag>{e.kind}</Tag>
                </div>
              ))
          ) : (
            <Empty
              title="Keep the important time protected"
              description="Add college, travel, appointments, or rest. The planner will work around them."
            />
          )}
        </section>
        <section className="panel">
          <SectionHeading title="Your availability" />
          <div className="availability-number">
            {durationLabel(
              profile.daily_minutes.reduce((n, v) => n + v, 0) *
                (1 - profile.reserve_percent / 100),
            )}
            <span>provisional weekly budget</span>
          </div>
          <p className="muted">
            {profile.reserve_percent}% is reserved for interruptions and
            unexpected work. Calendar conflicts can reduce this further.
          </p>
          <div className="goal-detail">
            <span>Daily learning window</span>
            <strong>
              {profile.day_start}–{profile.day_end}
            </strong>
          </div>
          <Button variant="secondary" onClick={() => open("availability")}>
            Adjust availability <ArrowUpRight size={15} />
          </Button>
        </section>
      </div>
      <p className="footnote">
        Recurring calendar rules, Google Calendar sync, and ICS import are
        planned for a later release. Current commitments are entered as
        individual events.
      </p>
    </>
  );
}
export function GoalsScreen({
  owner,
  ws,
  profile,
  open,
  run,
  edit,
}: ScreenProps) {
  const active = ws.goals.filter((g) => g.status === "active" && !g.parent_id),
    weekly =
      profile.daily_minutes.reduce((n, v) => n + v, 0) *
      (1 - profile.reserve_percent / 100),
    demand = active.reduce((n, g) => n + g.estimated_minutes, 0),
    assessment = feasibility(demand, weekly);
  return (
    <>
      <PageIntro
        eyebrow="DIRECTION BEFORE MOMENTUM"
        title="Choose what deserves your time."
        description="Ideas can wait. Active goals are deliberate commitments."
        action={
          <Button onClick={() => open("goal")}>
            <Plus size={16} />
            Add goal or milestone
          </Button>
        }
      />
      <div className="goal-summary">
        <div>
          <span>Active estimated workload</span>
          <strong>{durationLabel(demand)}</strong>
        </div>
        <div>
          <span>Provisional weekly capacity</span>
          <strong>{durationLabel(weekly)}</strong>
        </div>
        <p>
          {active.some((g) => g.deadline)
            ? "Deadline-specific capacity needs a complete calendar. Compare this workload with your actual available weeks."
            : "No deadline confirmed. This compares total remaining work with one provisional week, not deadline feasibility."}
          {assessment.shortfall > 0 &&
            ` Work exceeds one week by ${durationLabel(assessment.shortfall)}.`}
        </p>
      </div>
      {ws.goals.length ? (
        <div className="goal-cards">
          {ws.goals
            .filter((g) => g.status !== "archived")
            .map((g) => (
              <article className="panel" key={g.id}>
                <div className="row-between">
                  <Tag>{domainLabels[g.domain]}</Tag>
                  <Tag tone={g.status === "active" ? "easy" : "neutral"}>
                    {g.status}
                  </Tag>
                </div>
                <h2>{g.title}</h2>
                <Button
                  variant="ghost"
                  onClick={() => edit({ kind: "goal", record: g })}
                >
                  Edit goal
                </Button>
                {g.parent_id && (
                  <small>
                    Milestone of{" "}
                    {ws.goals.find((p) => p.id === g.parent_id)?.title}
                  </small>
                )}
                <p>
                  {g.success_criteria ||
                    "Add measurable success criteria when refining this goal."}
                </p>
                <div className="goal-detail">
                  <span>Remaining estimate</span>
                  <strong>{durationLabel(g.estimated_minutes)}</strong>
                </div>
                <div className="goal-detail">
                  <span>Confirmed deadline</span>
                  <strong>{g.deadline ?? "Not set"}</strong>
                </div>
                <div className="goal-feasibility">
                  {(() => {
                    const result = goalFeasibility(
                      g,
                      ws.goals,
                      profile,
                      ws.calendar_events,
                    );
                    return (
                      <>
                        <Tag
                          tone={
                            result.status === "reduce"
                              ? "medium"
                              : result.status === "fits"
                                ? "easy"
                                : "neutral"
                          }
                        >
                          {result.status === "fits"
                            ? "Fits provisional capacity"
                            : result.status === "reduce"
                              ? "Workload shortfall"
                              : result.status === "expired"
                                ? "Deadline passed"
                                : "Needs more information"}
                        </Tag>
                        <p>{result.reason}</p>
                        {result.capacity !== null && (
                          <small>
                            {durationLabel(result.capacity)} available ·{" "}
                            {durationLabel(result.competing ?? 0)} competing
                            work
                            {result.shortfall
                              ? ` · ${durationLabel(result.shortfall)} shortfall`
                              : ""}
                          </small>
                        )}
                      </>
                    );
                  })()}
                </div>
                <div className="button-row">
                  {g.status === "proposed" || g.status === "paused" ? (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        run(
                          () =>
                            commit(owner, [
                              change("goals", { ...g, status: "active" }, g),
                            ]),
                          "Goal activated",
                        )
                      }
                    >
                      Activate commitment
                    </Button>
                  ) : g.status === "active" ? (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          run(
                            () =>
                              commit(owner, [
                                change(
                                  "goals",
                                  { ...g, status: "completed" },
                                  g,
                                ),
                              ]),
                            "Goal marked complete",
                          )
                        }
                      >
                        Mark achieved
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() =>
                          run(
                            () =>
                              commit(owner, [
                                change("goals", { ...g, status: "paused" }, g),
                              ]),
                            "Goal paused",
                          )
                        }
                      >
                        Pause
                      </Button>
                    </>
                  ) : null}
                </div>
              </article>
            ))}
        </div>
      ) : (
        <section className="panel">
          <Empty
            title="What are you working toward?"
            description="Define a goal, set measurable outcomes, and break it into milestones. Deadlines are optional."
            action="Create your first goal"
            onAction={() => open("goal")}
          />
        </section>
      )}
    </>
  );
}
export function LibraryScreen({ owner, ws, run, open, edit }: ScreenProps) {
  const [search, setSearch] = useState(""),
    [tab, setTab] = useState("Knowledge");
  const match = (s: string) => s.toLowerCase().includes(search.toLowerCase());
  const notes = ws.notes.filter((n) => match(`${n.title} ${n.content}`)),
    captures = ws.inbox_items.filter(
      (c) => c.status !== "archived" && match(c.content),
    ),
    attempts = ws.attempts.filter(
      (a) =>
        (a.insight || a.mistake) &&
        match(
          `${a.insight} ${a.mistake} ${ws.problems.find((p) => p.id === a.problem_id)?.title}`,
        ),
    );
  return (
    <>
      <PageIntro
        eyebrow="MAKE KNOWLEDGE YOUR OWN"
        title="A home for what clicks."
        description="Keep your notes, mistakes, ideas, and original captures connected."
        action={
          <Button onClick={() => open("note")}>
            <Plus size={16} />
            Add to library
          </Button>
        }
      />
      <div className="search-field library-search">
        <Search size={18} />
        <input
          aria-label="Search library"
          placeholder="Search notes, insights, mistakes, and captures…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="tabs">
        {["Knowledge", "Inbox", "Mistakes & insights"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={tab === t ? "active" : ""}
          >
            {t}
            {t === "Inbox" && <span>{captures.length}</span>}
          </button>
        ))}
      </div>
      {tab === "Knowledge" &&
        (notes.length ? (
          <div className="note-grid">
            {notes.map((n) => (
              <article className="panel note-card" key={n.id}>
                <div className="row-between">
                  <Tag>{n.kind}</Tag>
                  {n.private && (
                    <LockKeyhole size={14} aria-label="Private note" />
                  )}
                </div>
                <h2>{n.title}</h2>
                <Button
                  variant="ghost"
                  onClick={() => edit({ kind: "note", record: n })}
                >
                  Edit note
                </Button>
                <p className="note-content">{n.content}</p>
                <small>{domainLabels[n.domain]}</small>
              </article>
            ))}
          </div>
        ) : (
          <section className="panel">
            <Empty
              title="Keep your own explanations"
              description="The idea that clicked. The bug you finally understood. Give it a place to stay."
              action="Write a note"
              onAction={() => open("note")}
            />
          </section>
        ))}
      {tab === "Inbox" && (
        <section className="panel">
          {captures.length ? (
            captures.map((c) => (
              <article className="history-row" key={c.id}>
                <div className="row-between">
                  <Tag>{c.kind}</Tag>
                  <Tag>{c.status}</Tag>
                </div>
                <p className="note-content">{c.content}</p>
                <div className="button-row">
                  <Button
                    variant="ghost"
                    onClick={() =>
                      run(
                        () =>
                          commit(owner, [
                            change(
                              "inbox_items",
                              { ...c, status: "processed" },
                              c,
                            ),
                          ]),
                        "Marked as processed",
                      )
                    }
                  >
                    <Check size={15} />
                    Mark processed
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      run(
                        () =>
                          commit(owner, [
                            change(
                              "inbox_items",
                              { ...c, status: "archived" },
                              c,
                            ),
                          ]),
                        "Capture archived",
                      )
                    }
                  >
                    Archive
                  </Button>
                </div>
              </article>
            ))
          ) : (
            <Empty
              title="A clear inbox"
              description="Quick capture is always one click away. Save first; organize when it helps."
              action="Capture something"
              onAction={() => open("capture")}
            />
          )}
        </section>
      )}
      {tab === "Mistakes & insights" && (
        <section className="panel">
          {attempts.length ? (
            attempts.map((a) => (
              <article className="history-row" key={a.id}>
                <strong>
                  {ws.problems.find((p) => p.id === a.problem_id)?.title}
                </strong>
                {a.mistake && <p className="mistake-line">{a.mistake}</p>}
                <p>{a.insight}</p>
                <small>
                  {a.outcome} · Assistance A{a.assistance}
                </small>
              </article>
            ))
          ) : (
            <Empty
              title="Turn mistakes into useful knowledge"
              description="Reflections from your attempts appear here automatically."
            />
          )}
        </section>
      )}
    </>
  );
}
export function AssistantScreen({ ws, run }: ScreenProps) {
  const [context, setContext] = useState("");
  return (
    <>
      <PageIntro
        eyebrow="YOUR CONTEXT. YOUR CHOICE."
        title="Bring better context to your AI."
        description="Core planning and learning work without an AI subscription."
      />
      <section className="assistant-intro">
        <span className="assistant-icon">
          <Sparkles size={28} />
        </span>
        <h2>Your learning history is the starting point.</h2>
        <p>
          Generate a context package from your active goals, recent attempts,
          and notes you marked as shareable. Review it before taking it to your
          preferred assistant.
        </p>
        <Button onClick={() => setContext(contextExport(ws))}>
          Generate AI context <ArrowRight size={16} />
        </Button>
        <span className="small muted">No data is sent to an AI provider.</span>
      </section>
      {context && (
        <section className="panel">
          <SectionHeading title="Review your context">
            <Button
              variant="secondary"
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(context);
                }, "Context copied")
              }
            >
              Copy context
            </Button>
          </SectionHeading>
          <textarea
            aria-label="Generated AI context"
            className="context-text"
            value={context}
            onChange={(e) => setContext(e.target.value)}
            rows={14}
          />
        </section>
      )}
      <div className="integration-note">
        <ShieldCheck size={19} />
        <p>
          Integrated model calls, restricted assistant tools, and paid usage
          controls are not enabled in this release. Private notes are excluded
          from this export.
        </p>
      </div>
    </>
  );
}
export function AnalyticsScreen({ ws, profile }: ScreenProps) {
  const m = learningMetrics(ws.attempts, profile.timezone);
  const byDomain = Object.entries(domainLabels).map(([id, name]) => ({
    name,
    minutes: ws.sessions
      .filter(
        (s) =>
          s.status === "completed" &&
          ws.tasks.find((t) => t.id === s.task_id)?.domain === id,
      )
      .reduce((n, s) => n + s.active_seconds / 60, 0),
  }));
  const total = byDomain.reduce((n, d) => n + d.minutes, 0);
  return (
    <>
      <PageIntro
        eyebrow="EVIDENCE OVER ACTIVITY"
        title="See what your work is showing."
        description="Recorded outcomes, with their limits visible. Missing records remain unknown."
      />
      <div className="metrics-grid">
        <Metric label="Recorded session time" value={durationLabel(total)} />
        <Metric label="Unique independently solved" value={m.independent} />
        <Metric
          label="Delayed independent recall"
          value={
            m.retentionRate === null
              ? "—"
              : `${Math.round(m.retentionRate * 100)}%`
          }
          foot={`${m.retentionSamples} due review attempts`}
        />
        <Metric
          label="Assessment success"
          value={
            m.assessmentRate === null
              ? "—"
              : `${Math.round(m.assessmentRate * 100)}%`
          }
          foot={`${m.assessmentSamples} assessment / variation attempts`}
        />
      </div>
      <div className="two-columns">
        <section className="panel">
          <SectionHeading
            title="Where your recorded time went"
            aside="Session time is counted once, even when skills overlap."
          />
          {byDomain.map((d) => (
            <div className="domain-bar" key={d.name}>
              <div className="row-between">
                <span>{d.name}</span>
                <strong>{durationLabel(d.minutes)}</strong>
              </div>
              <div className="bar-track">
                <span
                  style={{ width: `${total ? (d.minutes / total) * 100 : 0}%` }}
                />
              </div>
            </div>
          ))}
        </section>
        <section className="panel">
          <SectionHeading title="What these numbers mean" />
          <p className="muted">
            Independent assessment success counts correct, unassisted assessment
            and variation attempts divided by all recorded assessment and
            variation attempts. Assisted outcomes remain in that denominator.
          </p>
          <p className="muted">
            Recall success counts correct, unassisted revision attempts divided
            by recorded revision attempts. Pending reviews are reported
            separately.
          </p>
          <div className="plain-notice">
            <Flame size={18} />
            <span>
              Readiness is not established by a small sample or by completed
              tasks.
            </span>
          </div>
        </section>
      </div>
    </>
  );
}
export function SettingsScreen({
  owner,
  ws,
  profile,
  run,
  open,
  operations,
  recoveries,
  signOut,
}: {
  owner: string;
  ws: Workspace;
  profile: Records["profiles"];
  run: Run;
  open: ScreenProps["open"];
  operations: Operation[];
  recoveries: Recovery[];
  signOut: () => void;
}) {
  const [restore, setRestore] = useState<Workspace | null>(null);
  const local = owner === LOCAL_OWNER;
  return (
    <>
      <PageIntro
        eyebrow="A WORKSPACE YOU OWN"
        title="Keep your system in good shape."
        description="Your preferences, your data, and a clear view of what is connected."
      />
      <div className="settings-stack">
        <section className="panel">
          <SectionHeading title="Profile & availability">
            <Button variant="secondary" onClick={() => open("availability")}>
              Edit preferences
            </Button>
          </SectionHeading>
          <div className="settings-facts">
            <span>
              <strong>{profile.name}</strong>Profile
            </span>
            <span>
              <strong>{profile.timezone}</strong>Timezone
            </span>
            <span>
              <strong>{profile.reserve_percent}%</strong>Capacity reserve
            </span>
            <span>
              <strong>{profile.revision_offsets.join(", ")}</strong>Revision day
              offsets
            </span>
          </div>
        </section>
        <section className="panel">
          <SectionHeading title="Storage & synchronization" />
          <div className="plain-notice">
            <ShieldCheck size={20} />
            <p>
              {local
                ? "Local workspace · Records are stored in this browser only. Configure Supabase to enable authenticated, authoritative PostgreSQL storage and multi-device synchronization."
                : "Connected workspace · PostgreSQL is authoritative. Changes are queued locally until confirmed by the server."}
            </p>
          </div>
          <p>
            {operations.length}{" "}
            {local
              ? "local operations (not backed up)"
              : "operations awaiting server confirmation"}
          </p>
          {local && supabase && (
            <Button variant="secondary" onClick={signOut}>
              Open cloud sign-in
            </Button>
          )}
          {!local && (
            <div className="button-row">
              <Button
                variant="secondary"
                onClick={() =>
                  run(() => synchronize(owner), "Synchronized with PostgreSQL")
                }
              >
                <RefreshCw size={16} />
                Sync now
              </Button>
              <Button
                variant="ghost"
                onClick={() => run(() => retryFailed(owner), "Retry completed")}
              >
                Retry failed operations
              </Button>
              <Button variant="ghost" onClick={signOut}>
                Sign out
              </Button>
            </div>
          )}
          {!local && operations.some((o) => o.status !== "pending") && (
            <details className="recovery-choice">
              <summary>Reconcile with the server</summary>
              <p>
                Save every pending operation in a recovery copy on this device,
                then display the authoritative server records. You can export
                the preserved input and re-enter the changes you choose to keep.
              </p>
              <Button
                variant="secondary"
                onClick={() =>
                  run(
                    () => preservePendingAndRefresh(owner),
                    "Pending input preserved; server records refreshed",
                  )
                }
              >
                Preserve input and use server records
              </Button>
            </details>
          )}
          {recoveries.map((r) => (
            <div className="plan-warning" key={r.id}>
              <strong>Preserved recovery copy</strong>
              <p>
                {r.created_at} · {r.operations.length} operations
              </p>
              <Button
                variant="secondary"
                onClick={() =>
                  download(
                    `learningos-recovery-${r.id}.json`,
                    JSON.stringify(r, null, 2),
                  )
                }
              >
                Export recovery input
              </Button>
            </div>
          ))}
          {operations
            .filter((o) => o.status !== "pending")
            .map((o) => (
              <div className="plan-warning" key={o.id}>
                <strong>
                  {o.status === "conflict"
                    ? "Conflicting change preserved"
                    : "Synchronization needs attention"}
                </strong>
                <p>{o.error}</p>
                <Button
                  variant="secondary"
                  onClick={() =>
                    download(
                      `learningos-pending-${o.id}.json`,
                      JSON.stringify(o, null, 2),
                    )
                  }
                >
                  Export pending input
                </Button>
              </div>
            ))}
        </section>
        <section className="panel">
          <SectionHeading
            title="Export & recovery"
            aside="Keep an independent copy somewhere you control."
          />
          <div className="export-options">
            <button
              onClick={() =>
                run(
                  async () =>
                    download(
                      `learningos-${today(profile.timezone)}.json`,
                      await exportBackup(ws),
                    ),
                  "Portable backup downloaded",
                )
              }
            >
              <Download size={22} />
              <strong>Portable JSON backup</strong>
              <span>All records, checksums, and counts</span>
              <ArrowUpRight size={16} />
            </button>
            <button
              onClick={() =>
                download(
                  "learningos-knowledge.md",
                  markdownExport(ws),
                  "text/markdown",
                )
              }
            >
              <FileText size={22} />
              <strong>Markdown knowledge</strong>
              <span>Notes, mistakes, and personal insights</span>
              <ArrowUpRight size={16} />
            </button>
          </div>
          <p className="muted small">
            These exports contain personal data and are not encrypted. Store
            them privately. A portable export is separate from a full PostgreSQL
            database dump.
          </p>
          <label className="field">
            <span>Preview a portable backup for restoration</span>
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  run(async () => {
                    if (file.size > 20_000_000)
                      throw new Error("Backup exceeds 20 MB");
                    setRestore(await parseBackup(await file.text()));
                  }, "Backup integrity verified");
              }}
            />
          </label>
          {restore && (
            <div className="preview">
              <strong>
                Backup verified ·{" "}
                {Object.values(restore).reduce((n, r) => n + r.length, 0)}{" "}
                records
              </strong>
              <p>
                Restoration requires an empty workspace. Existing learning
                history will never be overwritten by this action.
              </p>
              <Button
                onClick={() =>
                  run(async () => {
                    await restoreIntoEmpty(owner, restore);
                    setRestore(null);
                  }, "Backup restored")
                }
              >
                Restore into empty workspace
              </Button>
            </div>
          )}
        </section>
        <section className="panel">
          <SectionHeading
            title="Connections"
            aside="Optional integrations never block your learning."
          />
          {[
            {
              name: "Supabase",
              status: local ? "Not configured" : "Connected",
              detail: "Secure identity and authoritative PostgreSQL data",
            },
            {
              name: "Notion",
              status: "Not implemented",
              detail: "Projection and controlled capture · planned release 0.2",
            },
            {
              name: "Google Calendar",
              status: "Not implemented",
              detail: "Read-only commitments and dedicated calendar export",
            },
            {
              name: "AI provider",
              status: "Disabled",
              detail: "Portable context export is available without API access",
            },
          ].map((i) => (
            <div className="connection-row" key={i.name}>
              <div>
                <strong>{i.name}</strong>
                <p>{i.detail}</p>
              </div>
              <Tag>{i.status}</Tag>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
export function PageIntro({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-intro">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
function Metric({
  label,
  value,
  foot,
}: {
  label: string;
  value: string | number;
  foot?: string;
}) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {foot && <small>{foot}</small>}
    </div>
  );
}
