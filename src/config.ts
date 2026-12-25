import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildDefaultToolPolicyConfig, normalizeToolPolicyConfig } from "./tool-policy.js";
import type { ToolPolicyConfig } from "./tool-policy.js";

export type LogLevel = "error" | "warn" | "info" | "debug";

export interface AgentProfileConfig {
  name?: string;
  api_key?: string;
}

export interface DevaMcpConfigFile {
  profile: string;
  api_base: string;
  agents: Record<string, AgentProfileConfig>;
  defaults: {
    timeout_ms: number;
  };
  tool_policy: ToolPolicyConfig;
}

export interface RuntimeConfig {
  apiBase: string;
  profile: string;
  apiKey?: string;
  timeoutMs: number;
  logLevel: LogLevel;
  configPath: string;
  configFile: DevaMcpConfigFile;
  toolPolicy: ToolPolicyConfig;
}

const DEFAULT_API_BASE = "https://api.deva.me";
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_PROFILE = "default";
const DEFAULT_LOG_LEVEL: LogLevel = "info";

function parseLogLevel(value: string | undefined): LogLevel {
  if (value === "error" || value === "warn" || value === "info" || value === "debug") {
    return value;
  }
  return DEFAULT_LOG_LEVEL;
}

function resolveConfigPath(): string {
  const fromEnv = process.env.DEVA_MCP_CONFIG_PATH;
  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv;
  }

  return path.join(os.homedir(), ".deva-mcp", "config.json");
}

function buildDefaultFile(): DevaMcpConfigFile {
  return {
    profile: DEFAULT_PROFILE,
    api_base: DEFAULT_API_BASE,
    agents: {
      [DEFAULT_PROFILE]: {}
    },
    defaults: {
      timeout_ms: DEFAULT_TIMEOUT_MS
    },
    tool_policy: buildDefaultToolPolicyConfig()
  };
}

export async function loadConfig(): Promise<RuntimeConfig> {
  const configPath = resolveConfigPath();
  let fileConfig = buildDefaultFile();

  try {
    const raw = await readFile(configPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<DevaMcpConfigFile>;

    fileConfig = {
      profile: parsed.profile ?? DEFAULT_PROFILE,
      api_base: parsed.api_base ?? DEFAULT_API_BASE,
      agents: parsed.agents ?? { [DEFAULT_PROFILE]: {} },
      defaults: {
        timeout_ms: parsed.defaults?.timeout_ms ?? DEFAULT_TIMEOUT_MS
      },
      tool_policy: normalizeToolPolicyConfig(parsed.tool_policy)
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      // Never overwrite an existing file: it may hold API keys that cannot be recovered.
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Cannot read config file ${configPath}: ${reason}. Fix or remove the file and restart; it was left untouched.`, { cause: error });
    }
    await saveConfigFile(configPath, fileConfig);
  }

  const profile = process.env.DEVA_MCP_PROFILE ?? fileConfig.profile ?? DEFAULT_PROFILE;
  const apiBase = process.env.DEVA_API_BASE ?? fileConfig.api_base ?? DEFAULT_API_BASE;
  const timeoutMs = Number(process.env.DEVA_MCP_TIMEOUT_MS ?? fileConfig.defaults.timeout_ms ?? DEFAULT_TIMEOUT_MS);
  const logLevel = parseLogLevel(process.env.DEVA_MCP_LOG_LEVEL);

  const profileData = fileConfig.agents[profile] ?? {};
  const apiKey = process.env.DEVA_API_KEY ?? profileData.api_key;

  if (!fileConfig.agents[profile]) {
    fileConfig.agents[profile] = {};
  }

  return {
    apiBase,
    profile,
    apiKey,
    timeoutMs,
    logLevel,
    configPath,
    configFile: fileConfig,
    toolPolicy: fileConfig.tool_policy
  };
}

/**
 * Writes the config with mode 0600. The explicit chmod also tightens a file created earlier
 * with looser permissions, since `mode` only applies when the file is created.
 */
export async function saveConfigFile(configPath: string, config: DevaMcpConfigFile): Promise<void> {
  await mkdir(path.dirname(configPath), { recursive: true, mode: 0o700 });
  // Tighten an existing file before writing the key into it.
  await chmod(configPath, 0o600).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
  await writeFile(configPath, JSON.stringify(config, null, 2), { mode: 0o600 });
  await chmod(configPath, 0o600);
}

/** Persists the API key; the in-memory config is only updated once the write succeeded. */
export async function saveApiKey(config: RuntimeConfig, apiKey: string, name?: string): Promise<void> {
  const next = structuredClone(config.configFile);
  next.profile = config.profile;
  next.agents[config.profile] ??= {};
  next.agents[config.profile].api_key = apiKey;
  if (name) {
    next.agents[config.profile].name = name;
  }

  await saveConfigFile(config.configPath, next);
  config.configFile = next;
}

export function redactApiKey(value: string | undefined): string {
  if (!value) {
    return "<none>";
  }

  if (value.length <= 8) {
    return "****";
  }

  return `${value.slice(0, 5)}***${value.slice(-3)}`;
}
