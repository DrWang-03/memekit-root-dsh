/**
 * memekit-root-dsh — MemeKit For Agent (Android Root toolkit) as a self-contained
 * DeepSeek Harness Host plugin.
 *
 * Registers:
 *  - the `memekit-root` skill (upstream SKILL.md, loaded lazily from the bundled
 *    runtime/ copy, so it does not depend on any external folder);
 *  - the `memekit_run` tool, which runs the bundled `memekit_agent` CLI through
 *    ctx.subprocess with the system Python and the vendored protobuf library.
 *
 * The plugin has no UI half and no third-party dependencies; the bundled
 * runtime/, bin/ and vendor/ directories make it work on a machine that never
 * saw the original MemeKit-Root folder.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))

export const name = 'memekit-root'
export const inject = ['tools', 'skills', 'subprocess']

const RUNTIME_DIR = join(ROOT, 'runtime')
const SKILL_PATH = join(RUNTIME_DIR, 'SKILL.md')
const PROTO_DIR = join(ROOT, 'vendor', 'protobuf')
const SKILL_NAME = 'memekit-root'
const MAX_STDOUT_BYTES = 256 * 1024
const MAX_STDERR_BYTES = 256 * 1024
const DEFAULT_TIMEOUT_MS = 120_000
const MAX_TIMEOUT_MS = 1_800_000
/** Destructive calls (--yes) get a longer default budget: flashing and APK install can take minutes. */
const YES_TIMEOUT_MS = 600_000
const GRACE_MS = 5_000

/**
 * Accepted subcommands of memekit-agent. `command` is "sub [sub2]" (spaces), and
 * unknown commands are rejected before anything is spawned. Deeper flags are
 * passed through untouched; the SKILL rules require a dry-run and explicit user
 * consent before any --yes flash/unlock/install.
 */
const SUBCOMMANDS = {
  doctor: [],
  devices: [],
  info: [],
  bl: ['status', 'unlock', 'recover'],
  driver: ['status', 'install'],
  payload: ['list', 'extract', 'verify'],
  root: ['install', 'patch', 'flash'],
  reboot: [],
}

const PARAMETER_SCHEMA = {
  command: {
    type: 'string',
    description:
      'memekit-agent subcommand: doctor | devices | info | bl status|unlock|recover | driver status|install | payload list|extract|verify | root install|patch|flash | reboot. Pass the sub-subcommand in the same string, e.g. "root install". Follow the memekit-root skill: run doctor first, dry-run destructive calls, and get explicit user consent before passing --yes.',
  },
  args: {
    type: 'array',
    items: { type: 'string' },
    description:
      'Extra arguments for the subcommand, e.g. ["--serial", "SERIAL", "--rom", "ota.zip", "--manager", "magisk", "--dry-run"]. Do not include the subcommand itself.',
  },
  timeoutMs: {
    type: 'integer',
    description:
      'Timeout in milliseconds for this call (default 120000, or 600000 when args include --yes; max 1800000).',
  },
}

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ok: { type: 'boolean' },
    code: { type: 'string' },
    message: { type: 'string' },
    exitCode: { type: 'integer' },
    data: { oneOf: [
      { type: 'object', additionalProperties: true },
      { type: 'array', items: {} },
      { type: 'string' },
      { type: 'number' },
      { type: 'boolean' },
      { type: 'null' },
    ] },
    warnings: { type: 'array', items: { type: 'string' } },
    stdout: { type: 'string' },
    stderr: { type: 'string' },
  },
}

/** Compact text rendering: errors and warnings first, then the raw JSON payload when needed. */
function renderResult(_args, value) {
  const head = value.ok === true
    ? `ok:true${value.code ? ` code:${value.code}` : ''}${value.exitCode !== undefined ? ` exit:${value.exitCode}` : ''}`
    : `ok:false code:${value.code}${value.exitCode !== undefined ? ` exit:${value.exitCode}` : ''}`
  const parts = [head]
  if (value.message) parts.push(String(value.message))
  if (Array.isArray(value.warnings) && value.warnings.length > 0) {
    parts.push(`warnings: ${value.warnings.join('; ')}`)
  }
  if (value.data !== undefined) {
    parts.push(JSON.stringify(value.data))
  }
  if (value.stdout) parts.push(`[stdout]\n${value.stdout}`)
  if (value.stderr) parts.push(`[stderr]\n${value.stderr}`)
  return [{ type: 'text', text: parts.join('\n') }]
}

/** Parse a SKILL.md body: leading YAML frontmatter (name/description/version) plus the body. */
function parseSkillFile(text) {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(normalized)
  if (!match) return { name: SKILL_NAME, description: '', body: normalized.trim() }
  const front = match[1]
  const body = normalized.slice(match[0].length).trim()
  const get = (key) => {
    const line = new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(front)
    if (!line) return ''
    let value = line[1].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    return value
  }
  const description = get('description')
  return {
    name: get('name') || SKILL_NAME,
    description: description || 'MemeKit For Agent Android Root toolkit operation rules.',
    body,
  }
}

/** Read SKILL.md fresh on each call; returns undefined when the bundled runtime is incomplete. */
function readSkill() {
  try {
    if (!existsSync(SKILL_PATH)) return undefined
    const parsed = parseSkillFile(readFileSync(SKILL_PATH, 'utf8'))
    return parsed.body.length > 0 ? parsed : undefined
  } catch {
    return undefined
  }
}

/** Split "root install" into the validated subcommand tokens; throws on unknown commands. */
function normalizeCommand(command) {
  const tokens = command.trim().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) throw new Error('command is required')
  const top = tokens[0].toLowerCase()
  const subs = SUBCOMMANDS[top]
  if (subs === undefined) {
    throw new Error(
      `unknown memekit command "${command}". Supported: ${Object.entries(SUBCOMMANDS)
        .map(([k, v]) => (v.length > 0 ? `${k} ${v.join('|')}` : k))
        .join(', ')}`,
    )
  }
  if (subs.length === 0 && tokens.length > 1) {
    throw new Error(`"${top}" takes no sub-subcommand (got "${tokens.slice(1).join(' ')}")`)
  }
  if (subs.length > 0) {
    if (tokens.length < 2 || !subs.includes(tokens[1].toLowerCase())) {
      throw new Error(`"${top}" requires one of: ${subs.join(' | ')}`)
    }
    if (tokens.length > 2) {
      throw new Error(`unexpected extra subcommand for "${top} ${tokens[1]}": "${tokens.slice(2).join(' ')}"`)
    }
    return [top, tokens[1].toLowerCase()]
  }
  return [top]
}

/** Normalize a completed run into the tool's canonical result object. */
function normalizeOutput(stdout, stderr, exitCode) {
  const trimmed = stdout.trim()
  if (trimmed.length > 0) {
    try {
      const parsed = JSON.parse(trimmed)
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) && typeof parsed.ok === 'boolean') {
        const result = {
          ok: parsed.ok === true,
          code: typeof parsed.code === 'string' ? parsed.code : (parsed.ok === true ? 'OK' : 'ERROR'),
          exitCode,
        }
        if (typeof parsed.message === 'string') result.message = parsed.message
        if (parsed.data !== undefined) result.data = parsed.data
        if (Array.isArray(parsed.warnings)) result.warnings = parsed.warnings.map(String)
        if (parsed.hint !== undefined && result.message === undefined) result.message = String(parsed.hint)
        // Keep structured stderr progress only when the run failed, for diagnosing crashes.
        if (!result.ok && stderr.trim().length > 0) result.stderr = tailText(stderr, 4096)
        return result
      }
    } catch {
      // fall through: non-JSON output is reported raw
    }
  }
  return {
    ok: false,
    code: 'NON_JSON_OUTPUT',
    exitCode,
    message: `memekit-agent printed no structured JSON (exit ${exitCode}).`,
    stdout: tailText(stdout, 4096),
    stderr: tailText(stderr, 8192),
  }
}

function tailText(text, maxBytes) {
  const buffer = Buffer.from(text, 'utf8')
  if (buffer.length <= maxBytes) return text
  return buffer.subarray(buffer.length - maxBytes).toString('utf8')
}

function baseEnv() {
  const runtime = RUNTIME_DIR
  const pythonPath = [runtime, PROTO_DIR].join(process.platform === 'win32' ? ';' : ':')
  return {
    PYTHONPATH: pythonPath,
    PYTHONIOENCODING: 'utf-8',
    MEMEKIT_PROJECT: runtime,
  }
}

/** Resolve the Python interpreter: explicit config/env first, then the PATH default. */
async function resolvePython(ctx, config) {
  const candidates = []
  const configured = config?.python ?? process.env.MEMEKIT_PYTHON
  if (typeof configured === 'string' && configured.trim().length > 0) candidates.push(configured.trim())
  candidates.push('python', 'python3')
  for (const candidate of candidates) {
    try {
      return await ctx.subprocess.resolveExecutable(candidate)
    } catch {
      // try the next candidate
    }
  }
  return undefined
}

/** Run one validated command and collect its structured result. */
async function runCommand(ctx, config, args, exec) {
  if (!existsSync(join(RUNTIME_DIR, 'memekit_agent', '__main__.py')) || !existsSync(SKILL_PATH)) {
    return {
      ok: false,
      code: 'RUNTIME_MISSING',
      message: `The bundled MemeKit runtime is missing from ${RUNTIME_DIR}. Reinstall the memekit-root-dsh plugin.`,
    }
  }
  let subTokens
  try {
    subTokens = normalizeCommand(args.command)
  } catch (error) {
    return { ok: false, code: 'UNKNOWN_COMMAND', message: String(error.message ?? error) }
  }
  const extra = Array.isArray(args.args) ? args.args.map(String) : []
  const python = await resolvePython(ctx, config)
  if (python === undefined) {
    return {
      ok: false,
      code: 'PYTHON_NOT_FOUND',
      message: 'Python 3.9+ was not found on PATH. Install it, or set config.python / MEMEKIT_PYTHON to the interpreter path.',
    }
  }

  const wantsYes = extra.some(arg => arg === '--yes' || arg === '--force')
  const configuredDefault = Number.isFinite(config?.timeoutMs) && config.timeoutMs > 0 ? Number(config.timeoutMs) : DEFAULT_TIMEOUT_MS
  const requested = Number.isFinite(args.timeoutMs) && args.timeoutMs > 0 ? Number(args.timeoutMs) : undefined
  const timeoutMs = Math.min(
    requested ?? (wantsYes ? Math.max(configuredDefault, YES_TIMEOUT_MS) : configuredDefault),
    MAX_TIMEOUT_MS,
  )

  const argv = [python, '-m', 'memekit_agent', ...subTokens, ...extra]
  let handle
  try {
    handle = ctx.subprocess.spawn({
      argv,
      cwd: RUNTIME_DIR,
      stdio: {
        stdin: 'ignore',
        stdout: { maxBytes: MAX_STDOUT_BYTES },
        stderr: { maxBytes: MAX_STDERR_BYTES },
      },
      graceMs: GRACE_MS,
      env: baseEnv(),
      signal: exec.signal,
    })
  } catch (error) {
    return {
      ok: false,
      code: 'SPAWN_FAILED',
      message: `Could not start memekit-agent: ${String(error?.message ?? error)}`,
    }
  }

  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    try { handle.terminate() } catch { /* already gone */ }
  }, timeoutMs)
  timer.unref?.()

  let exitCode
  try {
    const outcome = await handle.done
    exitCode = typeof outcome.exitCode === 'number' ? outcome.exitCode : -1
  } catch (error) {
    return {
      ok: false,
      code: 'RUN_FAILED',
      message: `memekit-agent failed to run: ${String(error?.message ?? error)}`,
    }
  } finally {
    clearTimeout(timer)
  }

  const stdout = handle.collected?.stdout?.readFrom(0)?.text ?? ''
  const stderr = handle.collected?.stderr?.readFrom(0)?.text ?? ''

  if (timedOut) {
    return {
      ok: false,
      code: 'TIMEOUT',
      exitCode,
      message: `memekit-agent did not finish within ${timeoutMs} ms and was stopped. Retry with a larger timeoutMs (e.g. 600000) for long unpacks/flashes.`,
      stdout: tailText(stdout, 4096),
      stderr: tailText(stderr, 8192),
    }
  }
  if (exec.signal?.aborted) {
    return {
      ok: false,
      code: 'ABORTED',
      exitCode,
      message: 'memekit-agent was stopped because the tool call was cancelled.',
      stdout: tailText(stdout, 4096),
      stderr: tailText(stderr, 8192),
    }
  }
  return normalizeOutput(stdout, stderr, exitCode)
}

export function apply(ctx, config = {}) {
  // Skill: loaded lazily from the bundled SKILL.md so edits/upgrades take effect
  // without a host restart, and a missing file never breaks plugin activation.
  ctx.skills.registerProvider((control) => ({
    name: 'memekit-root',
    async list(options) {
      if (control.signal?.aborted) return []
      let available = false
      try {
        available = existsSync(SKILL_PATH) && statSync(SKILL_PATH).size > 0
      } catch {
        available = false
      }
      if (!available) {
        return [{
          name: SKILL_NAME,
          description: 'MemeKit For Agent Android Root toolkit runtime is unavailable: SKILL.md is missing from the plugin bundle. Reinstall memekit-root-dsh.',
          source: 'memekit-root',
          provider: 'memekit-root',
          rank: 600,
          locator: { unavailable: true },
          invocation: { modelInvocable: true, userInvocable: true },
        }]
      }
      const parsed = readSkill()
      return [{
        name: SKILL_NAME,
        description: parsed?.description ?? 'MemeKit For Agent Android Root toolkit operation rules.',
        source: 'memekit-root',
        provider: 'memekit-root',
        rank: 600,
        locator: { path: SKILL_PATH },
        path: SKILL_PATH,
        resourceBase: { kind: 'directory', path: RUNTIME_DIR },
        invocation: { modelInvocable: true, userInvocable: true },
      }]
    },
    async get(candidate, options) {
      if (options?.signal?.aborted) return undefined
      const locator = candidate.locator
      if (locator?.unavailable === true) return undefined
      const parsed = readSkill()
      if (parsed === undefined) return undefined
      return {
        name: parsed.name,
        description: parsed.description,
        source: 'memekit-root',
        provider: 'memekit-root',
        content: parsed.body,
        path: SKILL_PATH,
        resourceBase: { kind: 'directory', path: RUNTIME_DIR },
        invocation: { modelInvocable: true, userInvocable: true },
      }
    },
  }))

  // Tool: run a whitelisted memekit-agent subcommand through the bundled runtime.
  // The registry only reads the definition here; no host-side imports are needed,
  // so the bundle stays dependency-free and portable.
  ctx.tools.register({
    name: 'memekit_run',
    description:
      'Run the bundled MemeKit For Agent Android Root CLI (memekit_agent) and return its structured JSON result '
      + '(ok, code, message, data, warnings). Use this for doctor, devices, info, bl, driver, payload, root and reboot. '
      + 'Always follow the memekit-root skill: run doctor first; dry-run destructive calls; explain the cost and get the '
      + "user's explicit consent before passing --yes.",
    parameters: {
      type: 'object',
      properties: PARAMETER_SCHEMA,
      required: ['command'],
      additionalProperties: false,
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: renderResult,
    },
    async execute(args, exec) {
      return runCommand(ctx, config, args ?? {}, exec)
    },
  })
}
