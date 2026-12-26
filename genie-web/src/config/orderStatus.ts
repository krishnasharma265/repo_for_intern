import {
  ReceiptText,
  CheckCircle2,
  CookingPot,
  Bike,
  PackageCheck,
  CircleX,
  type LucideIcon,
} from "lucide-react";
import type { Status } from "@/types/orders";
export const stages: Status[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
export const orderLabels: Record<
  Status,
  { label: string; icon: LucideIcon; terminal: boolean; tone: string }
> = {
  PLACED: {
    label: "Order placed",
    icon: ReceiptText,
    terminal: false,
    tone: "tone-active",
  },
  ACCEPTED: {
    label: "Order accepted",
    icon: CheckCircle2,
    terminal: false,
    tone: "tone-info",
  },
  PREPARING: {
    label: "Preparing your food",
    icon: CookingPot,
    terminal: false,
    tone: "tone-active",
  },
  OUT_FOR_DELIVERY: {
    label: "Out for delivery",
    icon: Bike,
    terminal: false,
    tone: "tone-progress",
  },
  DELIVERED: {
    label: "Delivered",
    icon: PackageCheck,
    terminal: true,
    tone: "tone-success",
  },
  CANCELLED: {
    label: "Cancelled",
    icon: CircleX,
    terminal: true,
    tone: "tone-error",
  },
};
export const when = (value: string | number) =>
  new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
