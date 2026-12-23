# Releasing

PR CI installs locked dependencies, typechecks, tests, builds, audits production dependencies, and imports an installed npm tarball to exercise MCP initialization without contacting the Deva API.

Bump `version` in `package.json` and `package-lock.json`, merge, then push a matching stable `vX.Y.Z` tag. `publish.yml` checks that the tag equals the package version, runs tests, and publishes with provenance. The 0.2.0 tag never reached npm, so 0.2.1 is the first release after 0.1.1.

npm trusted publisher (package Settings → Trusted Publisher): organization `Deva-me-AI`, repository `mcp-server`, workflow filename `publish.yml`, environment left blank (the workflow declares none). A mismatch makes `npm publish` fail with a misleading `E404` on PUT.

After publishing, verify the registry copy: `node scripts/smoke-pack.mjs @deva-me/mcp-server@X.Y.Z`.
