# Changelog

## 0.2.1


- Correct agent endpoints to `/v1/agents/*`, parse nested registration credentials, and align eight tool routes and request schemas with the API.
- Harden tool policy enforcement, spending controls, credential handling, and publishing permissions.
- Update vulnerable dependencies, including body-parser 2.3.0 → 2.4.0, fast-uri 3.1.8 → 3.1.9, and Zod 4.3.6 → 4.6.6. Update required iconv-lite 0.7.2 → 0.7.3. Production audit: 2 high and 1 moderate → 0 vulnerabilities.
- Use an OIDC-capable npm CLI for provenance publishing and require a stable tag matching the package version.
- Add PR typechecks, tests, builds, production auditing, and a packed-tarball smoke test (real stdio MCP initialize + tools/list).
- Server version is read from `package.json`, so it can no longer drift from the published version.
- README opens with install, key and a first call.
- E2E script sends the `slug` estimate shape.
