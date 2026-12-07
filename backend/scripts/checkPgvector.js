import { sequelize, connectDB } from "../config/db.js";

const MINIMUM_VERSION = "0.5.0";

function compareVersions(actual, minimum) {
  const a = actual.split(".").map(Number);
  const b = minimum.split(".").map(Number);

  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const difference = (a[i] || 0) - (b[i] || 0);

    if (difference !== 0) return difference;
  }

  return 0;
}

async function checkPgvector() {
  let exitCode = 0;

  try {
    await connectDB();

    const [available] = await sequelize.query(
      `SELECT name, default_version, installed_version
       FROM pg_available_extensions
       WHERE name = 'vector';`,
    );

    const [installed] = await sequelize.query(
      `SELECT extversion
       FROM pg_extension
       WHERE extname = 'vector';`,
    );

    if (available.length === 0) {
      if (process.env.NEON_DATABASE_URL) {
        throw new Error(
          "The vector extension is not available on this Neon database. Check whether your Neon provider/compute supports pgvector and consult its extension support documentation.",
        );
      }

      throw new Error(
        "The pgvector package is not installed or is not available on this PostgreSQL server. Install the pgvector package matching your PostgreSQL version, then retry.",
      );
    }

    console.log("pgvector is available on this PostgreSQL server.");

    if (installed.length > 0) {
      const version = installed[0].extversion;

      console.log(`Installed version: ${version}`);

      if (compareVersions(version, MINIMUM_VERSION) < 0) {
        throw new Error(
          `pgvector ${MINIMUM_VERSION} or newer is required. Installed version: ${version}.`,
        );
      }

      console.log("pgvector preflight passed.");
      console.log(`Minimum required version: ${MINIMUM_VERSION}`);
      return;
    }

    console.log("Installed version: Not installed yet.");
    console.log(`Available default version: ${available[0].default_version}`);

    if (
      compareVersions(available[0].default_version, MINIMUM_VERSION) < 0
    ) {
      throw new Error(
        `pgvector ${MINIMUM_VERSION} or newer is required. Available version: ${available[0].default_version}.`,
      );
    }

    const [permissions] = await sequelize.query(
      `SELECT
         r.rolsuper,
         has_database_privilege(
           current_user,
           current_database(),
           'CREATE'
         ) AS can_create_in_database,
         v.superuser AS extension_requires_superuser,
         v.trusted AS extension_is_trusted
       FROM pg_roles r
       CROSS JOIN LATERAL (
         SELECT superuser, trusted
         FROM pg_available_extension_versions
         WHERE name = 'vector'
           AND version = $1
         LIMIT 1
       ) v
       WHERE r.rolname = current_user;`,
      { bind: [available[0].default_version] },
    );

    if (permissions.length === 0) {
      throw new Error(
        "Could not determine whether the current database role can enable pgvector. Ask your database administrator to verify extension permissions.",
      );
    }

    const role = permissions[0];

    const canEnable =
      role.rolsuper ||
      (!role.extension_requires_superuser &&
        role.extension_is_trusted &&
        role.can_create_in_database);

    if (!canEnable) {
      throw new Error(
        "Insufficient privileges to enable pgvector. Ask your database owner or provider for a role permitted to create the vector extension.",
      );
    }

    console.log(
      "Current database role has the privileges required to enable pgvector.",
    );
    console.log("pgvector is available but not installed yet.");
    console.log("Run the database migration to enable it.");
    console.log("pgvector preflight passed.");
    console.log(`Minimum required version: ${MINIMUM_VERSION}`);
  } catch (error) {
    console.error("pgvector preflight failed:", error.message);
    exitCode = 1;
  } finally {
    try {
      await sequelize.close();
    } catch (error) {
      console.error("Database connection close failed:", error.message);
      exitCode = 1;
    }
  }

  if (exitCode !== 0) {
    process.exitCode = exitCode;
  }
}

checkPgvector();
