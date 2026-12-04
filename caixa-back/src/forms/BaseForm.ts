import type { RequestHandler } from "express";
import type { z } from "zod";
import { NotFoundError, ValidationError } from "../shared/errors.ts";

/** The Zod schemas of a form, per part of the request. */
export type FormSchemas = { params?: z.ZodType; query?: z.ZodType; body?: z.ZodType };

/** A Form class (its static `schemas` is what matters). */
export type FormClass = { readonly schemas: FormSchemas };

type Parsed<S> = S extends z.ZodType ? z.output<S> : undefined;

/** `req.validated` of a form, typed from its schemas (`z.output`): nothing written twice. */
export type Validated<F extends FormClass> = {
  params: Parsed<F["schemas"]["params"]>;
  query: Parsed<F["schemas"]["query"]>;
  body: Parsed<F["schemas"]["body"]>;
};

/** What the client sends to a form's route (`z.input`): the front's request types. */
export type FormInput<F extends FormClass, Part extends keyof FormSchemas = "body"> = F["schemas"][Part] extends z.ZodType ? z.input<F["schemas"][Part]> : never;

/**
 * Base of every Form (same contract as Desk-API's BaseForm):
 * - subclasses implement `static get schemas()` returning Zod schemas for
 *   `{ params?, query?, body? }`;
 * - routes chain `XForm.validate`, which parses the request and sets
 *   `req.validated = { params, query, body }`;
 * - on failure it calls `next(err)` with a 422 carrying per-field messages.
 * Invalid route `params` (ids, months in the path) become 404: the caller
 * learns nothing about which ids exist.
 */
export class BaseForm {
  static get schemas(): FormSchemas {
    throw new Error("Forms must implement `static get schemas()`.");
  }

  static get validate(): RequestHandler {
    const schemas = this.schemas;
    return (req, _res, next) => {
      const validated: { params?: unknown; query?: unknown; body?: unknown } = {};

      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) return next(new NotFoundError());
        validated.params = result.data;
      }

      const fields: Record<string, string> = {};
      for (const part of ["query", "body"] as const) {
        const schema = schemas[part];
        if (!schema) continue;
        const result = schema.safeParse(req[part] ?? {});
        if (result.success) {
          validated[part] = result.data;
        } else {
          for (const issue of result.error.issues) {
            const key = issue.path.join(".") || "_";
            fields[key] ??= issue.message;
          }
        }
      }
      if (Object.keys(fields).length > 0) {
        return next(new ValidationError("Verifique os campos destacados.", fields));
      }

      req.validated = validated;
      next();
    };
  }
}
