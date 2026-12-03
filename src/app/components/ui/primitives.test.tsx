import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, IconButton, buttonVariants } from "./button";
import { Input, Select } from "./input";
import { Slider } from "./slider";
import { Card } from "./card";
import { Dialog } from "./dialog";
import { Drawer } from "./drawer";
import { ToastRegion } from "./toast";

describe("V2 UI primitives", () => {
  it("defaults buttons to non-submit and disables loading buttons", () => {
    expect(renderToStaticMarkup(<Button>Save</Button>)).toContain('type="button"');
    const loading = renderToStaticMarkup(<Button loading>Save</Button>);
    expect(loading).toContain('disabled=""');
    expect(loading).toContain('aria-busy="true"');
    expect(renderToStaticMarkup(<Button type="submit">Save</Button>)).toContain('type="submit"');
  });

  it("supports link classes and explicitly named icon buttons", () => {
    expect(buttonVariants({ variant: "secondary" })).toContain("border-control-border");
    expect(renderToStaticMarkup(<IconButton aria-label="Remove">×</IconButton>)).toContain('aria-label="Remove"');
  });

  it("preserves native form semantics and invalid state", () => {
    expect(renderToStaticMarkup(<Input aria-label="Width" type="number" aria-invalid />)).toContain('aria-invalid="true"');
    expect(renderToStaticMarkup(<Select aria-label="Format"><option>PNG</option></Select>)).toContain("<select");
    expect(renderToStaticMarkup(<Slider aria-label="Quality" min={45} max={95} defaultValue={82} />)).toContain('type="range"');
    expect(renderToStaticMarkup(<Card>Image</Card>)).toContain("bg-card");
  });

  it("gives modal surfaces accessible names and a localized close control", () => {
    const props = { open: false, onOpenChange: () => {}, title: "Settings", description: "Options", closeLabel: "Close" };
    for (const markup of [
      renderToStaticMarkup(<Dialog {...props}>Content</Dialog>),
      renderToStaticMarkup(<Drawer {...props}>Content</Drawer>),
    ]) {
      expect(markup).toContain("<dialog");
      expect(markup).toContain("aria-labelledby=");
      expect(markup).toContain("aria-describedby=");
      expect(markup).toContain('aria-label="Close"');
    }
  });

  it("renders separate live regions and persistent dismissible messages", () => {
    const markup = renderToStaticMarkup(<ToastRegion messages={[
      { id: "1", message: "Done", variant: "success" },
      { id: "2", message: "Failed", variant: "error" },
    ]} onDismiss={() => {}} dismissLabel="Dismiss" />);
    expect(markup).toContain('role="status"');
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("Done");
    expect(markup).toContain("Failed");
    expect(markup).toContain('aria-label="Dismiss"');
  });
});
