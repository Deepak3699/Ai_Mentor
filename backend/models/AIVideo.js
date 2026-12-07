
import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/db.js";

class AIVideo extends Model {}

AIVideo.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "Users",
        key: "id",
      },
    },
    courseId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    lessonId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "Lessons",
        key: "id",
      },
    },
    celebrity: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    videoUrl: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    transcript: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    transcriptName: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    jobId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM("pending", "processing", "completed", "failed"),
      defaultValue: "pending",
    },
    error: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    meta: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    voiceId: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: "en-US-GuyNeural",
    },
    speechRate: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: "+0%",
    },
    speechPitch: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: "+0Hz",
    },
    language: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: "English",
    },
  },
  {
    sequelize,
    modelName: "AIVideo",
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: [
          "courseId",
          "lessonId",
          "celebrity",
          "voiceId",
          "speechRate",
          "speechPitch",
          "language",
        ],
      },
    ],
  },
);

export default AIVideo;
