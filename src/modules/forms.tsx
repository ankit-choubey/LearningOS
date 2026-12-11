import { useState, type FormEvent } from "react";
import { Upload, Check, Plus } from "lucide-react";
import {
  base,
  domainLabels,
  type Domain,
  type Records,
  type Workspace,
} from "../core/schema";
import { previewImport, type ImportRow } from "../core/imports";
import { today, localInstant } from "../core/time";
import { commit, change } from "../storage/db";
import {
  createTask,
  importProblems,
  recordAttempt,
  commitAvailabilityChange,
  type AttemptInput,
} from "../storage/services";
import { Button, Field, Modal, Tag, formValues } from "../components/ui";
export type Run = (
  operation: () => Promise<unknown>,
  message?: string,
) => Promise<boolean>;
export function DomainSelect({
  value = "dsa",
  id,
}: {
  value?: Domain;
  id?: string;
}) {
  return (
    <select id={id} name="domain" defaultValue={value}>
      {Object.entries(domainLabels).map(([id, name]) => (
        <option value={id} key={id}>
          {name}
        </option>
      ))}
    </select>
  );
}
export function GoalForm({
  owner,
  ws,
  run,
  close,
  existing,
}: {
  owner: string;
  ws: Workspace;
  run: Run;
  close: () => void;
  existing?: Records["goals"];
}) {
  return (
    <form
      onSubmit={async (e) => {
        const v = formValues(e);
        if (
          await run(
            () =>
              commit(owner, [
                change(
                  "goals",
                  {
                    ...(existing ?? base(owner)),
                    title: v.title,
                    description: v.description,
                    domain: v.domain as Domain,
                    status: v.activate
                      ? "active"
                      : existing?.status === "active"
                        ? "paused"
                        : (existing?.status ?? "proposed"),
                    priority: Number(v.priority),
                    deadline: v.deadline || null,
                    estimated_minutes: Math.round(Number(v.hours) * 60),
                    success_criteria: v.criteria,
                    parent_id: v.parent || null,
                  },
                  existing,
                ),
              ]),
            "Goal saved",
          )
        )
          close();
      }}
    >
      <Field label="Goal title">
        <input
          name="title"
          defaultValue={existing?.title}
          required
          maxLength={500}
          placeholder="Become interview-ready in DSA"
          autoFocus
        />
      </Field>
      <Field label="Success criteria">
        <textarea
          name="criteria"
          defaultValue={existing?.success_criteria}
          placeholder="What evidence would show you achieved this?"
        />
      </Field>
      <div className="form-grid">
        <Field label="Learning domain">
          <DomainSelect value={existing?.domain} />
        </Field>
        <Field label="Priority">
          <select name="priority" defaultValue={existing?.priority ?? 1}>
            <option value="1">1 · Highest</option>
            <option value="2">2 · High</option>
            <option value="3">3 · Normal</option>
            <option value="4">4 · Low</option>
            <option value="5">5 · Later</option>
          </select>
        </Field>
        <Field label="Estimated remaining hours">
          <input
            name="hours"
            type="number"
            min="0"
            step="0.5"
            defaultValue={existing ? existing.estimated_minutes / 60 : 0}
            required
          />
        </Field>
        <Field label="Confirmed deadline (optional)">
          <input
            name="deadline"
            type="date"
            defaultValue={existing?.deadline ?? ""}
          />
        </Field>
      </div>
      <Field label="Parent goal (optional)">
        <select name="parent" defaultValue={existing?.parent_id ?? ""}>
          <option value="">Top-level goal</option>
          {ws.goals
            .filter((g) => g.status !== "archived" && g.id !== existing?.id)
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Description">
        <textarea name="description" defaultValue={existing?.description} />
      </Field>
      <label className="checkbox">
        <input
          type="checkbox"
          name="activate"
          defaultChecked={existing?.status === "active"}
        />{" "}
        Make this an active commitment
      </label>
      <div className="form-footer">
        <Button type="submit">Save goal</Button>
      </div>
    </form>
  );
}
export function TaskForm({
  owner,
  ws,
  run,
  close,
  existing,
}: {
  owner: string;
  ws: Workspace;
  run: Run;
  close: () => void;
  existing?: Records["tasks"];
}) {
  return (
    <form
      onSubmit={async (e) => {
        const v = formValues(e);
        if (
          await run(
            () =>
              createTask(
                owner,
                {
                  title: v.title,
                  domain: v.domain as Domain,
                  estimated_minutes: Number(v.minutes),
                  priority: Number(v.priority),
                  goal_id: v.goal || null,
                  deadline: v.deadline || null,
                  status: existing
                    ? (v.status as Records["tasks"]["status"])
                    : undefined,
                },
                existing,
              ),
            existing ? "Task updated; generate a fresh plan" : "Task added",
          )
        )
          close();
      }}
    >
      <Field label="Task title">
        <input
          name="title"
          defaultValue={existing?.title}
          required
          placeholder="A concrete next step"
          autoFocus
        />
      </Field>
      <div className="form-grid">
        <Field label="Domain">
          <DomainSelect value={existing?.domain} />
        </Field>
        <Field label="Duration (minutes)">
          <input
            name="minutes"
            type="number"
            min="1"
            max="720"
            defaultValue={existing?.estimated_minutes ?? 45}
            required
          />
        </Field>
        <Field label="Priority">
          <select name="priority" defaultValue={existing?.priority ?? 1}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Field>
        <Field label="Deadline (optional)">
          <input
            name="deadline"
            type="date"
            defaultValue={existing?.deadline ?? ""}
          />
        </Field>
      </div>
      <Field label="Goal">
        <select name="goal" defaultValue={existing?.goal_id ?? ""}>
          <option value="">No linked goal</option>
          {ws.goals
            .filter((g) => g.status === "active" || g.id === existing?.goal_id)
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
        </select>
      </Field>
      {existing && (
        <Field label="Task availability">
          <select name="status" defaultValue={existing.status}>
            <option value="ready">Ready for planning</option>
            <option value="deferred">Deferred</option>
            <option value="cancelled">Cancelled</option>
            <option value="blocked">Blocked</option>
          </select>
        </Field>
      )}
      <div className="form-footer">
        <Button type="submit">{existing ? "Save task" : "Add task"}</Button>
      </div>
    </form>
  );
}
export function CaptureForm({
  owner,
  run,
  close,
}: {
  owner: string;
  run: Run;
  close: () => void;
}) {
  return (
    <form
      onSubmit={async (e) => {
        const v = formValues(e);
        if (
          await run(
            () =>
              commit(owner, [
                change("inbox_items", {
                  ...base(owner),
                  content: v.content,
                  status: "captured",
                  kind: v.kind as "text" | "idea" | "link",
                  source: "Quick capture",
                }),
              ]),
            "Captured on this device",
          )
        )
          close();
      }}
    >
      <Field label="What’s on your mind?">
        <textarea
          name="content"
          required
          maxLength={50000}
          rows={6}
          autoFocus
          placeholder="An idea, a useful link, a thought worth keeping…"
        />
      </Field>
      <Field label="Type">
        <select name="kind">
          <option value="text">Note or reflection</option>
          <option value="link">Resource link</option>
          <option value="idea">Uncommitted idea</option>
        </select>
      </Field>
      <p className="muted small">
        Original text is preserved. Capturing an idea does not add it to your
        plan.
      </p>
      <div className="form-footer">
        <Button type="submit">Save to inbox</Button>
      </div>
    </form>
  );
}
export function NoteForm({
  owner,
  run,
  close,
  existing,
}: {
  owner: string;
  run: Run;
  close: () => void;
  existing?: Records["notes"];
}) {
  return (
    <form
      onSubmit={async (e) => {
        const v = formValues(e);
        if (
          await run(
            () =>
              commit(owner, [
                change(
                  "notes",
                  {
                    ...(existing ?? base(owner)),
                    title: v.title,
                    content: v.content,
                    domain: v.domain as Domain,
                    kind: v.kind as Records["notes"]["kind"],
                    source_url: v.source,
                    private: !!v.private,
                  },
                  existing,
                ),
              ]),
            "Saved to library",
          )
        )
          close();
      }}
    >
      <Field label="Title">
        <input name="title" defaultValue={existing?.title} required autoFocus />
      </Field>
      <div className="form-grid">
        <Field label="Kind">
          <select name="kind" defaultValue={existing?.kind ?? "note"}>
            {["note", "concept", "mistake", "project", "idea"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        <Field label="Domain">
          <DomainSelect value={existing?.domain} />
        </Field>
      </div>
      <Field label="Your notes (Markdown supported as plain text)">
        <textarea name="content" rows={7} defaultValue={existing?.content} />
      </Field>
      <Field label="Source URL (optional)">
        <input name="source" type="url" defaultValue={existing?.source_url} />
      </Field>
      <label className="checkbox">
        <input
          type="checkbox"
          name="private"
          defaultChecked={existing?.private ?? true}
        />{" "}
        Private — exclude from AI context exports
      </label>
      <div className="form-footer">
        <Button type="submit">Save note</Button>
      </div>
    </form>
  );
}
export function ImportForm({
  owner,
  run,
  close,
}: {
  owner: string;
  run: Run;
  close: () => void;
}) {
  const [format, setFormat] = useState<"json" | "csv">("json"),
    [input, setInput] = useState(""),
    [preview, setPreview] = useState<{
      rows: ImportRow[];
      duplicates: number;
    } | null>(null),
    [error, setError] = useState("");
  function previewNow(e: FormEvent) {
    e.preventDefault();
    try {
      setPreview(previewImport(input, format));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <form onSubmit={previewNow}>
      <p className="muted">
        Import a JSON array or CSV with{" "}
        <code>title, url, difficulty, topic, source</code>. CSV patterns use{" "}
        <code>|</code>. Source-specific exports need to be mapped to this
        format.
      </p>
      <div className="import-file">
        <Upload size={20} />
        <input
          aria-label="Choose import file"
          type="file"
          accept=".json,.csv"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (f.size > 2_000_000) {
              setError("File exceeds 2 MB");
              return;
            }
            setFormat(f.name.endsWith(".csv") ? "csv" : "json");
            setInput(await f.text());
            setPreview(null);
          }}
        />
      </div>
      <Field label="Format">
        <select
          value={format}
          onChange={(e) => {
            setFormat(e.target.value as "json" | "csv");
            setPreview(null);
          }}
        >
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </select>
      </Field>
      <Field label="Import data">
        <textarea
          className="code-input"
          rows={8}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setPreview(null);
          }}
          required
          placeholder={
            '[{"title":"Your problem","url":"https://example.com/problem","difficulty":"easy","topic":"Arrays","source":"My sheet"}]'
          }
        />
      </Field>
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      {preview && (
        <div className="preview">
          <strong>{preview.rows.length} unique problems ready</strong>
          <p>
            {preview.duplicates} duplicate rows removed. Hard problems are
            stored and excluded from the default plan.
          </p>
          {preview.rows.slice(0, 5).map((r) => (
            <div className="preview-row" key={r.canonical_key}>
              <span>{r.title}</span>
              <Tag tone={r.difficulty}>{r.difficulty}</Tag>
            </div>
          ))}
        </div>
      )}
      <div className="form-footer">
        <Button type="submit" variant="secondary">
          Preview import
        </Button>
        {preview && (
          <Button
            type="button"
            onClick={async () => {
              if (
                await run(async () => {
                  const result = await importProblems(owner, preview.rows);
                  return result;
                }, "Import saved; exact duplicates were reused")
              )
                close();
            }}
          >
            <Check size={16} />
            Confirm import
          </Button>
        )}
      </div>
    </form>
  );
}
export function AttemptForm({
  owner,
  problem,
  run,
  close,
  session,
  task,
  review = false,
  duration = 30,
}: {
  owner: string;
  problem: Records["problems"];
  run: Run;
  close: () => void;
  session?: Records["sessions"];
  task?: Records["tasks"];
  review?: boolean;
  duration?: number;
}) {
  return (
    <form
      onSubmit={async (e) => {
        const v = formValues(e);
        const input: AttemptInput = {
          outcome: v.outcome as AttemptInput["outcome"],
          assistance: Number(v.assistance),
          attempt_type: v.type as AttemptInput["attempt_type"],
          duration_seconds: Math.round(Number(v.minutes) * 60),
          mistake: v.mistake,
          insight: v.insight,
          time_complexity: v.time,
          space_complexity: v.space,
        };
        if (
          await run(
            () => recordAttempt(owner, problem, input, session, task),
            "Attempt saved and revision updated",
          )
        )
          close();
      }}
    >
      <p className="attempt-problem">{problem.title}</p>
      <div className="form-grid">
        <Field label="Outcome">
          <select name="outcome">
            <option value="correct">Correct solution</option>
            <option value="partial">Partially solved</option>
            <option value="incorrect">Incorrect</option>
            <option value="abandoned">Stopped without a result</option>
          </select>
        </Field>
        <Field label="Assistance level">
          <select name="assistance">
            <option value="0">A0 · Fully independent</option>
            <option value="1">A1 · Small hint</option>
            <option value="2">A2 · Pattern disclosed</option>
            <option value="3">A3 · Partial solution seen</option>
            <option value="4">A4 · Full solution studied</option>
            <option value="5">A5 · Guided reproduction</option>
          </select>
        </Field>
        <Field label="Attempt type">
          <select name="type" defaultValue={review ? "revision" : "practice"}>
            {["initial", "practice", "revision", "variation", "assessment"].map(
              (t) => (
                <option key={t}>{t}</option>
              ),
            )}
          </select>
        </Field>
        <Field label="Active minutes">
          <input
            name="minutes"
            type="number"
            min="0"
            max="1440"
            step="0.1"
            defaultValue={Math.round(duration * 10) / 10}
            required
          />
        </Field>
      </div>
      <Field label="Mistake category (optional)">
        <input
          name="mistake"
          list="mistakes"
          placeholder="What got in the way?"
        />
        <datalist id="mistakes">
          {[
            "Pattern recognition",
            "Conceptual understanding",
            "Boundary condition",
            "Implementation",
            "Complexity",
            "Testing",
            "Time management",
          ].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </datalist>
      </Field>
      <Field label="Key insight (optional)">
        <textarea name="insight" placeholder="What will help you next time?" />
      </Field>
      <div className="form-grid">
        <Field label="Time complexity">
          <input name="time" placeholder="O(n)" />
        </Field>
        <Field label="Space complexity">
          <input name="space" placeholder="O(n)" />
        </Field>
      </div>
      <p className="muted small">
        Saved as self-reported evidence. Assistance history remains unchanged
        when you solve it independently later.
      </p>
      <div className="form-footer">
        <Button type="submit">Save learning result</Button>
      </div>
    </form>
  );
}
export function AvailabilityForm({
  owner,
  profile,
  run,
  close,
}: {
  owner: string;
  profile: Records["profiles"];
  run: Run;
  close: () => void;
}) {
  return (
    <form
      onSubmit={async (e) => {
        const v = formValues(e);
        if (
          await run(
            () =>
              commitAvailabilityChange(owner, [
                change(
                  "profiles",
                  {
                    ...profile,
                    name: v.name,
                    timezone: v.timezone,
                    day_start: v.start,
                    day_end: v.end,
                    reserve_percent: Number(v.reserve),
                    daily_minutes: [0, 1, 2, 3, 4, 5, 6].map((i) =>
                      Number(v[`day${i}`]),
                    ),
                    revision_offsets: v.offsets
                      .split(",")
                      .map((n) => Number(n.trim())),
                    active_difficulties: v.hard
                      ? ["easy", "medium", "hard"]
                      : ["easy", "medium"],
                  },
                  profile,
                ),
              ]),
            "Preferences saved; generate a fresh plan for your new availability",
          )
        )
          close();
      }}
    >
      <div className="form-grid">
        <Field label="Your name">
          <input name="name" defaultValue={profile.name} required />
        </Field>
        <Field label="Timezone">
          <input name="timezone" defaultValue={profile.timezone} required />
        </Field>
        <Field label="Learning window starts">
          <input
            name="start"
            type="time"
            defaultValue={profile.day_start}
            required
          />
        </Field>
        <Field label="Learning window ends">
          <input
            name="end"
            type="time"
            defaultValue={profile.day_end}
            required
          />
        </Field>
      </div>
      <p className="muted small">
        The daily window applies to every day. Add fixed commitments in
        Calendar; the planner removes those intervals before reserving capacity.
      </p>
      <div className="days-grid">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
          <Field key={d} label={d}>
            <input
              name={`day${i}`}
              type="number"
              min="0"
              max="720"
              defaultValue={profile.daily_minutes[i]}
              required
            />
          </Field>
        ))}
      </div>
      <p className="muted small">
        Focused capacity in minutes per day, Monday through Sunday.
      </p>
      <div className="form-grid">
        <Field label="Contingency reserve (%)">
          <input
            name="reserve"
            type="number"
            min="0"
            max="80"
            defaultValue={profile.reserve_percent}
            required
          />
        </Field>
        <Field label="Revision day offsets">
          <input
            name="offsets"
            defaultValue={profile.revision_offsets.join(", ")}
            required
          />
        </Field>
      </div>
      <label className="checkbox">
        <input
          type="checkbox"
          name="hard"
          defaultChecked={profile.active_difficulties.includes("hard")}
        />{" "}
        Include Hard problems in scheduling
      </label>
      <div className="form-footer">
        <Button type="submit">Save preferences</Button>
      </div>
    </form>
  );
}
export function EventForm({
  owner,
  profile,
  run,
  close,
}: {
  owner: string;
  profile: Records["profiles"];
  run: Run;
  close: () => void;
}) {
  return (
    <form
      onSubmit={async (e) => {
        const v = formValues(e);
        if (
          await run(
            () =>
              commitAvailabilityChange(owner, [
                change("calendar_events", {
                  ...base(owner),
                  title: v.title,
                  starts_at: localInstant(v.date, v.start, profile.timezone),
                  ends_at: localInstant(v.date, v.end, profile.timezone),
                  locked: true,
                  kind: v.kind as Records["calendar_events"]["kind"],
                  external_id: null,
                }),
              ]),
            "Commitment protected; generate a fresh plan around it",
          )
        )
          close();
      }}
    >
      <Field label="Commitment">
        <input
          name="title"
          placeholder="College, travel, rest…"
          required
          autoFocus
        />
      </Field>
      <Field label={`Date (${profile.timezone})`}>
        <input
          name="date"
          type="date"
          defaultValue={today(profile.timezone)}
          required
        />
      </Field>
      <div className="form-grid">
        <Field label="Starts">
          <input type="time" name="start" defaultValue="09:00" required />
        </Field>
        <Field label="Ends">
          <input type="time" name="end" defaultValue="17:00" required />
        </Field>
      </div>
      <Field label="Kind">
        <select name="kind">
          <option value="fixed">Fixed commitment</option>
          <option value="protected">Protected personal time</option>
        </select>
      </Field>
      <div className="form-footer">
        <Button type="submit">Protect this time</Button>
      </div>
    </form>
  );
}
export function CreateProblemTask({
  owner,
  problem,
  run,
}: {
  owner: string;
  problem: Records["problems"];
  run: Run;
}) {
  return (
    <Button
      variant="ghost"
      onClick={() =>
        run(
          () =>
            createTask(owner, {
              title: `Practice · ${problem.title}`,
              domain: "dsa",
              estimated_minutes: 45,
              priority: 1,
              goal_id: null,
              deadline: null,
              problem_id: problem.id,
            }),
          "Practice task added",
        )
      }
    >
      <Plus size={15} />
      Plan practice
    </Button>
  );
}
export function FormModal({
  title,
  open,
  close,
  children,
}: {
  title: string;
  open: boolean;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal title={title} open={open} onClose={close}>
      {children}
    </Modal>
  );
}
