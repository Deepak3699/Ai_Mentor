"use strict";

const MINIMUM_PGVECTOR_VERSION = "0.5.0";

function compareVersions(actual, minimum) {
  const a = actual.split(".").map(Number);
  const b = minimum.split(".").map(Number);

  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const difference = (a[i] || 0) - (b[i] || 0);

    if (difference !== 0) return difference;
  }

  return 0;
}

module.exports = {
  async up(queryInterface) {
    const sequelize = queryInterface.sequelize;

    await sequelize.transaction(async (transaction) => {
      const [available] = await sequelize.query(
        `SELECT name, default_version, installed_version
         FROM pg_available_extensions
         WHERE name = 'vector';`,
        { transaction },
      );

      if (available.length === 0) {
        throw new Error(
          "pgvector is not available on this PostgreSQL server. Install the pgvector package on local PostgreSQL, or check whether your managed database provider supports the vector extension.",
        );
      }

      const [installed] = await sequelize.query(
        `SELECT extversion
         FROM pg_extension
         WHERE extname = 'vector';`,
        { transaction },
      );

      if (installed.length > 0) {
        const version = installed[0].extversion;

        if (compareVersions(version, MINIMUM_PGVECTOR_VERSION) < 0) {
          throw new Error(
            `pgvector ${MINIMUM_PGVECTOR_VERSION} or newer is required. Installed version: ${version}.`,
          );
        }

        return;
      }

      if (
        compareVersions(
          available[0].default_version,
          MINIMUM_PGVECTOR_VERSION,
        ) < 0
      ) {
        throw new Error(
          `pgvector ${MINIMUM_PGVECTOR_VERSION} or newer is required. Available version: ${available[0].default_version}.`,
        );
      }

      try {
        await sequelize.query(
          "CREATE EXTENSION IF NOT EXISTS vector;",
          { transaction },
        );
      } catch (error) {
        const errorCode =
          error.original?.code || error.parent?.code || error.code;

        if (errorCode === "42501") {
          throw new Error(
            "Insufficient privileges to enable pgvector. Ask your database owner or provider for a role permitted to create the vector extension.",
            { cause: error },
          );
        }

        throw error;
      }

      const [verified] = await sequelize.query(
        `SELECT extversion
         FROM pg_extension
         WHERE extname = 'vector';`,
        { transaction },
      );

      if (
        verified.length === 0 ||
        compareVersions(
          verified[0].extversion,
          MINIMUM_PGVECTOR_VERSION,
        ) < 0
      ) {
        throw new Error(
          `pgvector ${MINIMUM_PGVECTOR_VERSION} or newer is required. Installed version: ${verified[0]?.extversion ?? "not installed"}.`,
        );
      }
    });
  },

  async down() {
    // Intentionally do not drop pgvector.
    // Other database objects may depend on this shared extension.
    // Keeping the extension avoids destructive rollback behavior.
  },
};
