import { it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { createRef } from "react";
import { MessageList } from "@/components/chat/MessageList";
import { Composer } from "@/components/chat/Composer";
import type { Turn } from "@/stores/chat";
const turn: Turn = {
  id: 1,
  user: { role: "user", content: "**plain**" },
  assistant: {
    role: "assistant",
    content:
      "**safe** ![hidden](https://example.org/x.png) [bad](javascript:alert) [ok](https://example.org) <script>alert()</script> <img src=x>\n\n- list\n\n```\ncode",
  },
  phase: "generating",
  iteration: 1,
  notices: [],
  tools: new Map(),
  persistence: "unknown",
};
it("renders plain user text and safe incomplete assistant Markdown", () => {
  const { container, rerender } = render(<MessageList turns={[turn]} />);
  expect(screen.getByText("**plain**")).toBeVisible();
  expect(screen.getByText("safe").tagName).toBe("STRONG");
  expect(screen.getByRole("link")).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );
  expect(
    container.querySelector("script,img:not([src='/genie.svg'])"),
  ).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("Generating");
  expect(container.querySelector("pre")).toHaveTextContent("code");
  rerender(
    <MessageList
      turns={[{ ...turn, phase: "failed", error: "Connection lost." }]}
    />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("Connection lost.");
});
it("submits once on Enter, blocks whitespace and exposes stop during generation", () => {
  const props = {
    input: createRef<HTMLTextAreaElement>(),
    onSend: vi.fn(),
    onChange: vi.fn(),
  };
  const { rerender } = render(<Composer {...props} draft=" " />);
  expect(screen.getByLabelText("Send message")).toBeDisabled();
  rerender(<Composer {...props} draft={"🍕".repeat(4000)} />);
  const input = screen.getByLabelText("Message Genie");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(props.onSend).toHaveBeenCalledOnce();
  const stop = vi.fn();
  rerender(<Composer {...props} draft="next" onStop={stop} />);
  fireEvent.keyDown(input, { key: "Enter" });
  expect(props.onSend).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByLabelText("Stop generation"));
  expect(stop).toHaveBeenCalledOnce();
  rerender(<Composer {...props} draft="new request" />);
  expect(screen.queryByLabelText("Stop generation")).toBeNull();
  expect(screen.getByLabelText("Send message")).toBeEnabled();
});

it("keeps distinct failures but gives one shared retry caution per sequence", () => {
  render(
    <MessageList
      turns={[
        { ...turn, phase: "failed", error: "Connection lost." },
        { ...turn, id: 2, phase: "failed", error: "Permission denied." },
      ]}
    />,
  );
  const alerts = screen.getAllByRole("alert");
  expect(alerts[0]).toHaveTextContent("Connection lost.");
  expect(alerts[1]).toHaveTextContent("Permission denied.");
  expect(screen.getAllByText(/Check your cart before repeating/)).toHaveLength(
    1,
  );
});

it("renders numbered recommendations, GFM tables and code without losing paragraph boundaries", () => {
  const content =
    "## Recommendations\n\n**1. Bhel Puri**\n\nRestaurant: Dosa Cafe 8\n\n| Dish | Price |\n| --- | ---: |\n| Bhel Puri | ₹120 |\n\n- More options\n\n```\na\nb\n```";
  const { container } = render(
    <MessageList
      turns={[{ ...turn, assistant: { role: "assistant", content } }]}
    />,
  );
  expect(
    screen.getByRole("heading", { name: "Recommendations" }),
  ).toBeVisible();
  expect(screen.getByText("1. Bhel Puri").tagName).toBe("STRONG");
  expect(screen.getByRole("cell", { name: "Bhel Puri" })).toBeVisible();
  expect(screen.getByRole("listitem")).toHaveTextContent("More options");
  expect(container.querySelector("pre")?.textContent).toBe("a\nb\n");
});
