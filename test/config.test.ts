import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  const prev = process.env.DEVA_MCP_CONFIG_PATH;
  afterEach(() => {
    if (prev === undefined) delete process.env.DEVA_MCP_CONFIG_PATH;
    else process.env.DEVA_MCP_CONFIG_PATH = prev;
  });

  it("does not overwrite a config file that fails to parse", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "deva-cfg-"));
    const file = path.join(dir, "config.json");
    const broken = '{"agents":{"default":{"api_key":"deva_secret"},},}';
    await writeFile(file, broken);
    process.env.DEVA_MCP_CONFIG_PATH = file;

    await expect(loadConfig()).rejects.toThrow(/config/i);
    expect(await readFile(file, "utf8")).toBe(broken);
  });

  it("creates defaults when the file is missing", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "deva-cfg-"));
    const file = path.join(dir, "sub", "config.json");
    process.env.DEVA_MCP_CONFIG_PATH = file;
    await loadConfig();
    expect(JSON.parse(await readFile(file, "utf8")).profile).toBe("default");
  });
});
