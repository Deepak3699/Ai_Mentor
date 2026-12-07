"use strict";

const TABLE_NAME = "AIVideos";
const MIGRATION_NAME = "20261204120000-add-voice-settings-to-aivideos.cjs";
const NEW_INDEX_NAME = "aivideos_voice_settings_unique";
const OLD_INDEX_NAME = "aivideos_course_lesson_celebrity_unique";

const OLD_INDEX_FIELDS = ["courseId", "lessonId", "celebrity"];

const NEW_INDEX_FIELDS = [
  "courseId",
  "lessonId",
  "celebrity",
  "voiceId",
  "speechRate",
  "speechPitch",
  "language",
];

const voiceColumns = {
  voiceId: {
    type: "STRING",
    allowNull: false,
    defaultValue: "en-US-GuyNeural",
  },
  speechRate: {
    type: "STRING",
    allowNull: false,
    defaultValue: "+0%",
  },
  speechPitch: {
    type: "STRING",
    allowNull: false,
    defaultValue: "+0Hz",
  },
  language: {
    type: "STRING",
    allowNull: false,
    defaultValue: "English",
  },
};

const getIndexFields = (index) =>
  index.fields.map((field) => field.attribute || field.name);

const hasExactUniqueIndex = (indexes, fields) =>
  indexes.some((index) => {
    if (!index.unique) return false;

    const indexFields = getIndexFields(index);

    return (
      indexFields.length === fields.length &&
      fields.every((field) => indexFields.includes(field))
    );
  });

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();

    const tableExists = tables.some(
      (table) =>
        (typeof table === "string" ? table : table.tableName).toLowerCase() ===
        TABLE_NAME.toLowerCase(),
    );

    if (!tableExists) {
      throw new Error("AIVideos table does not exist.");
    }

    const columns = await queryInterface.describeTable(TABLE_NAME);

    for (const [columnName, definition] of Object.entries(voiceColumns)) {
      if (!columns[columnName]) {
        await queryInterface.addColumn(TABLE_NAME, columnName, {
          ...definition,
          type: Sequelize.STRING,
        });

        await queryInterface.recordOwnership(
          MIGRATION_NAME,
          "column",
          `${TABLE_NAME}.${columnName}`,
        );
      }
    }

    const indexes = await queryInterface.showIndex(TABLE_NAME);

    const oldIndex = indexes.find(
      (index) =>
        index.unique &&
        getIndexFields(index).length === OLD_INDEX_FIELDS.length &&
        OLD_INDEX_FIELDS.every((field) =>
          getIndexFields(index).includes(field),
        ),
    );

    if (oldIndex) {
      await queryInterface.removeIndex(TABLE_NAME, oldIndex.name);
    }

    const updatedIndexes = await queryInterface.showIndex(TABLE_NAME);

    if (!updatedIndexes.some((index) => index.name === NEW_INDEX_NAME)) {
      await queryInterface.addIndex(TABLE_NAME, NEW_INDEX_FIELDS, {
        unique: true,
        name: NEW_INDEX_NAME,
      });

      await queryInterface.recordOwnership(
        MIGRATION_NAME,
        "index",
        `${TABLE_NAME}.${NEW_INDEX_NAME}`,
      );
    }
  },

  async down(queryInterface) {
    const tables = await queryInterface.showAllTables();

    const tableExists = tables.some(
      (table) =>
        (typeof table === "string" ? table : table.tableName).toLowerCase() ===
        TABLE_NAME.toLowerCase(),
    );

    if (!tableExists) return;

    const ownsIndex = await queryInterface.hasOwnership(
      MIGRATION_NAME,
      "index",
      `${TABLE_NAME}.${NEW_INDEX_NAME}`,
    );

    if (ownsIndex) {
      const indexes = await queryInterface.showIndex(TABLE_NAME);

      if (indexes.some((index) => index.name === NEW_INDEX_NAME)) {
        await queryInterface.removeIndex(TABLE_NAME, NEW_INDEX_NAME);
      }

      await queryInterface.clearOwnership(
        MIGRATION_NAME,
        "index",
        `${TABLE_NAME}.${NEW_INDEX_NAME}`,
      );
    }

    for (const columnName of Object.keys(voiceColumns)) {
      const ownershipKey = `${TABLE_NAME}.${columnName}`;
      const ownsColumn = await queryInterface.hasOwnership(
        MIGRATION_NAME,
        "column",
        ownershipKey,
      );

      if (ownsColumn) {
        const columns = await queryInterface.describeTable(TABLE_NAME);

        if (columns[columnName]) {
          await queryInterface.removeColumn(TABLE_NAME, columnName);
        }

        await queryInterface.clearOwnership(
          MIGRATION_NAME,
          "column",
          ownershipKey,
        );
      }
    }

    const remainingIndexes = await queryInterface.showIndex(TABLE_NAME);

    if (!hasExactUniqueIndex(remainingIndexes, OLD_INDEX_FIELDS)) {
      await queryInterface.addIndex(TABLE_NAME, OLD_INDEX_FIELDS, {
        unique: true,
        name: OLD_INDEX_NAME,
      });
    }
  },
};