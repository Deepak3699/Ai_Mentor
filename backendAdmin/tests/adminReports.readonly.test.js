
import assert from "node:assert/strict";
import { test } from "node:test";
import { getAllReports } from "../controllers/adminController.js";
import { User, CommunityPost, Report } from "../models/index.js";

test("GET admin reports is read-only", async (t) => {
  const mutations = [];

  for (const model of [User, CommunityPost, Report]) {
    for (const method of ["create", "bulkCreate", "sync"]) {
      t.mock.method(model, method, async () => {
        mutations.push(`${model.name}.${method}`);
        throw new Error("GET /api/admin/reports must not mutate data");
      });
    }
  }

  t.mock.method(Report, "findAll", async () => []);

  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };

  await getAllReports({}, response);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { success: true, data: [] });
  assert.deepEqual(mutations, []);
});
