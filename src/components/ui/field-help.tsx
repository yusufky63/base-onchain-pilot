"use client";

import { useId, type ReactNode } from "react";
import { Info } from "lucide-react";

export type FieldRequirement =
  | "required"
  | "optional"
  | "conditional"
  | "automatic";

const REQUIREMENT_LABELS: Record<FieldRequirement, string> = {
  required: "Required",
  optional: "Optional",
  conditional: "Conditional",
  automatic: "Automatic",
};

export function InfoHint({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const tooltipId = useId();

  return (
    <span className="info-hint">
      <button
        aria-describedby={tooltipId}
        aria-label={`${label} information`}
        className="info-hint-trigger"
        type="button"
      >
        <Info aria-hidden="true" size={13} />
      </button>
      <span className="info-hint-content" id={tooltipId} role="tooltip">
        {children}
      </span>
    </span>
  );
}

export function RequirementLabel({
  requirement,
}: {
  requirement: FieldRequirement;
}) {
  return (
    <span className={`field-requirement field-requirement-${requirement}`}>
      {REQUIREMENT_LABELS[requirement]}
    </span>
  );
}

export function FormFieldLabel({
  label,
  description,
  requirement,
}: {
  label: string;
  description: ReactNode;
  requirement: FieldRequirement;
}) {
  return (
    <span className="field-label-row">
      <span className="field-label-name">
        {label}
        <InfoHint label={label}>{description}</InfoHint>
      </span>
      <RequirementLabel requirement={requirement} />
    </span>
  );
}
