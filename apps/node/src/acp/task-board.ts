import type { BackgroundTask, SessionEntry, SessionState, TaskDetail, Workflow } from "@veynode/protocol";

import { BackgroundTasks } from "./background-tasks";
import { type KeptDetails, TaskDetails } from "./claude-details";
import type { LocalServer } from "./local-servers";
import { type ClaudeTaskNews, workflowAfter } from "./claude-workflow";

/** A workflow says more often how it goes than anybody reads, and each time costs a phone some battery. */
const TELL_MS = 1000;

type Shown = Pick<SessionState, "tasks" | "endedTasks">;

/** With the port, by which a page opens it. */
const idOf = ({ pid, port }: LocalServer) => `port:${pid}:${port}`;

type Needs = {
  log: (entry: SessionEntry) => void;
  /** Pages are to have this now. It may still come when the session is over. */
  tell: (shown: Shown) => void;
  /** The same without the secrets the person gave. */
  clean: <T>(said: T) => T;
  /** No workflow runs any more. `isCut`: the last one did not come to its end. */
  onOver: (isCut: boolean) => void;
};

/** What the agent of a session does in the background, with how each workflow among it goes, or went. */
export class TaskBoard {
  readonly #tasks = new BackgroundTasks();
  /** Also when they are over: what is said last may come late. */
  readonly #workflows = new Map<string, Workflow>();
  readonly #details = new TaskDetails();
  #servers: LocalServer[] = [];
  #telling: Timer | undefined;
  #isClosed = false;

  constructor(private readonly needs: Needs) {}

  get running(): BackgroundTask[] {
    return this.#tasks.running;
  }

  get shown(): Shown {
    const shown = <T extends BackgroundTask>(task: T): T => {
      const workflow = this.#workflows.get(task.id);
      const used = this.#details.get(task.id)?.used;
      return this.needs.clean(workflow ? { ...task, workflow } : used ? { ...task, used } : task);
    };
    return { tasks: this.#withServers(this.#tasks.running.map(shown)), endedTasks: this.#tasks.ended.map(shown) };
  }

  /** Those of its conversation that listen now. They are no work of the agent's: nothing waits for them. */
  set servers(servers: LocalServer[]) {
    if (Bun.deepEquals(servers, this.#servers)) return;
    this.#servers = servers;
    this.#tell();
  }

  /** The one behind a row that is for a server alone. */
  server(id: string): LocalServer | undefined {
    return this.#servers.find((one) => idOf(one) === id);
  }

  /** A command that listens says where. Every other server has a row of its own. */
  #withServers(tasks: BackgroundTask[]): BackgroundTask[] {
    const commands = new Set(tasks.map(({ id }) => id));
    const own = this.#servers.filter(({ taskId }) => !taskId || !commands.has(taskId));
    return [
      ...tasks.map((task) => {
        const port = this.#servers.find(({ taskId }) => taskId === task.id)?.port;
        return port ? { ...task, port } : task;
      }),
      ...own.map((one): BackgroundTask => {
        const { command: title, port, startedAt } = one;
        return this.needs.clean({ id: idOf(one), title, kind: "server", canStop: true, port, startedAt });
      }),
    ];
  }

  /** For the next node, when the agent goes on there. */
  get workflows(): [id: string, workflow: Workflow][] {
    return [...this.#workflows];
  }

  set workflows(left: [id: string, workflow: Workflow][]) {
    for (const [id, workflow] of left) this.#workflows.set(id, workflow);
  }

  get details(): KeptDetails {
    return this.#details.kept;
  }

  set details(left: KeptDetails) {
    this.#details.kept = left;
  }

  /**
   * More of a task, or of a workflow by the call that started it, or of one of its agents. `call`: what started it.
   * `isCommand`: whether it is one, and so has an output.
   */
  detail(id: string, agent?: number): { said: TaskDetail; task: string; call?: string; isCommand: boolean } {
    const task = [...this.#tasks.running, ...this.#tasks.ended].find((one) => one.id === id);
    const { call, used: _, agentId: __, ...said } = this.#details.get(id, agent) ?? {};
    // Only an agent has a kind of agent, also once it is in no list any more.
    const isAgent = agent === undefined && (task ? task.kind === "agent" : said.type !== undefined);
    return {
      said: { ...said, ...(isAgent && call && { call }) },
      task: id,
      ...(call && { call }),
      isCommand: task?.kind === "command",
    };
  }

  /** What is known of the task that a call started, or that has this id. */
  taskOf(call: string, agentId?: string) {
    const all = [...this.#tasks.running, ...this.#tasks.ended];
    // Claude Code calls the task of an agent what it calls the agent, also when it goes on by another call.
    const id = all.find((one) => one.id === agentId)?.id ?? this.#details.taskOf(call);
    if (id === undefined) return undefined;
    return {
      id,
      said: this.#details.get(id),
      running: this.#tasks.running.find((one) => one.id === id),
      ended: this.#tasks.ended.find((one) => one.id === id),
    };
  }

  /** What is heard of one agent of a workflow. */
  agentOf(call: string, agent: number) {
    return this.#details.get(call, agent);
  }

  /** How the workflow goes that this call started. */
  workflowOf(call: string): Workflow | undefined {
    return [...this.#workflows.values()].findLast((workflow) => workflow.toolCallId === call);
  }

  get heardAt(): [id: string, at: number][] {
    return this.#tasks.heardAt;
  }

  set heardAt(left: [id: string, at: number][]) {
    this.#tasks.heardAt = left;
  }

  /** Those that ran already at that time. */
  begunBefore(at: number): BackgroundTask[] {
    return this.#tasks.begunBefore(at);
  }

  /** All that runs now. False when nothing did before either. */
  set(tasks: BackgroundTask[]): boolean {
    if (tasks.length === 0 && this.running.length === 0) return false;
    this.#tasks.set(tasks, Date.now());
    this.#endWorkflows(tasks);
    this.#tell();
    return true;
  }

  /** The log gets how a workflow begins and how it ends. What is between is only told, and not at every step of it. */
  hear(news: ClaudeTaskNews): void {
    if (news.status !== undefined) this.#tasks.ends(news.task_id, news.status);
    const hasUsed = this.#details.hear(news);
    const before = this.#workflows.get(news.task_id);
    const workflow = workflowAfter(before, news, Date.now());
    if (!workflow) {
      // What an agent uses is in its row. That of a command or a foreground agent is in none.
      if (hasUsed && this.running.some(({ id }) => id === news.task_id)) this.#later();
      return;
    }
    this.#workflows.set(news.task_id, workflow);
    const isNew = workflow.toolCallId !== before?.toolCallId;
    if (workflow.status !== "running") return this.#log(workflow);
    if (!isNew) return this.#later();
    // A page that has it in the log looks for it here.
    this.#tell();
    this.#log(workflow);
  }

  /** How one ended that is about to go from the list. */
  ends(id: string, status: string): void {
    this.#tasks.ends(id, status);
  }

  /** The person has looked at them. */
  see(): void {
    if (this.#tasks.see()) this.#tell();
  }

  /** The person says something: what is over goes. */
  goOn(): void {
    if (this.#tasks.goOn()) this.#tell();
  }

  /** The log is about to end. */
  close(): void {
    this.#isClosed = true;
    this.#endWorkflows([]);
  }

  #later(): void {
    this.#telling ??= setTimeout(() => this.#tell(), TELL_MS);
  }

  #tell(): void {
    clearTimeout(this.#telling);
    this.#telling = undefined;
    this.needs.tell(this.shown);
  }

  /** Those that are not among these tasks any more are over, also when nobody said how they ended. */
  #endWorkflows(tasks: BackgroundTask[]): void {
    for (const [id, workflow] of this.#workflows) {
      if (workflow.status !== "running" || tasks.some((task) => task.id === id)) continue;
      const ended: Workflow = { ...workflow, status: "stopped", endedAt: Date.now() };
      this.#workflows.set(id, ended);
      this.#log(ended);
    }
  }

  #log(workflow: Workflow): void {
    const { toolCallId, status } = workflow;
    this.needs.log({
      type: "update",
      update: { sessionUpdate: "tool_call_update", toolCallId, _meta: { veynode: { workflow } } },
    });
    if (!this.#isClosed && ![...this.#workflows.values()].some((one) => one.status === "running"))
      this.needs.onOver(status !== "completed");
  }
}
