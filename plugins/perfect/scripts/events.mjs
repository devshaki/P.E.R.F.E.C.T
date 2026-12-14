#!/usr/bin/env node
// Zero-token event bus: every hook event appends one compact line to events.jsonl
// and updates state.json, which the status-line mascot and the World view read.
import path from 'node:path';
import { applyPlan } from '../world/scene.js';
import { appendEvent, config, readStdinJSON, updateState } from './lib.mjs';

const input = await readStdinJSON();
const ev = input.hook_event_name;
if (!ev || config().companion === false) process.exit(0);

const toolInput = input.tool_input || {};
const file = toolInput.file_path || toolInput.path || toolInput.notebook_path;
const agentId = input.agent_id || 'main';

const event = {
  ev,
  sid: input.session_id,
  agent: agentId,
  type: input.agent_type,
  tool: input.tool_name,
  file: file ? path.basename(file) : undefined,
  cmd: typeof toolInput.command === 'string' ? toolInput.command.slice(0, 60) : undefined,
};

/** Mirror Claude's own task list (TodoWrite / TaskCreate / TaskUpdate, or the desktop app's update_plan) as job progress. */
function trackTasks(st, tool, ti) {
  st.job ||= { goal: '', since: Date.now(), tasks: [] };
  const tasks = st.job.tasks;
  if (tool === 'mcp__ccd_turn__update_plan') {
    st.job.tasks = applyPlan(tasks, ti).map((t, i) => ({ id: String(i + 1), ...t }));
  } else if (tool === 'TodoWrite' && Array.isArray(ti.todos)) {
    st.job.tasks = ti.todos.map((t, i) => ({ id: String(i + 1), title: String(t.content || '').slice(0, 70), status: t.status || 'pending' }));
  } else if (tool === 'TaskCreate' && ti.subject) {
    tasks.push({ id: String(tasks.length + 1), title: String(ti.subject).slice(0, 70), status: 'pending' });
  } else if (tool === 'TaskUpdate' && ti.taskId) {
    const task = tasks.find((t) => t.id === String(ti.taskId));
    if (task) {
      if (ti.status) task.status = ti.status;
      if (ti.subject) task.title = String(ti.subject).slice(0, 70);
    }
    st.job.tasks = tasks.filter((t) => t.status !== 'deleted');
  }
}

const isShip = (cmd = '') => /\bgit (commit|push)\b/.test(cmd);
const isTest = (cmd = '') => /\b(test|jest|vitest|karma|ng test|spec)\b/.test(cmd);

function apply(state) {
  state.agents ||= {};
  state.updatedAt = Date.now();
  state.lastEvent = ev;

  switch (ev) {
    case 'SessionStart':
      state.agents = {};
      state.sessionStart = Date.now();
      state.mood = 'hello';
      break;
    case 'UserPromptSubmit': {
      state.mood = 'thinking';
      state.waiting = false;
      // A substantial prompt starts (or re-aims) the job the World shows progress for.
      const text = String(input.prompt || '').trim().split('\n')[0];
      if (text.length >= 25 && !text.startsWith('/')) {
        state.edits = 0;
        state.job = { goal: text.slice(0, 90), since: Date.now(), tasks: state.job?.tasks?.some((t) => t.status !== 'completed') ? state.job.tasks : [] };
      }
      break;
    }
    case 'PreToolUse':
      trackTasks(state, input.tool_name, toolInput);
      state.busy = true;
      state.mood = 'working';
      if (agentId !== 'main' && state.agents[agentId]) {
        Object.assign(state.agents[agentId], { tool: input.tool_name, file: event.file });
      } else {
        state.mainTool = { tool: input.tool_name, file: event.file };
      }
      break;
    case 'PostToolUse':
      state.busy = false;
      if (isShip(event.cmd)) {
        state.mood = 'celebrating';
        state.xp += 25;
        state.streak += 1;
        event.ship = true;
      } else if (isTest(event.cmd)) {
        state.mood = 'proud';
        state.xp += 5;
      }
      break;
    case 'PostToolUseFailure':
      state.busy = false;
      state.mood = isTest(event.cmd) ? 'grumpy' : 'oops';
      state.streak = 0;
      event.fail = true;
      break;
    case 'SubagentStart':
      state.agents[agentId] = { type: input.agent_type || 'agent', since: Date.now() };
      break;
    case 'SubagentStop':
      delete state.agents[agentId];
      state.xp += 2;
      break;
    case 'Notification':
    case 'PermissionRequest':
      state.waiting = true;
      state.mood = 'asking';
      break;
    case 'PreCompact':
      state.mood = 'tidying';
      break;
    case 'Stop':
      state.busy = false;
      state.waiting = true;
      if (!['celebrating', 'grumpy'].includes(state.mood)) state.mood = 'idle';
      break;
    case 'SessionEnd':
      state.agents = {};
      state.mood = 'sleeping';
      break;
  }

  state.moodAt = Date.now();
  if (ev === 'PostToolUse' && ['Edit', 'Write', 'MultiEdit'].includes(input.tool_name)) state.edits = (state.edits || 0) + 1;
  return state;
}

updateState(apply, { agents: {}, xp: 0, streak: 0 });
appendEvent(event);
