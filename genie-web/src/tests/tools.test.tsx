import { expect, it } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ToolActivity } from "@/components/tools/ToolActivity";
import { canonicalName, toolLabels } from "@/config/toolLabels";
import { historicalOutcome, type Executions } from "@/stores/tools";
it("uses only the fourteen registered labels and safe fallback", () => {
  const names = [
    "search_restaurants",
    "get_restaurant",
    "get_restaurant_menu",
    "search_dishes",
    "get_dish",
    "get_cart",
    "add_cart_item",
    "update_cart_item",
    "remove_cart_item",
    "clear_cart",
    "preview_checkout",
    "get_orders",
    "get_order",
    "get_order_status",
  ];
  expect(Object.keys(toolLabels).sort()).toEqual(names.sort());
  for (const name of [
    "place_order",
    "__proto__",
    "constructor",
    "private".repeat(100),
  ])
    expect(canonicalName(name)).toBe("unknown");
  const tools: Executions = new Map(
    names.map((n) => [n, { name: canonicalName(n), status: "success" }]),
  );
  const { container } = render(<ToolActivity tools={tools} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(14);
  for (const n of names) expect(container.innerHTML).not.toContain(n);
  for (const label of Object.values(toolLabels))
    expect(screen.getByText(label.label)).toBeInTheDocument();
});
it("renders native disclosures with sanitized status and timing for all outcomes", () => {
  const tools: Executions = new Map([
    ["internal-1", { name: "get_restaurant_menu", status: "running" }],
    ["internal-2", { name: "unknown", status: "failed" }],
    ["internal-3", { name: "add_cart_item", status: "unknown" }],
    ["internal-4", { name: "get_dish", status: "interrupted" }],
    [
      "internal-5",
      { name: "search_restaurants", status: "success", durationMs: 1340 },
    ],
  ]);
  const { container } = render(<ToolActivity tools={tools} />);
  expect(container.innerHTML).not.toContain("internal-");
  for (const status of [
    "Running",
    "Completed",
    "Failed",
    "Interrupted",
    "Outcome unknown",
  ])
    expect(screen.getByText(status)).toBeVisible();
  const summary = container.querySelectorAll("summary")[2]!;
  fireEvent.click(summary);
  expect(summary.parentElement).toHaveAttribute("open");
  expect(screen.getByText(/Your cart may have changed/)).toBeVisible();
  expect(screen.getByText("1.3 s")).toBeInTheDocument();
});
it.each([
  "{}",
  null,
  "not JSON",
  '{"isError":"false","content":[]}',
  '{"content":[]}',
  "a".repeat(1048577),
])("does not infer success from incomplete saved results %#", (value) =>
  expect(historicalOutcome(value)).toBe("unknown"),
);
