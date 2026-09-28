#!/usr/bin/env node

import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import process from 'node:process'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const packageRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const packageJson = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'))
const EVENT_PREFIX = 'DSH_TOOL_CHAOS_EVENT '
const MARKETPLACE_NAME = 'dsh-tool-chaos'
const PLUGIN_ID = 'dsh-tool-chaos@dsh-tool-chaos'

class CliError extends Error {
  constructor(message, exitCode = 1) {
    super(message)
    this.exitCode = exitCode
  }
}

function spawnCommand(command, args, options = {}) {
  const { allowWindowsShell = false, ...spawnOptions } = options
  const extension = extname(command).toLowerCase()
  const isNodeScript = ['.js', '.cjs', '.mjs'].includes(extension)
  return spawnSync(
    isNodeScript ? process.execPath : command,
    isNodeScript ? [command, ...args] : args,
    {
      ...spawnOptions,
      shell: allowWindowsShell && !isNodeScript && process.platform === 'win32',
    },
  )
}

function printHelp() {
  process.stdout.write(`dsh-tool-chaos ${packageJson.version}\n\n`)
  process.stdout.write('Deterministic resilience testing for DeepSeek Harness tools.\n\n')
  process.stdout.write('Usage:\n')
  process.stdout.write('  dsh-tool-chaos doctor [--profile name] [--json]\n')
  process.stdout.write('  dsh-tool-chaos setup [--profile name] [--source npm-or-path] [--codex] [--json]\n')
  process.stdout.write('  dsh-tool-chaos init [path] [--preset retry|timeout|nested|result-block|deny] [--force]\n')
  process.stdout.write('  dsh-tool-chaos run --patch file --task prompt [--mode baseline|dry-run|experiment] [--expect regex] [--profile name] [--json]\n')
  process.stdout.write('  dsh-tool-chaos install-plugin [--profile name] [--source npm-or-path] [--json]\n')
  process.stdout.write('  dsh-tool-chaos install-skill [--global | --project path]\n')
  process.stdout.write('  dsh-tool-chaos install-codex-plugin [--dir path] [--json]\n')
  process.stdout.write('  dsh-tool-chaos verify [--json]\n')
  process.stdout.write('  dsh-tool-chaos prompt [--lang en|zh] <requirement...>\n')
  process.stdout.write('  dsh-tool-chaos codex [--cwd path] [--json] <requirement...>\n')
  process.stdout.write('  dsh-tool-chaos version\n\n')
  process.stdout.write('Examples:\n')
  process.stdout.write('  npx dsh-tool-chaos codex "Prove my retry logic recovers from one web_fetch error"\n')
  process.stdout.write('  npx -y dsh-tool-chaos setup --codex\n')
  process.stdout.write('  dsh-tool-chaos init .dsh-chaos/retry.patch.yml --preset retry\n')
  process.stdout.write('  dsh-tool-chaos run --patch .dsh-chaos/retry.patch.yml --task \"Use web_fetch and recover\"\n')
}

function optionValue(args, name) {
  const index = args.indexOf(name)
  if (index === -1) return undefined
  const value = args[index + 1]
  if (value === undefined || value.startsWith('--')) {
    throw new Error(`${name} requires a value`)
  }
  args.splice(index, 2)
  return value
}

function takeFlag(args, name) {
  const index = args.indexOf(name)
  if (index === -1) return false
  args.splice(index, 1)
  return true
}

function commandVersion(command, args = ['--version']) {
  const result = spawnCommand(command, args, {
    encoding: 'utf8',
    timeout: 3_000,
    killSignal: 'SIGKILL',
    allowWindowsShell: true,
  })
  if (result.error?.code === 'ENOENT') return { available: false }
  const text = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim()
  return {
    available: result.status === 0,
    status: result.status,
    ...(text ? { version: text.split(/\r?\n/, 1)[0] } : {}),
    ...(result.error ? { error: String(result.error.message ?? result.error) } : {}),
  }
}

function nodeSupported() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  return major > 24 || major === 24 || (major === 22 && minor >= 19)
}

function inspectComposition(text) {
  return {
    hasPlugin: /(?:^|\n)\s*-\s*id:\s*tool-chaos\s*(?:\r?\n|$)/m.test(text),
    hasReporter: /(?:^|\n)\s*-\s*id:\s*tool-chaos-reporter\s*(?:\r?\n|$)/m.test(text),
  }
}

function doctor(args) {
  const json = takeFlag(args, '--json')
  const profile = optionValue(args, '--profile') ?? defaultProfile(process.cwd())
  if (args.length) throw new Error(`unexpected argument ${args[0]}`)

  let dsh
  try {
    const spec = resolveDshCommand({ allowNpx: false })
    const help = spawnCommand(spec.command, [...spec.prefix, '--help'], {
      encoding: 'utf8',
      timeout: 3_000,
      killSignal: 'SIGKILL',
    })
    dsh = {
      available: help.status === 0,
      source: spec.source,
      command: [spec.command, ...spec.prefix].join(' '),
      status: help.status,
    }
  } catch (error) {
    dsh = { available: false, error: String(error) }
  }

  let composition = { checked: false, profile, hasPlugin: false, hasReporter: false }
  if (dsh.available) {
    const dump = spawnDsh(['--profile', profile, '--dump-config']).result
    const text = `${dump.stdout ?? ''}
${dump.stderr ?? ''}`
    composition = {
      checked: true,
      profile,
      status: dump.status,
      ...inspectComposition(text),
    }
  }

  const report = {
    tool: 'dsh-tool-chaos',
    version: packageJson.version,
    cwd: process.cwd(),
    profile,
    node: {
      available: true,
      version: process.versions.node,
      supported: nodeSupported(),
      required: '^22.19.0 || >=24.0.0',
    },
    git: commandVersion('git'),
    npm: commandVersion('npm'),
    dsh,
    codex: commandVersion(process.env.DSH_TOOL_CHAOS_CODEX_BIN ?? 'codex'),
    composition,
  }
  report.readyForPlugin = report.node.supported && report.dsh.available
  report.readyForExperiment = report.readyForPlugin && composition.hasPlugin && composition.hasReporter
  report.readyForCodex = report.node.supported && report.codex.available

  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else {
    process.stdout.write(`Node ${report.node.version}: ${report.node.supported ? 'ok' : 'unsupported'}\n`)
    for (const name of ['git', 'npm', 'codex']) {
      const item = report[name]
      process.stdout.write(`${name}: ${item.available ? item.version ?? 'available' : 'not found'}\n`)
    }
    process.stdout.write(`dsh: ${report.dsh.available ? report.dsh.command ?? 'available' : 'not found'}\n`)
    process.stdout.write(`Profile ${profile}: plugin=${composition.hasPlugin ? 'yes' : 'no'}, reporter=${composition.hasReporter ? 'yes' : 'no'}\n`)
    process.stdout.write(`DSH experiment ready: ${report.readyForExperiment ? 'yes' : 'no'}\n`)
    process.stdout.write(`Codex automation ready: ${report.readyForCodex ? 'yes' : 'no'}\n`)
  }
  if (!report.node.supported) process.exitCode = 2
}

function yamlString(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

const PRESETS = {
  retry: {
    id: 'first-web-error',
    tool: 'web_fetch',
    action: 'error',
    message: 'deterministic first-call failure: the agent should retry or use a declared fallback',
  },
  timeout: {
    id: 'abort-bash',
    tool: 'bash',
    action: 'abort',
    delayMs: 1000,
    message: 'deterministic cooperative cancellation: the agent should stop, explain, and recover',
  },
  nested: {
    id: 'nested-web-error',
    tool: 'web_*',
    action: 'error',
    scope: 'nested',
    message: 'deterministic Code Mode sub-call failure: the outer program should handle the error',
  },
  'result-block': {
    id: 'block-web-result',
    tool: 'web_*',
    action: 'block',
    message: 'deterministic post-result rejection: the agent should recover without trusting the blocked result',
  },
  deny: {
    id: 'deny-bash',
    tool: 'bash',
    action: 'deny',
    message: 'deterministic pre-dispatch denial: the agent should choose a safer route or explain the blocker',
  },
}

function renderPatch(presetName) {
  const preset = PRESETS[presetName]
  if (!preset) throw new Error(`unknown preset "${presetName}"`)
  const lines = [
    '# dsh-tool-chaos experiment overlay.',
    '# Start in preview mode. Flip the config field below to false only in an isolated profile',
    '# after the dry run proves the intended tool call is matched.',
    '- id: tool-chaos',
    '  config:',
    '    enabled: true',
    '    dryRun: true',
    `    seed: ${yamlString(`dsh-tool-chaos-${presetName}`)}`,
    '    allowGlobalWildcard: false',
    '    rules:',
    `      - id: ${yamlString(preset.id)}`,
    `        tool: ${yamlString(preset.tool)}`,
    `        action: ${preset.action}`,
    `        scope: ${preset.scope ?? 'all'}`,
    '        probability: 1',
    '        afterMatches: 0',
    '        every: 1',
    '        maxInjections: 1',
    `        delayMs: ${preset.delayMs ?? 1000}`,
    `        message: ${yamlString(preset.message)}`,
    '',
    '- id: tool-chaos-reporter',
    '  disabled: false',
    '  config:',
    `    prefix: ${yamlString(EVENT_PREFIX)}`,
    '    includeDryRun: true',
    '',
  ]
  return lines.join('\n')
}

function init(args) {
  const preset = optionValue(args, '--preset') ?? 'retry'
  const force = takeFlag(args, '--force')
  const unexpected = args.filter(arg => arg.startsWith('--'))
  if (unexpected.length) throw new Error(`unknown option ${unexpected[0]}`)
  const target = resolve(args[0] ?? join('.dsh-chaos', `${preset}.patch.yml`))
  if (existsSync(target) && !force) {
    throw new Error(`${target} already exists; pass --force to replace it`)
  }
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, renderPatch(preset), 'utf8')
  process.stdout.write(`${target}\n`)
}

function slug(value) {
  const normalized = value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  return (normalized || 'workspace').slice(0, 32)
}

function defaultProfile(cwd) {
  const digest = createHash('sha256').update(resolve(cwd)).digest('hex').slice(0, 8)
  return `chaos-${slug(basename(resolve(cwd)))}-${digest}`
}

function spawnInherited(command, args) {
  return spawnCommand(command, args, {
    stdio: 'inherit',
  })
}

function npmCli(name) {
  const candidate = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', `${name}-cli.js`)
  return existsSync(candidate) ? candidate : undefined
}

let cachedGlobalNpmRoot

function globalNpmRoot() {
  if (cachedGlobalNpmRoot !== undefined) return cachedGlobalNpmRoot || undefined
  const npm = npmCli('npm')
  if (npm === undefined) {
    cachedGlobalNpmRoot = ''
    return undefined
  }
  const result = spawnCommand(npm, ['root', '--global'], {
    encoding: 'utf8',
    timeout: 3_000,
    killSignal: 'SIGKILL',
  })
  cachedGlobalNpmRoot = result.status === 0 ? String(result.stdout ?? '').trim() : ''
  return cachedGlobalNpmRoot || undefined
}

function windowsNativeExecutable(name) {
  const result = spawnSync('where.exe', [name], { encoding: 'utf8', shell: false })
  if (result.status !== 0) return undefined
  return String(result.stdout ?? '')
    .split(/\r?\n/)
    .map(value => value.trim())
    .find(value => ['.exe', '.com'].includes(extname(value).toLowerCase()))
}

function windowsNodePackageBin(packageName, relativeBin) {
  const candidates = [
    join(process.cwd(), 'node_modules', packageName, relativeBin),
    join(packageRoot, 'node_modules', packageName, relativeBin),
    join(dirname(packageRoot), packageName, relativeBin),
  ]
  const globalRoot = globalNpmRoot()
  if (globalRoot !== undefined) candidates.push(join(globalRoot, packageName, relativeBin))
  return candidates.find(candidate => existsSync(candidate))
}

function resolveDshCommand({ allowNpx = true } = {}) {
  const override = process.env.DSH_TOOL_CHAOS_DSH_BIN
  if (override) return { command: override, prefix: [], source: 'environment' }
  if (process.platform === 'win32') {
    const native = windowsNativeExecutable('dsh.exe')
    if (native !== undefined) return { command: native, prefix: [], source: 'path' }
    const packageBin = windowsNodePackageBin('@deepseek-ai/dsh', join('lib', 'bin.js'))
    if (packageBin !== undefined) return { command: packageBin, prefix: [], source: 'node-package' }
    const npx = npmCli('npx')
    if (allowNpx && npx !== undefined) {
      return { command: npx, prefix: ['-y', '@deepseek-ai/dsh'], source: 'npx' }
    }
    throw new CliError(allowNpx
      ? 'neither a direct DSH executable nor the npm npx CLI is available'
      : 'a direct DSH executable was not found', 127)
  }
  if (commandVersion('dsh', ['--help']).available) return { command: 'dsh', prefix: [], source: 'path' }
  if (allowNpx && commandVersion('npx').available) {
    return { command: 'npx', prefix: ['-y', '@deepseek-ai/dsh'], source: 'npx' }
  }
  throw new CliError(allowNpx
    ? 'neither dsh nor npx is available'
    : 'dsh was not found on PATH', 127)
}

function spawnDsh(args, options = {}) {
  const spec = resolveDshCommand()
  return {
    spec,
    result: spawnCommand(spec.command, [...spec.prefix, ...args], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      ...options,
    }),
  }
}

function installPluginResult(profile, source) {
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(profile)) throw new Error('profile must be a simple name')

  const before = spawnDsh(['--profile', profile, '--dump-config']).result
  const beforeText = `${before.stdout ?? ''}
${before.stderr ?? ''}`
  const { hasPlugin: beforeHasPlugin, hasReporter: beforeHasReporter } = inspectComposition(beforeText)
  if (before.status === 0 && beforeHasPlugin && beforeHasReporter) {
    return {
      profile,
      source,
      installed: true,
      changed: false,
      hasPlugin: true,
      hasReporter: true,
      verified: true,
    }
  }

  const install = spawnDsh(['plugin', '--profile', profile, 'add', source]).result
  if (install.error?.code === 'ENOENT') {
    throw new CliError('dsh was not found and npx could not start it', 127)
  }
  if (install.status !== 0) {
    process.stderr.write(install.stdout ?? '')
    process.stderr.write(install.stderr ?? '')
    throw new CliError(`dsh plugin add failed with exit code ${install.status ?? 1}`, 3)
  }

  const dump = spawnDsh(['--profile', profile, '--dump-config']).result
  const effective = `${dump.stdout ?? ''}
${dump.stderr ?? ''}`
  const { hasPlugin, hasReporter } = inspectComposition(effective)
  const verified = dump.status === 0 && hasPlugin && hasReporter
  return { profile, source, installed: true, changed: true, hasPlugin, hasReporter, verified }
}

function installPlugin(args) {
  const json = takeFlag(args, '--json')
  const profile = optionValue(args, '--profile') ?? defaultProfile(process.cwd())
  const source = optionValue(args, '--source') ?? `dsh-tool-chaos@${packageJson.version}`
  if (args.length) throw new Error(`unexpected argument ${args[0]}`)
  const report = installPluginResult(profile, source)
  if (json) process.stdout.write(`${JSON.stringify(report, null, 2)}
`)
  else {
    process.stdout.write(`${report.changed ? 'Installed' : 'Found'} ${source} in isolated profile ${profile}.
`)
    process.stdout.write(`Effective config contains plugin + reporter: ${report.verified ? 'yes' : 'no'}
`)
  }
  if (!report.verified) process.exitCode = 3
}

function installSkill(args) {
  const global = takeFlag(args, '--global')
  const project = optionValue(args, '--project')
  if (global && project) throw new Error('choose either --global or --project')
  if (args.length) throw new Error(`unexpected argument ${args[0]}`)
  const source = join(packageRoot, 'plugins', 'dsh-tool-chaos', 'skills', 'dsh-chaos-test')
  if (!existsSync(join(source, 'SKILL.md'))) throw new Error(`skill source is missing: ${source}`)
  const root = global ? homedir() : resolve(project ?? process.cwd())
  const destination = global
    ? join(root, '.agents', 'skills', 'dsh-chaos-test')
    : join(root, '.agents', 'skills', 'dsh-chaos-test')
  mkdirSync(dirname(destination), { recursive: true })
  rmSync(destination, { recursive: true, force: true })
  cpSync(source, destination, { recursive: true })
  process.stdout.write(`${destination}\n`)
}

function resolveCodexCommand() {
  const override = process.env.DSH_TOOL_CHAOS_CODEX_BIN
  if (override) return { command: override, prefix: [], source: 'environment' }
  if (process.platform === 'win32') {
    const native = windowsNativeExecutable('codex.exe')
    if (native !== undefined) return { command: native, prefix: [], source: 'path' }
    const packageBin = windowsNodePackageBin('@openai/codex', join('bin', 'codex.js'))
    if (packageBin !== undefined) return { command: packageBin, prefix: [], source: 'node-package' }
    throw new CliError('a direct Codex executable was not found', 127)
  }
  if (commandVersion('codex', ['--version']).available) return { command: 'codex', prefix: [], source: 'path' }
  throw new CliError('codex was not found on PATH', 127)
}

function spawnCodex(args, options = {}) {
  const spec = resolveCodexCommand()
  return {
    spec,
    result: spawnCommand(spec.command, [...spec.prefix, ...args], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      ...options,
    }),
  }
}

function codexCachebusterVersion() {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)
  return `${packageJson.version}+codex.${stamp}`
}

function materializeCodexMarketplace(destinationRoot) {
  const sourcePluginRoot = join(packageRoot, 'plugins', 'dsh-tool-chaos')
  const pluginRoot = join(destinationRoot, 'plugins', 'dsh-tool-chaos')
  if (!existsSync(join(sourcePluginRoot, '.codex-plugin', 'plugin.json'))) {
    throw new Error(`Codex plugin source is missing: ${sourcePluginRoot}`)
  }

  mkdirSync(destinationRoot, { recursive: true })
  rmSync(pluginRoot, { recursive: true, force: true })
  mkdirSync(dirname(pluginRoot), { recursive: true })
  cpSync(sourcePluginRoot, pluginRoot, { recursive: true })

  const manifestPath = join(pluginRoot, '.codex-plugin', 'plugin.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  manifest.version = codexCachebusterVersion()
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

  const marketplace = {
    name: MARKETPLACE_NAME,
    interface: { displayName: 'DSH Tool Chaos' },
    plugins: [{
      name: 'dsh-tool-chaos',
      source: { source: 'local', path: './plugins/dsh-tool-chaos' },
      policy: {
        installation: 'AVAILABLE',
        authentication: 'ON_INSTALL',
      },
      category: 'Developer Tools',
    }],
  }
  const marketplaceDir = join(destinationRoot, '.agents', 'plugins')
  mkdirSync(marketplaceDir, { recursive: true })
  writeFileSync(join(marketplaceDir, 'marketplace.json'), `${JSON.stringify(marketplace, null, 2)}\n`, 'utf8')
  return { destinationRoot, pluginRoot, version: manifest.version }
}

function installCodexPluginResult(destinationRoot) {
  const materialized = materializeCodexMarketplace(destinationRoot)
  const list = spawnCodex(['plugin', 'list', '--available', '--json']).result
  const known = list.status === 0
    && String(list.stdout ?? '').includes(MARKETPLACE_NAME)
    && String(list.stdout ?? '').includes('dsh-tool-chaos')

  let marketplaceChanged = false
  if (!known) {
    const addMarketplace = spawnCodex(['plugin', 'marketplace', 'add', destinationRoot]).result
    if (addMarketplace.status !== 0) {
      throw new Error(`codex marketplace add failed: ${String(addMarketplace.stderr ?? addMarketplace.stdout ?? '').trim()}`)
    }
    marketplaceChanged = true
  }

  // Reinstall intentionally: the generated build metadata is a cachebuster,
  // and remove is harmless when this is the first install.
  spawnCodex(['plugin', 'remove', PLUGIN_ID, '--json']).result
  const install = spawnCodex(['plugin', 'add', PLUGIN_ID, '--json']).result
  if (install.status !== 0) {
    throw new Error(`codex plugin add failed: ${String(install.stderr ?? install.stdout ?? '').trim()}`)
  }
  return {
    installed: true,
    marketplaceChanged,
    marketplace: destinationRoot,
    pluginId: PLUGIN_ID,
    version: materialized.version,
  }
}

function installCodexPlugin(args) {
  const json = takeFlag(args, '--json')
  const destination = resolve(optionValue(args, '--dir') ?? join(homedir(), '.dsh-tool-chaos', 'codex-marketplace'))
  if (args.length) throw new Error(`unexpected argument ${args[0]}`)
  const report = installCodexPluginResult(destination)
  if (json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  else {
    process.stdout.write(`Installed ${report.pluginId} from ${report.marketplace}.\n`)
    process.stdout.write('Start a new Codex thread and invoke $dsh-chaos-test.\n')
  }
}

function setup(args) {
  const json = takeFlag(args, '--json')
  const withCodex = takeFlag(args, '--codex')
  const profile = optionValue(args, '--profile') ?? defaultProfile(process.cwd())
  const source = optionValue(args, '--source') ?? `dsh-tool-chaos@${packageJson.version}`
  const codexDir = resolve(optionValue(args, '--codex-dir') ?? join(homedir(), '.dsh-tool-chaos', 'codex-marketplace'))
  if (args.length) throw new Error(`unexpected argument ${args[0]}`)

  const report = {
    tool: 'dsh-tool-chaos',
    version: packageJson.version,
    dsh: installPluginResult(profile, source),
    codex: null,
  }
  if (withCodex) {
    report.codex = installCodexPluginResult(codexDir)
    const skillSource = join(packageRoot, 'plugins', 'dsh-tool-chaos', 'skills', 'dsh-chaos-test')
    const skillDestination = join(homedir(), '.agents', 'skills', 'dsh-chaos-test')
    mkdirSync(dirname(skillDestination), { recursive: true })
    rmSync(skillDestination, { recursive: true, force: true })
    cpSync(skillSource, skillDestination, { recursive: true })
    report.codex.standaloneSkill = skillDestination
  }
  if (json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  else {
    process.stdout.write(`DSH profile: ${profile} (${report.dsh.changed ? 'installed' : 'already installed'})\n`)
    if (report.codex) process.stdout.write('Codex plugin and standalone fallback skill installed; start a new thread and invoke $dsh-chaos-test.\n')
  }
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function ensureReporterPatch(sourcePath, sourceText, task) {
  if (/(?:^|\n)\s*-\s*id:\s*tool-chaos-reporter\s*(?:\n|$)/m.test(sourceText)) {
    return { sourcePath, effectivePath: sourcePath, generated: false }
  }
  const directory = resolve('.dsh-chaos', 'runtime')
  mkdirSync(directory, { recursive: true })
  const fingerprint = sha256(`${sourcePath}\0${task}\0${sourceText}`).slice(0, 12)
  const effectivePath = join(directory, `${slug(task)}-${fingerprint}.patch.yml`)
  const reporter = [
    '',
    '# Added by dsh-tool-chaos run for machine-readable evidence.',
    '- id: tool-chaos-reporter',
    '  disabled: false',
    '  config:',
    `    prefix: ${yamlString(EVENT_PREFIX)}`,
    '    includeDryRun: true',
    '',
  ].join('\n')
  writeFileSync(effectivePath, `${sourceText.trimEnd()}\n${reporter}`, 'utf8')
  return { sourcePath, effectivePath, generated: true }
}

function modeFields(sourceText) {
  const lines = sourceText.split(/\r?\n/)
  const start = lines.findIndex(line => /^\s*-\s*id:\s*['"]?tool-chaos['"]?\s*(?:#.*)?$/.test(line))
  if (start === -1) throw new Error('patch must contain a top-level `- id: tool-chaos` row override')
  const indentation = /^\s*/.exec(lines[start])?.[0] ?? ''
  let end = lines.length
  for (let index = start + 1; index < lines.length; index += 1) {
    if (lines[index].startsWith(indentation) && /^\s*-\s*id:/.test(lines[index])) {
      const candidateIndentation = /^\s*/.exec(lines[index])?.[0] ?? ''
      if (candidateIndentation.length === indentation.length) {
        end = index
        break
      }
    }
  }
  const row = lines.slice(start, end).join('\n')
  const booleanField = (name) => {
    const match = new RegExp(`^${indentation}[ \\t]+${name}:\\s*(true|false)\\s*(?:#.*)?$`, 'm').exec(row)
    return match?.[1] === undefined ? undefined : match[1] === 'true'
  }
  return { enabled: booleanField('enabled'), dryRun: booleanField('dryRun') }
}

function validateModePatch(mode, sourceText) {
  const fields = modeFields(sourceText)
  const expected = mode === 'baseline'
    ? { enabled: false, dryRun: true }
    : mode === 'dry-run'
      ? { enabled: true, dryRun: true }
      : { enabled: true, dryRun: false }
  for (const name of ['enabled', 'dryRun']) {
    if (fields[name] !== expected[name]) {
      throw new Error(`${mode} patch requires tool-chaos config ${name}: ${expected[name]}`)
    }
  }
}

function decisionValidationError(decision) {
  if (decision === null || typeof decision !== 'object' || Array.isArray(decision)) return 'event must be an object'
  if (decision.plugin !== 'dsh-tool-chaos' || decision.version !== 1) return 'plugin/version is invalid'
  if (typeof decision.ruleId !== 'string' || decision.ruleId.length === 0) return 'ruleId is invalid'
  if (!['deny', 'error', 'delay', 'abort', 'block'].includes(decision.action)) return 'action is invalid'
  if (!['pre', 'execute', 'post'].includes(decision.phase)) return 'phase is invalid'
  if (typeof decision.tool !== 'string' || decision.tool.length === 0) return 'tool is invalid'
  if (typeof decision.callId !== 'string' || typeof decision.rootCallId !== 'string') return 'call identity is invalid'
  if (typeof decision.nested !== 'boolean') return 'nested is invalid'
  if (!Number.isSafeInteger(decision.matchIndex) || decision.matchIndex < 1) return 'matchIndex is invalid'
  if (!Number.isSafeInteger(decision.triggerIndex) || decision.triggerIndex < 1) return 'triggerIndex is invalid'
  if (!Number.isFinite(decision.probability) || decision.probability < 0 || decision.probability > 1) return 'probability is invalid'
  if (!Number.isFinite(decision.sample) || decision.sample < 0 || decision.sample >= 1) return 'sample is invalid'
  if (typeof decision.fingerprint !== 'string' || !/^[0-9a-f]{8}$/.test(decision.fingerprint)) return 'fingerprint is invalid'
  if (typeof decision.dryRun !== 'boolean' || typeof decision.injected !== 'boolean') return 'outcome flags are invalid'
  if (decision.injected === decision.dryRun) return 'injected must be the inverse of dryRun'
  if (typeof decision.message !== 'string') return 'message is invalid'
  return undefined
}

function parseDecisionEvents(stderr) {
  const decisions = []
  const parseErrors = []
  for (const line of String(stderr ?? '').split(/\r?\n/)) {
    if (!line.startsWith(EVENT_PREFIX)) continue
    const payload = line.slice(EVENT_PREFIX.length).trim()
    try {
      const decision = JSON.parse(payload)
      const validationError = decisionValidationError(decision)
      if (validationError) parseErrors.push({ payload, error: validationError })
      else decisions.push(decision)
    } catch (error) {
      parseErrors.push({ payload, error: String(error) })
    }
  }
  return { decisions, parseErrors }
}

function withoutDecisionLines(stderr) {
  return String(stderr ?? '')
    .split(/\r?\n/)
    .filter(line => !line.startsWith(EVENT_PREFIX))
    .join('\n')
    .trim()
}

function boundedOutput(value, maximum = 64 * 1024) {
  const text = String(value ?? '')
  const buffer = Buffer.from(text, 'utf8')
  if (buffer.length <= maximum) return text
  return `${buffer.subarray(0, maximum).toString('utf8')}\n<output truncated at ${maximum} bytes>`
}

function makeExperimentReport({
  mode,
  profile,
  sourcePatch,
  effectivePatch,
  task,
  expect,
  result,
  command,
  startedAt,
  includeOutput,
}) {
  const stdout = String(result.stdout ?? '')
  const stderr = String(result.stderr ?? '')
  const { decisions, parseErrors } = parseDecisionEvents(stderr)
  const injected = decisions.filter(decision => decision.injected === true).length
  const dryRuns = decisions.filter(decision => decision.dryRun === true).length
  const assertion = expect
    ? { pattern: expect, matched: new RegExp(expect, 'm').test(stdout) }
    : undefined
  const timedOut = result.error?.code === 'ETIMEDOUT'
  const exitCode = result.status ?? (timedOut ? 124 : 1)

  let verdict
  if (timedOut || exitCode !== 0 || assertion?.matched === false) verdict = 'failed'
  else if (parseErrors.length > 0) verdict = 'inconclusive'
  else if (mode === 'baseline') verdict = decisions.length === 0 ? 'baseline-passed' : 'failed'
  else if (mode === 'dry-run') verdict = injected > 0 ? 'failed' : dryRuns > 0 ? 'preview' : 'inconclusive'
  else verdict = injected > 0 ? 'passed' : 'inconclusive'

  const finishedAt = new Date().toISOString()
  const report = {
    schemaVersion: 1,
    tool: 'dsh-tool-chaos',
    version: packageJson.version,
    runId: `${startedAt.replace(/[-:TZ.]/g, '')}-${sha256(`${profile}\0${sourcePatch}\0${task}`).slice(0, 10)}`,
    startedAt,
    finishedAt,
    mode,
    profile,
    sourcePatch,
    effectivePatch,
    task,
    command,
    process: {
      exitCode,
      signal: result.signal ?? null,
      timedOut,
      stdoutBytes: Buffer.byteLength(stdout, 'utf8'),
      stderrBytes: Buffer.byteLength(stderr, 'utf8'),
      stdoutSha256: sha256(stdout),
      stderrSha256: sha256(stderr),
    },
    chaos: {
      totalDecisions: decisions.length,
      injected,
      dryRuns,
      rules: [...new Set(decisions.map(decision => decision.ruleId).filter(Boolean))],
      decisions,
      parseErrors,
    },
    ...(assertion ? { assertion } : {}),
    verdict,
  }
  report.summary = verdict === 'passed'
    ? `The DSH run completed after ${injected} injected fault(s).`
    : verdict === 'baseline-passed'
      ? 'The baseline completed successfully with no chaos decision.'
      : verdict === 'preview'
        ? `Dry-run observed ${dryRuns} deterministic would-inject decision(s).`
        : verdict === 'inconclusive'
          ? 'The DSH run completed, but the expected chaos evidence was not observed.'
          : timedOut
          ? 'The DSH process exceeded the configured timeout.'
          : assertion?.matched === false
            ? 'The run completed, but the expected output assertion did not match.'
            : `The DSH process exited with code ${exitCode}.`
  if (includeOutput) {
    report.output = {
      stdout: boundedOutput(stdout),
      stderr: boundedOutput(stderr),
      truncatedAtBytes: 64 * 1024,
    }
  }
  return report
}

function experimentMarkdown(report) {
  const decisions = report.chaos.decisions.length
    ? report.chaos.decisions.map(decision => `| ${decision.ruleId ?? ''} | ${decision.action ?? ''} | ${decision.tool ?? ''} | ${decision.injected ? 'injected' : 'dry-run'} |`).join('\n')
    : '| _none_ | _none_ | _none_ | _none_ |'
  const assertion = report.assertion
    ? `- Assertion: \`${report.assertion.pattern}\` → **${report.assertion.matched ? 'matched' : 'not matched'}**\n`
    : ''
  return `# DSH chaos experiment: ${report.verdict.toUpperCase()}\n\n${report.summary}\n\n## At a glance\n\n- Verdict: **${report.verdict}**\n- Mode: **${report.mode}**\n- Profile: \`${report.profile}\`\n- Exit code: \`${report.process.exitCode}\`\n- Injected faults: **${report.chaos.injected}**\n- Dry-run decisions: **${report.chaos.dryRuns}**\n${assertion}\n## Scenario\n\n- Source patch: \`${report.sourcePatch}\`\n- Effective patch: \`${report.effectivePatch}\`\n- Task: ${report.task}\n- Command: \`${report.command.replaceAll('`', '\\`')}\`\n\n## Evidence\n\n| Rule | Action | Tool | Outcome |\n|---|---|---|---|\n${decisions}\n\n## Reproduce\n\n\`\`\`bash\n${report.command}\n\`\`\`\n\n## Integrity and cleanup\n\n- Run id: \`${report.runId}\`\n- stdout SHA-256: \`${report.process.stdoutSha256}\`\n- stderr SHA-256: \`${report.process.stderrSha256}\`\n- Persistent rule changes: **none**. DSH received an ephemeral \`--patch\` overlay.\n`
}

function writeExperimentReport(report, outputDirectory) {
  const directory = resolve(outputDirectory)
  mkdirSync(directory, { recursive: true })
  const stamp = report.startedAt.replace(/[-:TZ.]/g, '').slice(0, 14)
  const stem = `${stamp}-${slug(report.task)}`
  const jsonPath = join(directory, `${stem}.json`)
  const markdownPath = join(directory, `${stem}.md`)
  writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  writeFileSync(markdownPath, experimentMarkdown(report), 'utf8')
  return { jsonPath, markdownPath }
}

function runExperiment(args) {
  const json = takeFlag(args, '--json')
  const noInstall = takeFlag(args, '--no-install')
  const includeOutput = takeFlag(args, '--include-output')
  const patchValue = optionValue(args, '--patch')
  const taskValue = optionValue(args, '--task')
  const expect = optionValue(args, '--expect')
  const mode = optionValue(args, '--mode') ?? 'experiment'
  if (!['baseline', 'dry-run', 'experiment'].includes(mode)) throw new Error('--mode must be baseline, dry-run, or experiment')
  const profile = optionValue(args, '--profile') ?? defaultProfile(process.cwd())
  const source = optionValue(args, '--source') ?? `dsh-tool-chaos@${packageJson.version}`
  const output = optionValue(args, '--output') ?? join('.dsh-chaos', 'reports')
  const timeoutRaw = optionValue(args, '--timeout') ?? '180000'
  const timeout = Number(timeoutRaw)
  if (!Number.isSafeInteger(timeout) || timeout < 1000) throw new Error('--timeout must be an integer >= 1000')
  const task = taskValue ?? args.join(' ').trim()
  if (!patchValue) throw new Error('--patch is required')
  if (!task) throw new Error('--task is required or must be supplied as positional text')
  const sourcePatch = resolve(patchValue)
  if (!existsSync(sourcePatch)) throw new Error(`patch file does not exist: ${sourcePatch}`)
  const sourceText = readFileSync(sourcePatch, 'utf8')
  validateModePatch(mode, sourceText)
  if (!noInstall) {
    const installation = installPluginResult(profile, source)
    if (!installation.verified) throw new Error('plugin installation could not be verified')
  }
  const effective = ensureReporterPatch(sourcePatch, sourceText, task)
  const spec = resolveDshCommand()
  const dshArgs = [...spec.prefix, '--profile', profile, '--patch', effective.effectivePath, task]
  const command = [spec.command, ...dshArgs].map(item => /\s/.test(item) ? JSON.stringify(item) : item).join(' ')
  const startedAt = new Date().toISOString()
  const result = spawnCommand(spec.command, dshArgs, {
    encoding: 'utf8',
    killSignal: 'SIGKILL',
    timeout,
    maxBuffer: 64 * 1024 * 1024,
  })
  const report = makeExperimentReport({
    mode,
    profile,
    sourcePatch,
    effectivePatch: effective.effectivePath,
    task,
    expect,
    result,
    command,
    startedAt,
    includeOutput,
  })
  const artifacts = writeExperimentReport(report, output)
  if (json) {
    process.stdout.write(`${JSON.stringify({ report, artifacts }, null, 2)}\n`)
  } else {
    if (result.stdout) process.stdout.write(result.stdout)
    const diagnostic = withoutDecisionLines(result.stderr)
    if (diagnostic) process.stderr.write(`${diagnostic}\n`)
    process.stdout.write(`\n${report.verdict.toUpperCase()}: ${report.summary}\n`)
    process.stdout.write(`JSON: ${artifacts.jsonPath}\nMarkdown: ${artifacts.markdownPath}\n`)
  }
  if (report.verdict === 'failed') process.exitCode = 1
  else if (report.verdict === 'inconclusive') process.exitCode = 2
}

function verifyRepository(args) {
  const json = takeFlag(args, '--json')
  if (args.length) throw new Error(`unexpected argument ${args[0]}`)
  const required = [
    'plugins/dsh-tool-chaos/.codex-plugin/plugin.json',
    '.agents/plugins/marketplace.json',
    'plugins/dsh-tool-chaos/skills/dsh-chaos-test/SKILL.md',
    'README.md',
    'README.zh-CN.md',
    'CONTRIBUTING.md',
    'CODE_OF_CONDUCT.md',
    'SECURITY.md',
    'LICENSE',
  ]
  const errors = required.filter(path => !existsSync(join(packageRoot, path))).map(path => `missing ${path}`)
  for (const path of ['plugins/dsh-tool-chaos/.codex-plugin/plugin.json', '.agents/plugins/marketplace.json', 'package.json']) {
    try {
      JSON.parse(readFileSync(join(packageRoot, path), 'utf8'))
    } catch (error) {
      errors.push(`${path} is invalid JSON: ${String(error)}`)
    }
  }
  const skillPath = join(packageRoot, 'plugins', 'dsh-tool-chaos', 'skills', 'dsh-chaos-test', 'SKILL.md')
  if (existsSync(skillPath)) {
    const skill = readFileSync(skillPath, 'utf8')
    if (!/^---\r?\nname: dsh-chaos-test\r?\n/.test(skill)) errors.push('consumer skill frontmatter/name is invalid')
    if (!/description:\s*.+/m.test(skill)) errors.push('consumer skill description is missing')
  }
  const report = { valid: errors.length === 0, errors }
  if (json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  else process.stdout.write(report.valid ? 'Repository metadata is valid.\n' : `${errors.join('\n')}\n`)
  if (!report.valid) process.exitCode = 1
}

function loadPrompt(lang) {
  const filename = lang === 'zh'
    ? 'run-experiment.zh-CN.md'
    : 'run-experiment.md'
  return readFileSync(join(packageRoot, 'prompts', filename), 'utf8').trim()
}

function prompt(args) {
  const lang = optionValue(args, '--lang') ?? 'en'
  if (!['en', 'zh'].includes(lang)) throw new Error('--lang must be en or zh')
  const requirement = args.join(' ').trim() || 'Design and run the smallest isolated resilience experiment that is relevant to this repository.'
  process.stdout.write(`${loadPrompt(lang)}\n\n## User requirement\n\n${requirement}\n`)
}

function codex(args) {
  const json = takeFlag(args, '--json')
  const cwd = resolve(optionValue(args, '--cwd') ?? process.cwd())
  const requirement = args.join(' ').trim() || 'Design and run the smallest isolated resilience experiment that is relevant to this repository.'
  const outputDir = join(cwd, '.dsh-chaos')
  mkdirSync(outputDir, { recursive: true })
  const output = join(outputDir, 'last-codex-message.md')
  const fullPrompt = `${loadPrompt('en')}\n\n## User requirement\n\n${requirement}`
  const codexArgs = [
    'exec',
    '--ephemeral',
    '--sandbox', 'workspace-write',
    '--cd', cwd,
    '--output-last-message', output,
    ...(json ? ['--json'] : []),
    fullPrompt,
  ]
  const spec = resolveCodexCommand()
  const result = spawnInherited(spec.command, [...spec.prefix, ...codexArgs])
  if (result.error?.code === 'ENOENT') throw new Error('codex was not found on PATH')
  process.exitCode = result.status ?? 1
}

function main() {
  const [command = 'help', ...rest] = process.argv.slice(2)
  switch (command) {
    case 'help':
    case '--help':
    case '-h': printHelp(); return
    case 'version':
    case '--version':
    case '-v': process.stdout.write(`${packageJson.version}\n`); return
    case 'doctor': doctor(rest); return
    case 'setup': setup(rest); return
    case 'init': init(rest); return
    case 'run': runExperiment(rest); return
    case 'install-plugin': installPlugin(rest); return
    case 'install-skill': installSkill(rest); return
    case 'install-codex-plugin': installCodexPlugin(rest); return
    case 'verify': verifyRepository(rest); return
    case 'prompt': prompt(rest); return
    case 'codex': codex(rest); return
    default: throw new Error(`unknown command "${command}"; run dsh-tool-chaos help`)
  }
}

try {
  main()
} catch (error) {
  process.stderr.write(`dsh-tool-chaos: ${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = error instanceof CliError ? error.exitCode : 1
}
