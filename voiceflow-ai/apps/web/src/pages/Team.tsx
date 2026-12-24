import { Button, Dialog, Empty, Field, IconButton, Input, ModeGlyph, Notice, PageHead, Select, TextArea, cx, plural } from "@voiceflow/ui";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { LoadError } from "../App";
import { api, type Member, type Template, type TemplateDraft, type Workspace } from "../api";
import { MODES, modeLabel } from "../catalog";
import { attempt, go, useApp, useLoad } from "../store";

const ROLE = { owner: "Owner", admin: "Administrator", member: "Member" };

export function Team() {
  const { data, error, reload } = useLoad(async () => ({ spaces: await api.workspaces(), usage: await api.usage() }), []);
  const [selected, setSelected] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const allowed = data?.usage.plans.find((p) => p.id === data.usage.plan)?.limits.workspaces;
  const joined = data?.spaces.filter((w) => w.accepted) ?? [];
  const invites = data?.spaces.filter((w) => !w.accepted) ?? [];
  const current = joined.find((w) => w.id === selected) ?? joined[0];
  const answer = (w: Workspace, yes: boolean) =>
    attempt(async () => {
      if (yes) await api.acceptInvite(w.id);
      else await api.removeMember(w.id, useApp.getState().me!.id);
      await reload();
    });

  return (
    <>
      <PageHead
        title="Team"
        action={
          allowed &&
          joined.length > 0 && (
            <Button className="min-h-11" onClick={() => setNaming(true)}>
              <Plus size={16} /> New workspace
            </Button>
          )
        }
      >
        Templates that your whole team can use.
      </PageHead>
      {error && <LoadError error={error} retry={() => void reload()} />}
      <div className="grid gap-3 empty:hidden [&:not(:empty)]:pb-7">
        {invites.map((w) => (
          <Notice
            key={w.id}
            action={
              <span className="flex gap-2">
                <Button onClick={() => void answer(w, false)}>Decline</Button>
                <Button kind="primary" onClick={() => void answer(w, true)}>
                  Join
                </Button>
              </span>
            }
          >
            You’re invited to <strong className="font-semibold">{w.name}</strong>. Its administrators will see how much you dictate, but never what.
          </Notice>
        ))}
      </div>
      {data && !current && (
        <Empty
          title={allowed ? "Bring your team together" : "Workspaces are part of the Business plan"}
          action={
            allowed ? (
              <Button kind="primary" onClick={() => setNaming(true)}>
                Create a workspace
              </Button>
            ) : (
              <Button onClick={() => go("plan")}>Compare plans</Button>
            )
          }
        >
          In a workspace you share templates and see how much your team uses. What people say stays private to them.
        </Empty>
      )}
      {joined.length > 1 && (
        <Field label="Workspace">
          {(p) => (
            <Select {...p} className="mb-7 max-w-sm" value={current!.id} onChange={(e) => setSelected(e.target.value)}>
              {joined.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      {current && <Space key={current.id} w={current} onGone={() => (setSelected(null), void reload())} />}
      <NameDialog
        open={naming}
        onClose={() => setNaming(false)}
        onCreate={async (name) => {
          const w = await api.createWorkspace(name);
          await reload();
          setSelected(w.id);
          setNaming(false);
        }}
      />
    </>
  );
}

function NameDialog({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  return (
    <Dialog
      open={open}
      title="Name your workspace"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button kind="primary" disabled={!name.trim()} onClick={() => void attempt(() => onCreate(name.trim())).then(() => setName(""))}>
            Create
          </Button>
        </>
      }
    >
      <Field label="Name" hint="Usually your team or company.">
        {(p) => <Input {...p} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
    </Dialog>
  );
}

function Space({ w, onGone }: { w: Workspace; onGone: () => void }) {
  const me = useApp((s) => s.me);
  const [leaving, setLeaving] = useState(false);
  const manage = w.role !== "member";
  const owner = w.role === "owner";
  return (
    <>
      <div className="rise flex flex-wrap items-baseline justify-between gap-4 pb-2">
        <h2 className="text-4xl">{w.name}</h2>
        <Button kind="plain" className="text-soft max-sm:-ml-4" onClick={() => setLeaving(true)}>
          {owner ? "Delete workspace…" : "Leave workspace…"}
        </Button>
      </div>
      <Templates w={w} manage={manage} />
      <Members w={w} manage={manage} />
      <Dialog
        open={leaving}
        title={owner ? `Delete “${w.name}”?` : `Leave “${w.name}”?`}
        onClose={() => setLeaving(false)}
        footer={
          <>
            <Button onClick={() => setLeaving(false)}>Cancel</Button>
            <Button kind="danger" onClick={() => void attempt(async () => (await (owner ? api.deleteWorkspace(w.id) : api.removeMember(w.id, me!.id)), onGone()))}>
              {owner ? "Delete" : "Leave"}
            </Button>
          </>
        }
      >
        <p>{owner ? "Its shared templates are deleted and everyone loses access. Templates that people copied stay with them." : "You lose access to its shared templates. The ones you copied stay with you."}</p>
      </Dialog>
    </>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-rule py-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-2xl">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

const BLANK: TemplateDraft = { name: "", mode: "professional", instructions: "" };

function Templates({ w, manage }: { w: Workspace; manage: boolean }) {
  const say = useApp((s) => s.say);
  const { data, error, reload } = useLoad(() => api.templates(w.id), [w.id]);
  const [edit, setEdit] = useState<{ id: string | null; t: TemplateDraft } | null>(null);
  const [removing, setRemoving] = useState<Template | null>(null);
  const change = (p: Partial<TemplateDraft>) => setEdit((e) => e && { ...e, t: { ...e.t, ...p } });
  const save = () =>
    attempt(async () => {
      const { id, t } = edit!;
      await (id ? api.editTemplate(w.id, id, t) : api.addTemplate(w.id, t));
      setEdit(null);
      await reload();
    });
  return (
    <Section
      title="Shared templates"
      action={
        manage && (
          <Button onClick={() => setEdit({ id: null, t: BLANK })}>
            <Plus size={16} /> New template
          </Button>
        )
      }
    >
      {error && <LoadError error={error} retry={() => void reload()} />}
      {data?.length === 0 && <p className="text-soft">{manage ? "None yet. A good first one: how your team writes status updates." : "The administrators have not added any yet."}</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {data?.map((t) => (
          <li key={t.id} className="paper rise grid content-start gap-3 rounded-2xl border border-rule p-5 shadow-sheet">
            <div className="flex items-start gap-3">
              <ModeGlyph mode={t.mode} size={36} />
              <div className="min-w-0 flex-1">
                <h4 className="truncate font-serif text-lg font-medium">{t.name}</h4>
                <p className="text-sm text-soft">Starts from {modeLabel(t.mode)}</p>
              </div>
              {manage && (
                <span className="-mt-1 -mr-2 flex">
                  <IconButton label={`Edit ${t.name}`} onClick={() => setEdit({ id: t.id, t: { name: t.name, mode: t.mode, instructions: t.instructions } })}>
                    <Pencil size={16} />
                  </IconButton>
                  <IconButton label={`Delete ${t.name}`} onClick={() => setRemoving(t)}>
                    <Trash2 size={16} />
                  </IconButton>
                </span>
              )}
            </div>
            <p className="line-clamp-4 whitespace-pre-wrap">{t.instructions}</p>
            <Button className="justify-self-start" onClick={() => void attempt(() => api.copyTemplate(w.id, t.id)).then((ok) => ok && say("Added to your templates. The desktop app shows it after its next sync."))}>
              <Copy size={15} /> Add to my templates
            </Button>
          </li>
        ))}
      </ul>
      <Dialog
        open={!!edit}
        title={edit?.id ? "Edit template" : "New template"}
        onClose={() => setEdit(null)}
        footer={
          <>
            <Button onClick={() => setEdit(null)}>Cancel</Button>
            <Button kind="primary" disabled={!edit?.t.name.trim() || !edit.t.instructions.trim()} onClick={() => void save()}>
              Save
            </Button>
          </>
        }
      >
        {edit && (
          <>
            <Field label="Name">{(p) => <Input {...p} maxLength={100} value={edit.t.name} onChange={(e) => change({ name: e.target.value })} />}</Field>
            <Field label="Start from">
              {(p) => (
                <Select {...p} value={edit.t.mode} onChange={(e) => change({ mode: e.target.value })}>
                  {MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Instructions" hint="For example: start with the decision, then the reasons, in at most five lines.">
              {(p) => <TextArea {...p} rows={5} maxLength={8000} value={edit.t.instructions} onChange={(e) => change({ instructions: e.target.value })} />}
            </Field>
          </>
        )}
      </Dialog>
      <Dialog
        open={!!removing}
        title={`Delete “${removing?.name}”?`}
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button onClick={() => setRemoving(null)}>Keep it</Button>
            <Button kind="danger" onClick={() => void attempt(async () => (await api.deleteTemplate(w.id, removing!.id), setRemoving(null), await reload()))}>
              Delete
            </Button>
          </>
        }
      >
        <p>Copies that people made stay with them.</p>
      </Dialog>
    </Section>
  );
}

function Members({ w, manage }: { w: Workspace; manage: boolean }) {
  const { me, say } = useApp();
  const { data, error, reload } = useLoad(async () => ({ people: await api.members(w.id), usage: manage ? await api.teamUsage(w.id) : [] }), [w.id, manage]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const invite = async (e: FormEvent) => {
    e.preventDefault();
    const m = await attempt(() => api.invite(w.id, email.trim(), role));
    if (!m) return;
    setEmail("");
    say(`${m.email} will see the invitation on their Team page.`);
    await reload();
  };
  const act = (f: () => Promise<unknown>) => void attempt(f).then(() => reload());
  const editable = (m: Member) => manage && m.role !== "owner" && m.user_id !== me?.id;
  return (
    <Section title="People">
      {error && <LoadError error={error} retry={() => void reload()} />}
      <ul className="divide-y divide-rule">
        {data?.people.map((m) => {
          const u = data.usage.find((x) => x.email === m.email);
          return (
            <li key={m.user_id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
              <span className="min-w-0 flex-1 basis-56">
                <span className="block truncate font-semibold">
                  {m.email}
                  {m.user_id === me?.id && <span className="font-normal text-soft"> (you)</span>}
                </span>
                {!m.accepted ? (
                  <span className="text-sm text-soft">Invited, has not answered yet</span>
                ) : (
                  u && (
                    <span className="text-sm text-soft tabular-nums">
                      {plural(Math.round(u.transcription_minutes), "minute")} and {plural(u.transformations, "rewrite")} this month
                    </span>
                  )
                )}
              </span>
              {editable(m) ? (
                <>
                  <Select aria-label={`Role of ${m.email}`} className="!w-44 !py-1.5" value={m.role} onChange={(e) => act(() => api.setRole(w.id, m.user_id, e.target.value))}>
                    <option value="member">{ROLE.member}</option>
                    <option value="admin">{ROLE.admin}</option>
                  </Select>
                  <Button kind="plain" aria-label={`Remove ${m.email}`} onClick={() => act(() => api.removeMember(w.id, m.user_id))}>
                    Remove
                  </Button>
                </>
              ) : (
                <span className={cx("text-sm", m.role === "owner" ? "font-semibold" : "text-soft")}>{ROLE[m.role]}</span>
              )}
            </li>
          );
        })}
      </ul>
      {manage && (
        <form onSubmit={(e) => void invite(e)} className="grid items-end gap-3 sm:grid-cols-[minmax(0,22rem)_11rem_auto] sm:justify-start">
          <Field label="Invite by email">{(p) => <Input {...p} type="email" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="member">{ROLE.member}</option>
            <option value="admin">{ROLE.admin}</option>
          </Select>
          <Button type="submit" kind="primary" className="min-h-11" disabled={!email.trim()}>
            Invite
          </Button>
          <p className="text-sm text-soft sm:col-span-3">They need a VoiceFlow Cloud account first.</p>
        </form>
      )}
    </Section>
  );
}
