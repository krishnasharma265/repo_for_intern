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
    tone: "bg-orange-50 text-primary-edge",
  },
  ACCEPTED: {
    label: "Order accepted",
    icon: CheckCircle2,
    terminal: false,
    tone: "bg-blue-50 text-blue-800",
  },
  PREPARING: {
    label: "Preparing your food",
    icon: CookingPot,
    terminal: false,
    tone: "bg-orange-50 text-primary-edge",
  },
  OUT_FOR_DELIVERY: {
    label: "Out for delivery",
    icon: Bike,
    terminal: false,
    tone: "bg-indigo-50 text-indigo-800",
  },
  DELIVERED: {
    label: "Delivered",
    icon: PackageCheck,
    terminal: true,
    tone: "bg-green-50 text-green-800",
  },
  CANCELLED: {
    label: "Cancelled",
    icon: CircleX,
    terminal: true,
    tone: "bg-red-50 text-red-800",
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
