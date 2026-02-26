import { describe, expect, it } from "vitest";
import { LanNode } from "../src";

describe("LanNode", () => {
  it("creates node with generated id", () => {
    const node = new LanNode({ httpPort: 0 });
    expect(node.id).toBeTypeOf("string");
    expect(node.id.length).toBeGreaterThan(0);
  });
});
