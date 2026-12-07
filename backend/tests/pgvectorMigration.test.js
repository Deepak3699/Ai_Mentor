import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const migration = require("../migrations/20261206190000-enable-pgvector-extension.cjs");

function createHarness({
  available = true,
  defaultVersion = "0.5.0",
  installedVersion = null,
  createError = null,
} = {}) {
  let currentInstalledVersion = installedVersion;
  let createCalls = 0;
  let transactionCalls = 0;

  const sequelize = {
    async transaction(callback) {
      transactionCalls += 1;
      return callback({});
    },

    async query(sql) {
      if (sql.includes("pg_available_extensions")) {
        return [
          available
            ? [{ name: "vector", default_version: defaultVersion }]
            : [],
          {},
        ];
      }

      if (sql.includes("pg_extension")) {
        return [
          currentInstalledVersion
            ? [{ extversion: currentInstalledVersion }]
            : [],
          {},
        ];
      }

      if (sql.includes("CREATE EXTENSION")) {
        createCalls += 1;

        if (createError) {
          throw createError;
        }

        currentInstalledVersion = defaultVersion;
        return [[], {}];
      }

      throw new Error(`Unexpected query: ${sql}`);
    },
  };

  return {
    queryInterface: { sequelize },
    get createCalls() {
      return createCalls;
    },
    get transactionCalls() {
      return transactionCalls;
    },
  };
}

test("installs pgvector when it is available", async () => {
  const harness = createHarness();

  await migration.up(harness.queryInterface);

  assert.equal(harness.createCalls, 1);
});

test("does not install pgvector again when migration is repeated", async () => {
  const harness = createHarness();

  await migration.up(harness.queryInterface);
  await migration.up(harness.queryInterface);

  assert.equal(harness.createCalls, 1);
  assert.equal(harness.transactionCalls, 2);
});

test("fails when pgvector is not available", async () => {
  const harness = createHarness({ available: false });

  await assert.rejects(
    migration.up(harness.queryInterface),
    /pgvector is not available/,
  );

  assert.equal(harness.createCalls, 0);
});

test("rejects an installed version below 0.5.0", async () => {
  const harness = createHarness({
    installedVersion: "0.4.9",
  });

  await assert.rejects(
    migration.up(harness.queryInterface),
    /0.5.0 or newer is required/,
  );

  assert.equal(harness.createCalls, 0);
});

test("rejects an available version below 0.5.0", async () => {
  const harness = createHarness({
    defaultVersion: "0.4.9",
  });

  await assert.rejects(
    migration.up(harness.queryInterface),
    /0.5.0 or newer is required/,
  );

  assert.equal(harness.createCalls, 0);
});

test("shows an actionable error when permissions are insufficient", async () => {
  const permissionError = Object.assign(
    new Error("permission denied"),
    { code: "42501" },
  );

  const harness = createHarness({
    createError: permissionError,
  });

  await assert.rejects(
    migration.up(harness.queryInterface),
    (error) => {
      assert.match(error.message, /Insufficient privileges/);
      assert.equal(error.cause, permissionError);
      return true;
    },
  );
});

test("does not drop pgvector during rollback", async () => {
  let queryCalls = 0;

  const sequelize = {
    async query() {
      queryCalls += 1;
    },
  };

  await assert.doesNotReject(() => migration.down({ sequelize }));

  assert.equal(queryCalls, 0);
});
test("does not reinstall pgvector when a supported version is already installed", async () => {
  const harness = createHarness({
    installedVersion: "0.8.0",
  });

  await migration.up(harness.queryInterface);

  assert.equal(harness.createCalls, 0);
});

test("fails when pgvector installation does not produce a supported version", async () => {
  const harness = createHarness({
    defaultVersion: "0.8.0",
  });

  const originalQuery = harness.queryInterface.sequelize.query;

  harness.queryInterface.sequelize.query = async (sql) => {
    if (sql.includes("pg_extension")) {
      return [[], {}];
    }

    return originalQuery(sql);
  };

  await assert.rejects(
    migration.up(harness.queryInterface),
    /0.5.0 or newer is required/,
  );

  assert.equal(harness.createCalls, 1);
});