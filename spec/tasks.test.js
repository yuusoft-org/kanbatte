import { describe, expect, test } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
import { load } from "js-yaml";
import { generateTaskContent } from "../src/utils/tasks.js";
import { createTaskService } from "../src/services/taskService.js";

const frontmatterOf = (content) =>
  load(content.match(/^---\n([\s\S]*?)\n---/)[1]);

const writeTask = (root, folder, taskId, frontmatter) => {
  const dir = path.join(root, "tasks", "TASK", folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${taskId}.md`),
    `---\n${frontmatter}\n---\n\n# Description\n`,
  );
};

const withRoot = (fn) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kanbatte-test-"));
  try {
    return fn(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

describe("generateTaskContent", () => {
  test("title, assignee and labels cannot inject frontmatter keys", () => {
    const content = generateTaskContent(
      "Fix: bug #1\nstatus: done",
      "desc",
      "low",
      "a\nstatus: done",
      ["x] , injected: y", "bug"],
    );
    expect(frontmatterOf(content)).toEqual({
      title: "Fix: bug #1\nstatus: done",
      status: "todo",
      priority: "low",
      assignee: "a\nstatus: done",
      labels: ["x] , injected: y", "bug"],
    });
  });

  test("plain values round-trip unchanged", () => {
    const content = generateTaskContent("Write docs", "desc", "high", "sam", [
      "docs",
    ]);
    expect(frontmatterOf(content)).toEqual({
      title: "Write docs",
      status: "todo",
      priority: "high",
      assignee: "sam",
      labels: ["docs"],
    });
  });
});

describe("listTasks", () => {
  test("shows tasks in folders past 999", () =>
    withRoot((root) => {
      writeTask(
        root,
        "000",
        "TASK-001",
        "title: First\nstatus: todo\npriority: low\nlabels: []",
      );
      writeTask(
        root,
        "1000",
        "TASK-1000",
        "title: Thousandth\nstatus: todo\npriority: low\nlabels: []",
      );
      const output = createTaskService({ fs }).listTasks(root, {});
      expect(output).toContain("TASK-001");
      expect(output).toContain("TASK-1000");
    }));

  test("one wrong-type frontmatter file does not crash the listing", () =>
    withRoot((root) => {
      writeTask(
        root,
        "000",
        "TASK-001",
        "title: Good\nstatus: todo\npriority: low\nlabels: [bug]",
      );
      writeTask(
        root,
        "000",
        "TASK-002",
        "status: todo\npriority: low\nlabels: bug",
      );
      writeTask(
        root,
        "000",
        "TASK-003",
        "title: 123\nstatus: true\npriority: 1\nlabels: [7]",
      );
      const service = createTaskService({ fs });
      expect(service.listTasks(root, {})).toContain("TASK-001");
      expect(service.listTasks(root, { label: "bug" })).toContain("TASK-002");
    }));

  test("a frontmatter that is not a mapping is skipped, the rest still list", () =>
    withRoot((root) => {
      writeTask(
        root,
        "000",
        "TASK-001",
        "title: Good\nstatus: todo\npriority: low\nlabels: []",
      );
      writeTask(root, "000", "TASK-002", "just some words");
      expect(createTaskService({ fs }).listTasks(root, {})).toContain(
        "TASK-001",
      );
    }));
});
