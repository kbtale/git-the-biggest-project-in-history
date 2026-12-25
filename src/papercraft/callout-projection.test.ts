import { describe, expect, it } from "vitest";
import { projectCalloutToViewport } from "./callout-projection";

describe("projectCalloutToViewport", () => {
  it("projects centered NDC coordinates to the middle of the viewport", () => {
    expect(projectCalloutToViewport(0, 0, 0.2, 1440, 900)).toEqual({
      x: 720,
      y: 450,
      visible: true,
    });
  });

  it("clamps projected callouts clear of top HUD, bottom Explore bar, and screen edges", () => {
    expect(projectCalloutToViewport(-2, 2, 0, 1440, 900)).toEqual({
      x: 96,
      y: 72,
      visible: true,
    });
    expect(projectCalloutToViewport(2, -2, 0, 1440, 900)).toEqual({
      x: 1344,
      y: 750,
      visible: true,
    });
  });

  it("hides points outside the clip depth range or zero-sized viewports", () => {
    expect(projectCalloutToViewport(0, 0, 1.4, 1440, 900).visible).toBe(false);
    expect(projectCalloutToViewport(0, 0, -1.2, 1440, 900).visible).toBe(false);
    expect(projectCalloutToViewport(0, 0, 0, 0, 900).visible).toBe(false);
  });
});
