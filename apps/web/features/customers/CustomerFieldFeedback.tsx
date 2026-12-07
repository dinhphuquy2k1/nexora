import type { ReactNode } from "react";
import type { CreateFieldErrors, CreateFieldName } from "./errors.ts";
import styles from "./customers.module.css";

export interface CreateFieldFeedback {
  idPrefix: string;
  errors: CreateFieldErrors;
  onEdit: (field: CreateFieldName) => void;
}

export function CustomerFieldFeedback({
  name,
  feedback,
  children,
}: {
  name: CreateFieldName;
  feedback?: CreateFieldFeedback;
  children: (errorId?: string) => ReactNode;
}) {
  if (!feedback) return children();
  const message = feedback.errors[name];
  const id = message ? `${feedback.idPrefix}-${name}` : undefined;
  return (
    <div>
      {children(id)}
      {message && (
        <p id={id} className={styles.fieldError}>
          {message}
        </p>
      )}
    </div>
  );
}
