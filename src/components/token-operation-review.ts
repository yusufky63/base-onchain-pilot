import type { ReviewRow } from "@/components/transaction-review";
import type { B20PermitRequest, B20TokenAction } from "@/lib/b20/types";

type ReviewBase = {
  title: string;
  description: string;
  rows: ReviewRow[];
  risk: "low" | "medium" | "high";
};

export type TokenOperationReview = ReviewBase &
  (
    | { action: B20TokenAction; permit?: never }
    | { action?: never; permit: B20PermitRequest }
  );

export type PrepareTokenOperation = (review: TokenOperationReview) => void;
