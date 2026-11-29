import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

const LessonContent = sequelize.define("LessonContent", {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  lessonId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  introduction: DataTypes.TEXT,
  keyConcepts: {
    type: DataTypes.JSONB,
  },
});

export default LessonContent;