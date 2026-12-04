import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "./api";

/**
 * Shows API validation errors next to the matching form fields; anything
 * else becomes a toast. Returns true when at least one field was flagged.
 * The API names fields as the form does, so a field name is used as the form's path.
 */
export function handleFormError<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, toast: { error: (message: string) => void }): boolean {
  if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
    for (const [field, message] of Object.entries(error.fields)) {
      setError(field === "_" ? "root" : (field as Path<T>), { type: "server", message });
    }
    if (error.fields._) toast.error(error.fields._);
    return true;
  }
  toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
  return false;
}
